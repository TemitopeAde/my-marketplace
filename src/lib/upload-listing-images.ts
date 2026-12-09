import { httpClient } from '@wix/essentials';
import * as tus from 'tus-js-client';
import { t, translateKey } from './i18n';

export const maxListingImages = 12;
export const maxListingImageSize = 100 * 1024 * 1024;

type UploadProgress = (percentage: number) => void;

async function uploadImage(file: File, index: number, total: number, onProgress?: UploadProgress): Promise<string> {
  const response = await httpClient.fetchWithAuth(new URL('/api/upload', import.meta.url).href, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fileName: file.name, mimeType: file.type }),
  });
  const result = await response.json() as { uploadUrl?: string; uploadToken?: string; error?: string; errorKey?: string };
  if (!response.ok || !result.uploadUrl || !result.uploadToken) throw new Error(result.errorKey ? translateKey(result.errorKey) : t('upload.prepareFailed', { name: file.name }));
  const uploadUrl = result.uploadUrl;
  const uploadToken = result.uploadToken;

  await new Promise<void>((resolve, reject) => {
    const upload = new tus.Upload(file, {
      endpoint: uploadUrl,
      retryDelays: [0, 3000, 5000, 10000, 20000],
      metadata: { filename: file.name, contentType: file.type, token: uploadToken },
      onProgress: (bytesUploaded, bytesTotal) => {
        const fileProgress = bytesTotal ? bytesUploaded / bytesTotal : 0;
        onProgress?.(Math.round(((index + fileProgress) / total) * 100));
      },
      onError: reject,
      onSuccess: () => resolve(),
    });
    upload.start();
  });

  const finalizeUrl = new URL(`${uploadUrl}/${uploadToken}`);
  finalizeUrl.searchParams.set('filename', file.name);
  const finalized = await fetch(finalizeUrl, { method: 'PUT' });
  const finalizedResult = await finalized.json() as { file?: { url?: string } };
  if (!finalized.ok || !finalizedResult.file?.url) throw new Error(t('upload.finishFailed', { name: file.name }));
  return finalizedResult.file.url;
}

export function validateListingFiles(files: File[]): string | null {
  if (files.length < 1 || files.length > maxListingImages) return t('upload.count', { max: maxListingImages });
  if (files.some((file) => !file.type.startsWith('image/') || file.size > maxListingImageSize)) return t('upload.invalidFile');
  return null;
}

export function uploadListingImages(files: File[], onProgress?: UploadProgress): Promise<string[]> {
  return Promise.all(files.map((file, index) => uploadImage(file, index, files.length, onProgress)));
}
