import { COLLECTIONS } from './server';
import { contextDb } from './stripe-server';
import type { OrderStatus } from './commerce';

export interface ReviewEligibility {
  allowed: boolean;
  /** The buyer's most recent order from the seller, when there is one. */
  orderId: string; listingId: string;
}

export async function reviewEligibility(reviewerId: string, sellerId: string): Promise<ReviewEligibility> {
  const orders = await contextDb.find(COLLECTIONS.orders, { buyerId: reviewerId, sellerIds: { $hasSome: [sellerId] }, status: { $in: ['PAID', 'REFUNDED'] satisfies OrderStatus[] } }, 20);
  const order = orders.sort((a, b) => new Date(b.paidAt ?? 0).getTime() - new Date(a.paidAt ?? 0).getTime())[0];
  const item = (order?.items as { sellerId: string; listingId: string }[] | undefined)?.find((entry) => entry.sellerId === sellerId);
  if (order) return { allowed: true, orderId: order._id, listingId: item?.listingId ?? '' };
  return { allowed: false, orderId: '', listingId: '' };
}
