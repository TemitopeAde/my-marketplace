import type { APIRoute } from 'astro';
import { assertSiteAdmin, handleError, json, readJson } from '../../../lib/server';
import { connectPlatform, currentInstanceId, disconnectPlatform, ensureWebhook, getPlatformSummary, webhookUrlFor } from '../../../lib/stripe-server';

/**
 * The site owner's Stripe Connect platform. Dashboard (Wix user) callers only.
 * GET: what's connected (never the keys). POST { secretKey }: connect or replace the key.
 * DELETE: disconnect.
 */
export const GET: APIRoute = async ({ url }) => {
  try {
    await assertSiteAdmin();
    const instanceId = await currentInstanceId();
    // Re-points the webhook if the app's address changed since it was registered.
    await ensureWebhook(webhookUrlFor(url, instanceId), instanceId).catch((error) => console.error('[stripe] Webhook check failed', error));
    return json(await getPlatformSummary());
  } catch (error) { return handleError(error); }
};

export const POST: APIRoute = async ({ request, url }) => {
  try {
    await assertSiteAdmin();
    const body = await readJson<{ secretKey: string }>(request);
    const secretKey = typeof body.secretKey === 'string' ? body.secretKey.trim().slice(0, 300) : '';
    const instanceId = await currentInstanceId();
    return json(await connectPlatform(secretKey, webhookUrlFor(url, instanceId), instanceId));
  } catch (error) { return handleError(error); }
};

export const DELETE: APIRoute = async () => {
  try {
    await assertSiteAdmin();
    return json(await disconnectPlatform());
  } catch (error) { return handleError(error); }
};
