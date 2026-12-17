import type { APIRoute } from 'astro';
import { assertMemberActive, cleanText, currentMember, currentMemberId, handleError, json, readJson, apiError } from '../../lib/server';
import { safeSiteUrl } from '../../lib/notifications';
import { addToCart } from '../../lib/commerce-server';
import { listOffers, makeOffer, respondToOffer } from '../../lib/offers-server';
import { OFFER_ACTIONS, type OfferAction } from '../../lib/offers';

/** The member's offers: `?listingId=` (theirs as buyer) or `?conversationId=` (either side). */
export const GET: APIRoute = async ({ url }) => {
  try {
    const memberId = await currentMemberId();
    const listingId = cleanText(url.searchParams.get('listingId'), 100), conversationId = cleanText(url.searchParams.get('conversationId'), 100);
    if (!listingId && !conversationId) return apiError(400, 'api.listingRequired');
    return json({ offers: await listOffers(memberId, conversationId ? { conversationId } : { listingId }) });
  } catch (error) { return handleError(error); }
};

/** A buyer offers a price: `{ listingId, amount }`. */
export const POST: APIRoute = async ({ request }) => {
  try {
    const buyer = await currentMember(); await assertMemberActive(buyer.id);
    const body = await readJson<{ listingId: string; amount: number }>(request);
    const offer = await makeOffer(buyer, cleanText(body.listingId, 100), body.amount, safeSiteUrl(request.headers.get('origin')));
    return json({ offer }, 201);
  } catch (error) { return handleError(error); }
};

/**
 * Accept, decline, counter (`amount`) or withdraw: `{ offerId, action, amount }`. A buyer
 * accepting the seller's counter can pass `addToCart: true` to put the item in their cart.
 */
export const PATCH: APIRoute = async ({ request }) => {
  try {
    const member = await currentMember(); await assertMemberActive(member.id);
    const body = await readJson<{ offerId: string; action: OfferAction; amount: number; addToCart: boolean }>(request);
    if (!body.action || !OFFER_ACTIONS.includes(body.action)) return apiError(400, 'api.unknownAction');
    const offer = await respondToOffer(member, cleanText(body.offerId, 100), body.action, body.amount, safeSiteUrl(request.headers.get('origin')));
    const cart = body.addToCart === true && offer.status === 'ACCEPTED' && offer.role === 'BUYER'
      ? await addToCart(member.id, offer.listingId, undefined, 1).catch((error) => { console.error('[offers] Unable to add the accepted offer to the cart', error); return null; })
      : null;
    return json({ offer, cart });
  } catch (error) { return handleError(error); }
};
