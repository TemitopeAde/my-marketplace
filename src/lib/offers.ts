/** Price offers: types and rules shared by the site widgets and the API. */

export type OfferStatus = 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'WITHDRAWN' | 'EXPIRED' | 'PURCHASED';
export type OfferEvent = 'MADE' | 'COUNTERED' | 'ACCEPTED' | 'DECLINED' | 'WITHDRAWN';
export type OfferAction = 'ACCEPT' | 'DECLINE' | 'COUNTER' | 'WITHDRAW';
export const OFFER_ACTIONS: OfferAction[] = ['ACCEPT', 'DECLINE', 'COUNTER', 'WITHDRAW'];

/** The other side has this long to reply to an offer or counteroffer. */
export const OFFER_RESPONSE_HOURS = 48;
/** An accepted price stays in the buyer's cart this long. */
export const OFFER_HOLD_HOURS = 48;

/** An offer as one of its two members sees it. */
export interface OfferView {
  _id: string; listingId: string; listingTitle: string; listingImage: string;
  sellerId: string; sellerName: string; buyerId: string; buyerName: string; conversationId: string;
  amount: number; currency: string; status: OfferStatus;
  lastBy: 'BUYER' | 'SELLER'; role: 'BUYER' | 'SELLER';
  /** The viewer is the one to accept, decline or counter. */
  myTurn: boolean;
  respondBy: string | null; acceptedUntil: string | null;
}

/** Offer messages in a conversation carry the event and amount, so they read in the current language. */
export interface OfferMessageFields { messageType: 'OFFER'; offerId: string; offerEvent: OfferEvent; amount: number; currency: string }

const time = (value: unknown): number => {
  const date = value instanceof Date ? value : typeof value === 'string' ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date.getTime() : 0;
};

/** The status now: an unanswered offer or an accepted price that ran out has expired. */
export function effectiveOfferStatus(offer: { status?: unknown; respondBy?: unknown; acceptedUntil?: unknown } | Record<string, unknown>, now = Date.now()): OfferStatus {
  const status = String(offer.status ?? 'PENDING') as OfferStatus;
  if (status === 'PENDING' && time(offer.respondBy) && time(offer.respondBy) < now) return 'EXPIRED';
  if (status === 'ACCEPTED' && time(offer.acceptedUntil) && time(offer.acceptedUntil) < now) return 'EXPIRED';
  return status;
}
