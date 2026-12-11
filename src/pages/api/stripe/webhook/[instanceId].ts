import type { APIRoute } from 'astro';
import Stripe from 'stripe';
import { applyWebhookEvent, instanceDb, verifyWebhook } from '../../../../lib/stripe-server';

const plain = (status: number, text: string) => new Response(text, { status, headers: { 'Content-Type': 'text/plain' } });

/**
 * Stripe Connect webhook for one site, registered automatically when the site owner connects
 * Stripe (see connectPlatform). Stripe sends no Wix token, so the site comes from the URL and the
 * app acts on it with its own credentials. The per-site signing secret is what authenticates the
 * call: anything that doesn't verify is rejected before it changes data.
 */
export const POST: APIRoute = async ({ params, request }) => {
  const instanceId = params.instanceId ?? '';
  const signature = request.headers.get('stripe-signature');
  if (!/^[0-9a-f-]{36}$/i.test(instanceId) || !signature) return plain(400, 'Bad request');
  // The signature covers the exact bytes Stripe sent, so read the raw body.
  const payload = await request.text();
  const db = instanceDb(instanceId);

  let verified: Awaited<ReturnType<typeof verifyWebhook>>;
  try { verified = await verifyWebhook(db, payload, signature); }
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

  try {
    await applyWebhookEvent(verified.platform, verified.event, db);
    return Response.json({ received: true });
  } catch (error) {
    // A non-2xx makes Stripe retry later with backoff.
    console.error('[stripe] Unable to process webhook event', verified.event.id, verified.event.type, error);
    return plain(500, 'Processing failed');
  }
};
