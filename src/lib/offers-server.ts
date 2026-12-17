/**
 * Price offers. A buyer offers less than the asking price; then buyer and seller take turns: the
 * one who didn't make the last move accepts, declines or counters, and the one who did may
 * withdraw. Every move is posted in the listing's conversation and notifies the other side.
 *
 * An accepted offer sets the item's price (one unit) in the buyer's cart until `acceptedUntil`.
 * It doesn't hold the item: whoever pays first gets it, as with any other purchase.
 */
import { COLLECTIONS, HttpError, elevatedGet, serverTranslator, type CurrentMember } from './server';
import { contextDb, contextOps, type PaymentsDb } from './stripe-server';
import { openConversation, sendMessage } from './messaging';
import { notifyMember } from './member-updates-server';
import { awaySellers } from './seller-profile-server';
import { fromMinorUnits, toAmount, toMinorUnits } from './commerce';
import { formatMoney } from './i18n/core';
import { runInBackground } from '../backend/run-in-background';
import {
  OFFER_HOLD_HOURS, OFFER_RESPONSE_HOURS, effectiveOfferStatus,
  type OfferAction, type OfferEvent, type OfferMessageFields, type OfferStatus, type OfferView,
} from './offers';

/* eslint-disable @typescript-eslint/no-explicit-any -- Wix Data items are schemaless records */
type DataItem = Record<string, any> & { _id: string };

const HOUR_MS = 3_600_000;
const OPEN: OfferStatus[] = ['PENDING', 'ACCEPTED'];

const iso = (value: unknown): string | null => {
  const date = value instanceof Date ? value : typeof value === 'string' ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date.toISOString() : null;
};

function toView(row: DataItem, memberId: string): OfferView {
  const role = row.buyerId === memberId ? 'BUYER' : 'SELLER';
  const status = effectiveOfferStatus(row);
  return {
    _id: row._id, listingId: String(row.listingId ?? ''), listingTitle: String(row.listingTitle ?? ''), listingImage: String(row.listingImage ?? ''),
    sellerId: String(row.sellerId ?? ''), sellerName: String(row.sellerName ?? ''), buyerId: String(row.buyerId ?? ''), buyerName: String(row.buyerName ?? ''),
    conversationId: String(row.conversationId ?? ''), amount: toAmount(row.amount), currency: String(row.currency ?? ''), status,
    lastBy: row.lastBy === 'SELLER' ? 'SELLER' : 'BUYER', role, myTurn: status === 'PENDING' && row.lastBy !== role,
    respondBy: iso(row.respondBy), acceptedUntil: iso(row.acceptedUntil),
  };
}

/** An offer amount in the listing's currency: more than zero and below the asking price. */
function offerAmount(value: unknown, listing: DataItem): number {
  const currency = String(listing.currency ?? ''), amount = Number(value);
  if (!currency || !Number.isFinite(amount) || amount <= 0) throw new HttpError(400, 'api.offerAmount');
  const minor = toMinorUnits(amount, currency);
  if (minor <= 0 || minor >= toMinorUnits(toAmount(listing.price), currency)) throw new HttpError(400, 'api.offerAmount');
  return fromMinorUnits(minor, currency);
}

async function offerableListing(listingId: string, buyerId: string): Promise<DataItem> {
  const listing = listingId ? await elevatedGet(COLLECTIONS.listings, listingId).catch(() => null) as DataItem | null : null;
  if (!listing || listing.status !== 'ACTIVE' || listing.salePending) throw new HttpError(409, 'api.listingUnavailable');
  if (!listing.sellerId || listing.sellerId === buyerId) throw new HttpError(400, 'api.cannotOfferOwn');
  if (!(toAmount(listing.price) > 0) || !listing.currency) throw new HttpError(409, 'api.offersUnavailable');
  if ((await awaySellers(contextDb, [listing.sellerId])).has(listing.sellerId)) throw new HttpError(409, 'api.sellerAway');
  return listing;
}

/** Posts the move in the conversation, in the marketplace language (the inbox re-renders it in the viewer's). */
async function postMove(conversationId: string, sender: CurrentMember, offer: DataItem, event: OfferEvent, siteUrl: string): Promise<void> {
  const conversation = await elevatedGet(COLLECTIONS.conversations, conversationId).catch(() => null) as DataItem | null;
  if (!conversation) return;
  const translator = await serverTranslator();
  const amount = formatMoney(translator.locale, toAmount(offer.amount), String(offer.currency ?? ''), translator.t('price.free'));
  const fields: OfferMessageFields = { messageType: 'OFFER', offerId: offer._id, offerEvent: event, amount: toAmount(offer.amount), currency: String(offer.currency ?? '') };
  await sendMessage(conversation, sender.id, translator.t(`offer.event.${event}`, { amount }), { senderName: sender.name, siteUrl }, { ...fields }, { alert: false });
}

export async function makeOffer(buyer: CurrentMember, listingId: string, value: unknown, siteUrl: string): Promise<OfferView> {
  const listing = await offerableListing(listingId, buyer.id);
  const amount = offerAmount(value, listing);
  const existing = await contextDb.find(COLLECTIONS.offers, { buyerId: buyer.id, listingId: listing._id, status: { $in: OPEN } }, 20, true);
  if (existing.some((row) => OPEN.includes(effectiveOfferStatus(row)))) throw new HttpError(409, 'api.offerOpen');

  const { conversation } = await openConversation(buyer, listing);
  const now = Date.now();
  const offer = await contextDb.insert(COLLECTIONS.offers, {
    listingId: listing._id, listingTitle: String(listing.title ?? ''), listingImage: String(listing.coverImage ?? listing.images?.[0] ?? ''),
    sellerId: listing.sellerId, sellerName: String(listing.sellerName ?? ''), buyerId: buyer.id, buyerName: buyer.name,
    conversationId: conversation._id, amount, currency: listing.currency, status: 'PENDING' satisfies OfferStatus, lastBy: 'BUYER',
    respondBy: new Date(now + OFFER_RESPONSE_HOURS * HOUR_MS), acceptedUntil: null, orderId: '', revision: crypto.randomUUID(),
    createdAt: new Date(now), updatedAt: new Date(now),
  });
  await postMove(conversation._id, buyer, offer, 'MADE', siteUrl);
  runInBackground('Notify seller of an offer', () => notifyMember(contextOps, listing.sellerId, { kind: 'OFFER_RECEIVED', listingTitle: offer.listingTitle }, { listingId: listing._id, email: true, money: { amount, currency: listing.currency } }));
  return toView(offer, buyer.id);
}

const EVENTS: Record<OfferAction, OfferEvent> = { ACCEPT: 'ACCEPTED', DECLINE: 'DECLINED', COUNTER: 'COUNTERED', WITHDRAW: 'WITHDRAWN' };

/** Accept, decline or counter the other side's move, or withdraw one's own. */
export async function respondToOffer(member: CurrentMember, offerId: string, action: OfferAction, value: unknown, siteUrl: string): Promise<OfferView> {
  const row = offerId ? (await contextDb.find(COLLECTIONS.offers, { _id: offerId }, 1, true))[0] : undefined;
  if (!row || (row.buyerId !== member.id && row.sellerId !== member.id)) throw new HttpError(404, 'api.offerNotFound');
  if (effectiveOfferStatus(row) !== 'PENDING') throw new HttpError(409, 'api.offerNotFound');
  const role = row.buyerId === member.id ? 'BUYER' : 'SELLER', myTurn = row.lastBy !== role;
  if (action === 'WITHDRAW' ? myTurn : !myTurn) throw new HttpError(409, 'api.offerNotYourTurn');

  const now = Date.now();
  let fields: Record<string, unknown>;
  if (action === 'ACCEPT' || action === 'COUNTER') {
    const listing = await offerableListing(String(row.listingId), String(row.buyerId));
    fields = action === 'ACCEPT'
      ? { status: 'ACCEPTED' satisfies OfferStatus, acceptedUntil: new Date(now + OFFER_HOLD_HOURS * HOUR_MS) }
      : { status: 'PENDING' satisfies OfferStatus, amount: offerAmount(value, listing), lastBy: role, respondBy: new Date(now + OFFER_RESPONSE_HOURS * HOUR_MS) };
  } else fields = { status: (action === 'DECLINE' ? 'DECLINED' : 'WITHDRAWN') satisfies OfferStatus };

  const revision = crypto.randomUUID();
  const saved = await contextDb.set(COLLECTIONS.offers, row._id, { ...fields, revision, updatedAt: new Date(now) }, { revision: row.revision ?? { $exists: false } })
    .catch(() => null);
  if (saved?.revision !== revision) throw new HttpError(409, 'api.offerChanged');

  await postMove(String(row.conversationId), member, saved, EVENTS[action], siteUrl);
  const other = role === 'BUYER' ? String(row.sellerId) : String(row.buyerId);
  const money = { amount: toAmount(saved.amount), currency: String(saved.currency ?? '') };
  const notice = { ACCEPT: 'OFFER_ACCEPTED', COUNTER: 'OFFER_COUNTERED', DECLINE: 'OFFER_DECLINED', WITHDRAW: null } as const;
  const kind = notice[action];
  if (kind) runInBackground('Notify the other side of an offer', () => notifyMember(contextOps, other, { kind, listingTitle: String(row.listingTitle ?? '') }, { listingId: String(row.listingId), email: kind !== 'OFFER_DECLINED', money }));
  return toView(saved, member.id);
}

/** The member's offers on a listing (as buyer) or in a conversation (either side), newest first. */
export async function listOffers(memberId: string, scope: { listingId?: string; conversationId?: string }): Promise<OfferView[]> {
  const filter = scope.conversationId
    ? { conversationId: scope.conversationId, $or: [{ buyerId: memberId }, { sellerId: memberId }] }
    : { listingId: scope.listingId, buyerId: memberId };
  const rows = await contextDb.find(COLLECTIONS.offers, filter, 50, true);
  return rows.sort((a, b) => new Date(b.updatedAt ?? 0).getTime() - new Date(a.updatedAt ?? 0).getTime()).map((row) => toView(row, memberId));
}

/** The buyer's accepted offers that still set a price, by listing. */
export async function acceptedOffers(db: PaymentsDb, buyerId: string, listingIds: string[]): Promise<Map<string, DataItem>> {
  const ids = [...new Set(listingIds.filter(Boolean))];
  if (!ids.length) return new Map();
  const rows = await db.find(COLLECTIONS.offers, { buyerId, listingId: { $in: ids }, status: 'ACCEPTED' }, 100, true);
  const valid = rows.filter((row) => effectiveOfferStatus(row) === 'ACCEPTED')
    .sort((a, b) => new Date(b.updatedAt ?? 0).getTime() - new Date(a.updatedAt ?? 0).getTime());
  const result = new Map<string, DataItem>();
  for (const row of valid) if (!result.has(row.listingId)) result.set(row.listingId, row);
  return result;
}

/** Marks offers used by a paid order, so their price can't be used again. */
export async function markOffersPurchased(db: PaymentsDb, offerIds: string[], orderId: string): Promise<void> {
  for (const id of [...new Set(offerIds.filter(Boolean))]) {
    await db.set(COLLECTIONS.offers, id, { status: 'PURCHASED' satisfies OfferStatus, orderId, updatedAt: new Date() }, { status: 'ACCEPTED' })
      .catch((error) => console.error('[offers] Unable to mark an offer as used', id, error));
  }
}
