import type { APIRoute } from 'astro';
import { assertMemberActive, cleanText, currentMember, currentMemberId, handleError, json, readJson } from '../../lib/server';
import { sameSiteUrl, withParams } from '../../lib/stripe-server';
import { cancelCheckout, startCheckout } from '../../lib/commerce-server';
import { CHECKOUT_PARAM, ORDER_PARAM } from '../../lib/commerce';

/**
 * Starts Stripe Checkout for the payable items in the member's cart and returns `{ url }`, the
 * Stripe page to open. `returnUrl` is the account page Stripe sends the buyer back to; it must be
 * on the caller's own site.
 */
export const POST: APIRoute = async ({ request }) => {
  try {
    const member = await currentMember(); await assertMemberActive(member.id);
    const body = await readJson<{ returnUrl: string; couponVersion?: string }>(request);
    const target = sameSiteUrl(body.returnUrl, request.headers.get('origin'));
    for (const name of ['tab', CHECKOUT_PARAM, ORDER_PARAM]) target.searchParams.delete(name);
    const url = await startCheckout(member, (orderId) => ({
      successUrl: withParams(target, { tab: 'orders', [CHECKOUT_PARAM]: 'success', [ORDER_PARAM]: orderId }),
      cancelUrl: withParams(target, { tab: 'cart', [CHECKOUT_PARAM]: 'cancel', [ORDER_PARAM]: orderId }),
    }), cleanText(body.couponVersion, 100));
    return json({ url });
  } catch (error) { return handleError(error); }
};

export const DELETE: APIRoute = async ({ url }) => {
  try {
    const buyerId = await currentMemberId();
    const orderId = cleanText(url.searchParams.get(ORDER_PARAM), 100);
    if (orderId) await cancelCheckout(buyerId, orderId);
    return json({ ok: true });
  } catch (error) { return handleError(error); }
};
