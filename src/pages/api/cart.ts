import type { APIRoute } from 'astro';
import { assertMemberActive, cleanText, currentMemberId, handleError, json, readJson } from '../../lib/server';
import { addToCart, getCart, removeFromCart } from '../../lib/commerce-server';

/** The signed-in member's cart, with what can be paid for together now. */
export const GET: APIRoute = async () => {
  try { return json(await getCart(await currentMemberId())); }
  catch (error) { return handleError(error); }
};

/** Adds a listing, or changes how an item already in the cart is delivered: `{ listingId, delivery? }`. */
export const POST: APIRoute = async ({ request }) => {
  try {
    const memberId = await currentMemberId(); await assertMemberActive(memberId);
    const body = await readJson<{ listingId: string; delivery: string }>(request);
    return json(await addToCart(memberId, cleanText(body.listingId, 100), body.delivery));
  } catch (error) { return handleError(error); }
};

/** Removes a listing from the cart: `?listingId=`. */
export const DELETE: APIRoute = async ({ url }) => {
  try {
    const memberId = await currentMemberId();
    return json(await removeFromCart(memberId, cleanText(url.searchParams.get('listingId'), 100)));
  } catch (error) { return handleError(error); }
};
