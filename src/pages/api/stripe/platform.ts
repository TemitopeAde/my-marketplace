import type { APIRoute } from 'astro';
import { HttpError, assertSiteAdmin, handleError, json, readJson } from '../../../lib/server';
import { connectPlatform, currentInstanceId, disconnectPlatform, ensureWebhook, getPlatformSummary, webhookUrlFor } from '../../../lib/stripe-server';
import { stripeKeyMode, type StripeMode } from '../../../lib/stripe';

/**
 * The site owner's Stripe Connect platform. Dashboard (Wix user) callers only.
 * GET: what's connected (never the keys). POST { secretKey, mode }: connect or replace the key.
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
    const body = await readJson<{ secretKey: string; mode: StripeMode }>(request);
    const secretKey = typeof body.secretKey === 'string' ? body.secretKey.trim().slice(0, 300) : '';
    if (body.mode !== undefined && stripeKeyMode(secretKey) !== body.mode) throw new HttpError(400, 'api.stripeInvalidKey');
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
