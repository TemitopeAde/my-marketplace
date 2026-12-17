import type { APIRoute } from 'astro';
import { assertMemberActive, cleanText, currentMember, currentMemberId, handleError, json, readJson } from '../../lib/server';
import { sameSiteUrl, withParams } from '../../lib/stripe-server';
import { PROMOTION_ID_PARAM, PROMOTION_PARAM, promotionOffer, startPromotion, syncPromotion } from '../../lib/promotions-server';

/**
 * Whether sellers can promote listings and what it costs: `{ enabled, price, currency, days }`.
 * `?sync=<promotionId>` first settles a promotion the seller just paid for (`paid`).
 */
export const GET: APIRoute = async ({ url }) => {
  try {
    const sync = cleanText(url.searchParams.get('sync'), 100);
    let paid: boolean | undefined;
    if (sync) paid = await syncPromotion(await currentMemberId(), sync).catch((error) => { console.error('[promotions] Unable to sync the promotion', sync, error); return false; });
    return json({ ...(await promotionOffer()), ...(paid !== undefined ? { paid } : {}) });
  } catch (error) { return handleError(error); }
};

/**
 * Starts Stripe Checkout to promote one of the seller's live listings: `{ listingId, returnUrl }`.
 * Returns `{ url }`, the Stripe page. `returnUrl` must be on the caller's own site.
 */
export const POST: APIRoute = async ({ request }) => {
  try {
    const seller = await currentMember(); await assertMemberActive(seller.id);
    const body = await readJson<{ listingId: string; returnUrl: string }>(request);
    const target = sameSiteUrl(body.returnUrl, request.headers.get('origin'));
    for (const name of ['tab', PROMOTION_PARAM, PROMOTION_ID_PARAM]) target.searchParams.delete(name);
    const url = await startPromotion(seller, cleanText(body.listingId, 100), (promotionId) => ({
      successUrl: withParams(target, { tab: 'selling', [PROMOTION_PARAM]: 'success', [PROMOTION_ID_PARAM]: promotionId }),
      cancelUrl: withParams(target, { tab: 'selling', [PROMOTION_PARAM]: 'cancel', [PROMOTION_ID_PARAM]: promotionId }),
    }));
    return json({ url });
  } catch (error) { return handleError(error); }
};
