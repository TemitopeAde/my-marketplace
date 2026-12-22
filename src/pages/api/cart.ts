import type { APIRoute } from 'astro';
import { assertMemberActive, cleanText, currentMemberId, handleError, json, readJson } from '../../lib/server';
import { addToCart, applyDiscountCode, getCart, removeDiscountCode, removeFromCart } from '../../lib/commerce-server';

/** The signed-in member's cart, with what can be paid for together now. */
export const GET: APIRoute = async () => {
  try { return json(await getCart(await currentMemberId())); }
  catch (error) { return handleError(error); }
};

/**
 * Adds a listing or updates its quantity or delivery choice: `{ listingId, delivery, quantity, option }`
 * (`option` is required for listings with options). `{ code }` instead applies a marketplace coupon or seller code.
 */
export const POST: APIRoute = async ({ request }) => {
  try {
    const memberId = await currentMemberId(); await assertMemberActive(memberId);
    const body = await readJson<{ listingId: string; delivery?: string; quantity?: number; option?: string; code?: string }>(request);
    if (body.code !== undefined) return json(await applyDiscountCode(memberId, body.code));
    return json(await addToCart(memberId, cleanText(body.listingId, 100), body.delivery, body.quantity, body.option));
  } catch (error) { return handleError(error); }
};

/** Removes a listing (`?listingId=&option=`) or an applied coupon or code (`?discountSeller=`). */
export const DELETE: APIRoute = async ({ url }) => {
  try {
    const memberId = await currentMemberId();
    const seller = cleanText(url.searchParams.get('discountSeller'), 100);
    if (seller) return json(await removeDiscountCode(memberId, seller));
    return json(await removeFromCart(memberId, cleanText(url.searchParams.get('listingId'), 100), cleanText(url.searchParams.get('option'), 100) || undefined));
  } catch (error) { return handleError(error); }
};
