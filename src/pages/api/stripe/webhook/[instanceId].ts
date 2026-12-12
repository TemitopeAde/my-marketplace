import type { APIRoute } from 'astro';
import Stripe from 'stripe';
import { applyWebhookEvent, instanceOps, verifyWebhook } from '../../../../lib/stripe-server';
import { handlePaymentEvent } from '../../../../lib/commerce-server';

const plain = (status: number, text: string) => new Response(text, { status, headers: { 'Content-Type': 'text/plain' } });

/**
 * Stripe webhook for one site, registered automatically when the site owner connects Stripe (see
 * connectPlatform): one endpoint for seller account changes (Connect) and one for Checkout
 * payments (and their refunds), both at this URL. Stripe sends no Wix token, so the site comes from the URL and the
 * app acts on it with its own credentials. The per-site signing secrets are what authenticate the
 * call: anything that doesn't verify is rejected before it changes data.
 */
export const POST: APIRoute = async ({ params, request }) => {
  const instanceId = params.instanceId ?? '';
  const signature = request.headers.get('stripe-signature');
  if (!/^[0-9a-f-]{36}$/i.test(instanceId) || !signature) return plain(400, 'Bad request');
  // The signature covers the exact bytes Stripe sent, so read the raw body.
  const payload = await request.text();
  const ops = instanceOps(instanceId);

  let verified: Awaited<ReturnType<typeof verifyWebhook>>;
  try { verified = await verifyWebhook(ops.db, payload, signature); }
  catch (error) {
    if (error instanceof Stripe.errors.StripeSignatureVerificationError) {
      console.warn('[stripe] Rejected a webhook call with a bad signature', instanceId);
      return plain(400, 'Invalid signature');
    }
    // Wix or decryption trouble: let Stripe retry.
    console.error('[stripe] Unable to verify a webhook call', instanceId, error);
    return plain(500, 'Verification failed');
  }
  if (!verified) return plain(404, 'No Stripe webhook is set up for this site');

  const { platform, event } = verified;
  try {
    if (!await handlePaymentEvent(platform, event, ops)) await applyWebhookEvent(platform, event, ops.db);
    return Response.json({ received: true });
  } catch (error) {
    // A non-2xx makes Stripe retry later with backoff. Fulfilment is idempotent, so a retry is safe.
    console.error('[stripe] Unable to process webhook event', event.id, event.type, error);
    return plain(500, 'Processing failed');
  }
};
