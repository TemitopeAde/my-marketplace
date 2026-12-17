import { publisher } from '@wix/realtime';
import { COLLECTIONS, HttpError, bumpCounter, elevatedGet, elevatedInsert, elevatedQuery, incrementField, patchItem, setField, type CurrentMember } from './server';
import { notifyNewMessage } from './notifications';
import { runInBackground } from '../backend/run-in-background';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Wix Data items are schemaless records
type WixDataItem = { _id: string; [key: string]: any };

const unreadFieldFor = (conversation: WixDataItem, memberId: string) => (conversation.buyerId === memberId ? 'buyerUnreadCount' : 'sellerUnreadCount');

export async function getParticipantConversation(conversationId: string, memberId: string): Promise<WixDataItem> {
  const conversation = conversationId ? await elevatedGet(COLLECTIONS.conversations, conversationId) : null;
  if (!conversation || (conversation.buyerId !== memberId && conversation.sellerId !== memberId)) throw new HttpError(404, 'api.conversationNotFound');
  return conversation;
}

export interface SendContext { senderName: string; siteUrl: string }

/** Opens (or reuses) the buyer's conversation with the seller about a listing. `created` is true for a new one. */
export async function openConversation(buyer: CurrentMember, listing: WixDataItem): Promise<{ conversation: WixDataItem; created: boolean }> {
  const existing = await elevatedQuery(COLLECTIONS.conversations, { filter: { buyerId: buyer.id, listingId: listing._id }, paging: { limit: 1 } });
  if (existing.items[0]) return { conversation: existing.items[0], created: false };
  const now = new Date();
  const conversation = await elevatedInsert(COLLECTIONS.conversations, {
    buyerId: buyer.id, buyerName: buyer.name, sellerId: listing.sellerId, sellerName: listing.sellerName ?? '',
    listingId: listing._id, listingTitle: listing.title ?? '', listingImage: listing.coverImage ?? listing.images?.[0] ?? '',
    lastMessage: '', lastMessageAt: null, lastSenderId: '', buyerUnreadCount: 0, sellerUnreadCount: 0, createdAt: now, updatedAt: now,
  });
  await bumpCounter(COLLECTIONS.listings, listing._id, 'messageCount', 1);
  return { conversation, created: true };
}

/**
 * Saves a message, then atomically updates the conversation preview and the recipient's unread counter.
 * When this is the recipient's first unread message, an alert is sent (one per burst, not one per message).
 */
export async function sendMessage(conversation: WixDataItem, senderId: string, text: string, context: SendContext, extra: Record<string, unknown> = {}, options: { alert?: boolean } = {}): Promise<WixDataItem> {
  const receiverId = conversation.buyerId === senderId ? conversation.sellerId : conversation.buyerId;
  if (!receiverId) throw new HttpError(400, 'api.recipientMissing');
  const now = new Date();
  // `extra` carries an offer message's fields (messageType OFFER, offer ID, event and amount).
  const saved = await elevatedInsert(COLLECTIONS.messages, { conversationId: conversation._id, senderId, receiverId, message: text, messageType: 'TEXT', ...extra, read: false, createdAt: now });
  const unreadField = unreadFieldFor(conversation, receiverId);
  const updated = await patchItem(COLLECTIONS.conversations, conversation._id, [
    setField('lastMessage', text.slice(0, 200)), setField('lastMessageAt', now), setField('lastSenderId', senderId), setField('updatedAt', now),
    incrementField(unreadField, 1),
  ]);
  // Live delivery is a bonus: the inbox also polls, so a publish failure must not fail the send.
  // Publish only a refresh hint; clients must fetch through the participant-checked messages API.
  runInBackground('Publish marketplace message', () => publisher.publish({ name: 'marketplace-messages', resourceId: String(conversation._id) }, { messageId: saved._id }));
  // Offer messages skip the new-message alert: the offer sends its own update.
  if (options.alert !== false && Number(updated?.[unreadField]) === 1) {
    runInBackground('Notify message recipient', () => notifyNewMessage({ conversation, messageId: saved._id, recipientId: receiverId, senderName: context.senderName, text, siteUrl: context.siteUrl }));
  }
  return saved;
}

/**
 * Marks the reader's unread messages as read and lowers their unread counter by exactly the number of
 * messages this call flipped. Each message is flipped with a conditional patch tagged with a unique marker,
 * so two tabs reading at once can't both count the same message.
 */
export async function markConversationRead(conversation: WixDataItem, readerId: string, messages: WixDataItem[]): Promise<void> {
  const unread = messages.filter((message) => message.receiverId === readerId && message.read !== true && !message.readAt);
  if (!unread.length) return;
  const now = new Date(), marker = crypto.randomUUID();
  const results = await Promise.all(unread.map(async (message) => {
    try {
      const patched = await patchItem(COLLECTIONS.messages, message._id, [setField('read', true), setField('readAt', now), setField('readMarker', marker)], { read: { $ne: true } });
      message.read = true; message.readAt = now;
      return patched?.readMarker === marker;
    } catch { return false; }
  }));
  const flipped = results.filter(Boolean).length;
  if (!flipped) return;
  const unreadField = unreadFieldFor(conversation, readerId);
  const updated = await patchItem(COLLECTIONS.conversations, conversation._id, [incrementField(unreadField, -flipped)]);
  // Counters written before this fix may have drifted; never leave one negative.
  if (Number(updated?.[unreadField]) < 0) await patchItem(COLLECTIONS.conversations, conversation._id, [setField(unreadField, 0)]);
}

export async function unreadTotal(memberId: string): Promise<number> {
  const [asBuyer, asSeller] = await Promise.all([
    elevatedQuery(COLLECTIONS.conversations, { filter: { buyerId: memberId, buyerUnreadCount: { $gt: 0 } }, paging: { limit: 100 } }),
    elevatedQuery(COLLECTIONS.conversations, { filter: { sellerId: memberId, sellerUnreadCount: { $gt: 0 } }, paging: { limit: 100 } }),
  ]);
  return asBuyer.items.reduce((sum, item) => sum + Number(item.buyerUnreadCount ?? 0), 0)
    + asSeller.items.reduce((sum, item) => sum + Number(item.sellerUnreadCount ?? 0), 0);
}
