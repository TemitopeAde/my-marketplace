import * as tus from 'tus-js-client';
import { t } from './i18n';
import { api } from './site-client';

export const maxListingImages = 12;
export const maxListingImageSize = 100 * 1024 * 1024;


type WixUpload = { uploadUrl: string; uploadToken: string };
type PhotoState = (WixUpload & { resumeUrl?: string; transferred?: boolean }) | { url: string };

// Keep the signed token paired with its tus resource only while the photo is selected.
const photos = new WeakMap<File, PhotoState>();

async function prepare(file: File): Promise<WixUpload> {
  const session = await api<WixUpload>('/api/upload', {
    method: 'POST',
    body: { fileName: file.name, mimeType: file.type },
  });
  if (!session.uploadUrl || !session.uploadToken) throw new Error(t('upload.prepareFailed', { name: file.name }));
  photos.set(file, session);
  return session;
}

export async function uploadListingImage(file: File, reportProgress: (percent: number) => void, signal: AbortSignal): Promise<string> {
  const error = validateListingFiles([file]);
  if (error) throw new Error(error);
  const state: PhotoState = photos.get(file) ?? await prepare(file);
  signal.throwIfAborted();
  if ('url' in state) return state.url;

  const failure = () => new Error(t('upload.finishFailed', { name: file.name }));
  if (!state.transferred) {
    await new Promise<void>((resolve, reject) => {
      const upload = new tus.Upload(file, {
        endpoint: state.uploadUrl,
        uploadUrl: state.resumeUrl,
        storeFingerprintForResuming: false,
        chunkSize: 5 * 1024 * 1024,
        retryDelays: [0, 3000, 5000, 10000, 20000],
        metadata: { filename: file.name, contentType: file.type, token: state.uploadToken },
        onProgress: (bytes) => reportProgress(Math.min(99, Math.floor(bytes / file.size * 100))),
        onError: (error) => {
          const status = error instanceof tus.DetailedError ? error.originalResponse?.getStatus() : undefined;
          if (status && [401, 403, 404, 410].includes(status)) photos.delete(file);
          else state.resumeUrl = upload.url ?? undefined;
          reject(failure());
        },
        onSuccess: () => resolve(),
      });
      signal.addEventListener('abort', () => {
        void upload.abort();
        reject(signal.reason);
      }, { once: true });
      upload.start();
    });
    state.transferred = true;
  }
  signal.throwIfAborted();

  // Wix finalizes with the original token, independently of the tus resource URL.
  const finalizeUrl = new URL(state.uploadUrl);
  finalizeUrl.pathname = finalizeUrl.pathname.replace(/\/$/, '') + '/' + state.uploadToken;
  finalizeUrl.searchParams.set('filename', file.name);
  const finalized = await fetch(finalizeUrl, { method: 'PUT', signal });
  if (!finalized.ok) {
    if ([401, 403, 404, 410].includes(finalized.status)) photos.delete(file);
    throw failure();
  }
  const result = await finalized.json() as { file?: { url?: string } };
  if (!result.file?.url) throw failure();
  photos.set(file, { url: result.file.url });
  return result.file.url;
}

export function validateListingFiles(files: File[]): string | null {
  if (files.length < 1 || files.length > maxListingImages) return t('upload.count', { max: maxListingImages });
  if (files.some((file) => !file.type.startsWith('image/') || !file.size || file.size > maxListingImageSize)) return t('upload.invalidFile');
  return null;
}
