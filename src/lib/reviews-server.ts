/**
 * Who may review a seller. Once the marketplace takes payments (Stripe connected), only buyers who
 * paid for an order from the seller can; before that, members who messaged the seller about one of
 * their listings. Reviews from paying buyers are marked as verified purchases either way.
 */
import { COLLECTIONS } from './server';
import { contextDb, platformRow, summarize } from './stripe-server';
import type { OrderStatus } from './commerce';

export type ReviewRule = 'PURCHASE' | 'CONVERSATION';

export interface ReviewEligibility {
  rule: ReviewRule; allowed: boolean;
  /** The buyer's most recent order from the seller, when there is one. */
  orderId: string; listingId: string;
}

export async function reviewEligibility(reviewerId: string, sellerId: string): Promise<ReviewEligibility> {
  const [row, orders] = await Promise.all([
    platformRow(contextDb).catch(() => null),
    contextDb.find(COLLECTIONS.orders, { buyerId: reviewerId, sellerIds: { $hasSome: [sellerId] }, status: { $in: ['PAID', 'REFUNDED'] satisfies OrderStatus[] } }, 20),
  ]);
  const rule: ReviewRule = summarize(row).configured ? 'PURCHASE' : 'CONVERSATION';
  const order = orders.sort((a, b) => new Date(b.paidAt ?? 0).getTime() - new Date(a.paidAt ?? 0).getTime())[0];
  const item = (order?.items as { sellerId: string; listingId: string }[] | undefined)?.find((entry) => entry.sellerId === sellerId);
  if (order) return { rule, allowed: true, orderId: order._id, listingId: item?.listingId ?? '' };
  if (rule === 'PURCHASE') return { rule, allowed: false, orderId: '', listingId: '' };
  const contact = await contextDb.find(COLLECTIONS.conversations, { buyerId: reviewerId, sellerId }, 1);
  return { rule, allowed: contact.length > 0, orderId: '', listingId: String(contact[0]?.listingId ?? '') };
}
