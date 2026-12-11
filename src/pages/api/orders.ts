import type { APIRoute } from 'astro';
import { cleanText, currentMemberId, handleError, json } from '../../lib/server';
import { listOrders, syncOrder } from '../../lib/commerce-server';

/**
 * The member's paid orders: `?role=BUYER` (purchases, the default) or `?role=SELLER` (sales).
 * `?sync=<orderId>` first settles that order from Stripe, for a buyer just back from Checkout.
 */
export const GET: APIRoute = async ({ url }) => {
  try {
    const memberId = await currentMemberId();
    const role = url.searchParams.get('role') === 'SELLER' ? 'SELLER' : 'BUYER';
    const sync = cleanText(url.searchParams.get('sync'), 100);
    if (sync) await syncOrder(memberId, sync).catch((error) => console.error('[checkout] Unable to sync the order from Stripe', sync, error));
    return json({ orders: await listOrders(memberId, role) });
  } catch (error) { return handleError(error); }
};
