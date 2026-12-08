import type { APIRoute } from 'astro';
import { COLLECTIONS, assertMemberActive, bumpCounter, cleanText, currentMember, currentMemberId, elevatedGet, elevatedInsert, elevatedQuery, handleError, json, readJson } from '../../lib/server';
import { sendMessage } from '../../lib/messaging';
import { safeSiteUrl } from '../../lib/notifications';

/** The member's conversations, newest first, each with the member's role and unread count. */
export const GET: APIRoute = async () => {
  try {
    const memberId = await currentMemberId();
    const result = await elevatedQuery(COLLECTIONS.conversations, { filter: { $or: [{ buyerId: memberId }, { sellerId: memberId }] }, sort: [{ fieldName: 'updatedAt', order: 'DESC' }], paging: { limit: 100 } });
    const conversations = result.items.map((item) => {
      const role = item.buyerId === memberId ? 'BUYER' : 'SELLER';
      return { ...item, role, otherName: role === 'BUYER' ? item.sellerName : item.buyerName, unread: Math.max(0, Number((role === 'BUYER' ? item.buyerUnreadCount : item.sellerUnreadCount) ?? 0)) };
    });
    return json({ conversations, unreadTotal: conversations.reduce((sum, item) => sum + item.unread, 0), memberId });
  } catch (error) { return handleError(error); }
};

/** Opens (or reuses) the buyer's conversation about a listing, optionally sending a first message. */
export const POST: APIRoute = async ({ request }) => {
  try {
    const buyer = await currentMember(); await assertMemberActive(buyer.id);
    const body = await readJson<{ listingId: string; message: string }>(request);
    const listingId = cleanText(body.listingId, 100), firstMessage = cleanText(body.message, 2000);
    if (!listingId) return json({ error: 'Listing is required' }, 400);
    const listing = await elevatedGet(COLLECTIONS.listings, listingId);
    if (!listing || listing.status !== 'ACTIVE') return json({ error: 'This listing is no longer available' }, 400);
    if (!listing.sellerId || listing.sellerId === buyer.id) return json({ error: 'You cannot message yourself about your own listing' }, 400);

    const existing = await elevatedQuery(COLLECTIONS.conversations, { filter: { buyerId: buyer.id, listingId }, paging: { limit: 1 } });
    let conversation = existing.items[0];
    const created = !conversation;
    if (!conversation) {
      const now = new Date();
      conversation = await elevatedInsert(COLLECTIONS.conversations, {
        buyerId: buyer.id, buyerName: buyer.name, sellerId: listing.sellerId, sellerName: listing.sellerName ?? 'Seller',
        listingId, listingTitle: listing.title ?? 'Listing', listingImage: listing.coverImage ?? listing.images?.[0] ?? '',
        lastMessage: '', lastMessageAt: null, lastSenderId: '', buyerUnreadCount: 0, sellerUnreadCount: 0, createdAt: now, updatedAt: now,
      });
      await bumpCounter(COLLECTIONS.listings, listingId, 'messageCount', 1);
    }
    if (firstMessage) await sendMessage(conversation, buyer.id, firstMessage, { senderName: buyer.name, siteUrl: safeSiteUrl(request.headers.get('origin')) });
    return json({ conversation }, created ? 201 : 200);
  } catch (error) { return handleError(error); }
};
