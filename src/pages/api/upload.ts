import type { APIRoute } from 'astro';
import { auth } from '@wix/essentials';
import { files } from '@wix/media';
import { assertMemberActive, currentMemberId, handleError, json, apiError } from '../../lib/server';
const elevatedResumableUpload = auth.elevate(files.generateFileResumableUploadUrl);
export const POST: APIRoute = async ({ request }) => {
	try {
		await assertMemberActive(await currentMemberId());
		const body = await request.json() as { fileName?: string; mimeType?: string };
		if (!body.fileName || !body.mimeType?.startsWith('image/')) return apiError(400, 'api.imageRequired');
		const options = { fileName: body.fileName.slice(0, 180), private: false, labels: ['marketplace-listing'], uploadProtocol: 'TUS' as const };
		const result = await elevatedResumableUpload(body.mimeType, options);
		return json({ uploadUrl: result.uploadUrl, uploadToken: result.uploadToken });
	} catch (error) { return handleError(error); }
};
