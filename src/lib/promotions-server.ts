/**
 * Paid promotions. A seller pays the price the site owner set, with Stripe Checkout on the owner's
 * platform account (no seller transfer: the marketplace keeps it). Once paid, the listing's
 * `promotedUntil` moves forward by the promotion's days and the feed shows it first.
 *
 * Settlement arrives through the same webhook as orders (sessions carry `kind: promotion`), or when
 * the seller comes back from Stripe, whichever is first. Both are idempotent.
 */
import Stripe from 'stripe';
import { COLLECTIONS, HttpError, elevatedGet, getSettings, translatorFor, type CurrentMember } from './server';
import { contextDb, platformFrom, platformRow, requirePlatform, stripeError, summarize, type PaymentsDb, type StripePlatform } from './stripe-server';
import { toMinorUnits } from './commerce';
import type { PromotionOffer } from './promotions';

export { PROMOTION_ID_PARAM, PROMOTION_PARAM, type PromotionOffer } from './promotions';

/* eslint-disable @typescript-eslint/no-explicit-any -- Wix Data items are schemaless records */
type DataItem = Record<string, any> & { _id: string };

const DAY_MS = 86_400_000;
const CHECKOUT_SECONDS = 31 * 60;
const KIND = 'promotion';

export type PromotionStatus = 'PENDING' | 'PAID' | 'EXPIRED' | 'FAILED';

/** Whether sellers can promote now (the owner turned it on, set a price, and connected Stripe), and its terms. */
export async function promotionOffer(): Promise<PromotionOffer> {
  const [settings, row] = await Promise.all([getSettings(), platformRow(contextDb).catch(() => null)]);
  const currency = settings.defaultCurrency;
  const enabled = settings.promotionsEnabled && settings.promotionPrice > 0 && Boolean(currency) && summarize(row).configured;
  return { enabled, price: settings.promotionPrice, currency, days: settings.promotionDays };
}

export const isPromotionSession = (session: Stripe.Checkout.Session) => session.metadata?.kind === KIND;

/** Starts Stripe Checkout for promoting one of the seller's live listings; returns the Stripe page. */
export async function startPromotion(seller: CurrentMember, listingId: string, urls: (promotionId: string) => { successUrl: string; cancelUrl: string }): Promise<string> {
  const offer = await promotionOffer();
  if (!offer.enabled) throw new HttpError(409, 'api.promotionsOff');
  const listing = listingId ? await elevatedGet(COLLECTIONS.listings, listingId).catch(() => null) as DataItem | null : null;
  if (!listing || listing.sellerId !== seller.id) throw new HttpError(404, 'api.listingNotFound');
  if (listing.status !== 'ACTIVE') throw new HttpError(409, 'api.promoteActiveOnly');
  const platform = await requirePlatform();
  const now = new Date(), expiresAt = Math.floor(now.getTime() / 1000) + CHECKOUT_SECONDS;
  const promotion = await contextDb.insert(COLLECTIONS.promotions, {
    listingId, listingTitle: String(listing.title ?? ''), sellerId: seller.id, sellerName: seller.name,
    amount: offer.price, currency: offer.currency, days: offer.days, status: 'PENDING' satisfies PromotionStatus,
    livemode: platform.summary.livemode, createdAt: now,
  });
  try {
    const settings = await getSettings(), translator = await translatorFor(settings.language);
    const duration = translator.t('promo.days', { count: offer.days });
    const { successUrl, cancelUrl } = urls(promotion._id);
    const session = await platform.stripe.checkout.sessions.create({
      mode: 'payment',
      line_items: [{ quantity: 1, price_data: { currency: offer.currency.toLowerCase(), unit_amount: toMinorUnits(offer.price, offer.currency), product_data: { name: translator.t('promo.lineItem', { title: String(listing.title ?? '').slice(0, 150) || translator.t('listing.untitled'), duration }) } } }],
      client_reference_id: promotion._id,
      metadata: { kind: KIND, promotionId: promotion._id, listingId, wixMemberId: seller.id },
      payment_intent_data: { description: translator.t('promo.lineItem', { title: String(listing.title ?? '').slice(0, 150), duration }), metadata: { kind: KIND, promotionId: promotion._id } },
      success_url: successUrl, cancel_url: cancelUrl, expires_at: expiresAt,
    }, { idempotencyKey: `wix-mkt-promotion-${promotion._id}` });
    if (!session.url) throw new Error('Stripe returned no checkout page');
    await contextDb.set(COLLECTIONS.promotions, promotion._id, { checkoutSessionId: session.id });
    return session.url;
  } catch (error) {
    await contextDb.set(COLLECTIONS.promotions, promotion._id, { status: 'FAILED' satisfies PromotionStatus }).catch(() => undefined);
    throw stripeError(error, 'api.checkoutFailed');
  }
}

/** Extends the listing's promotion once the payment cleared. Runs once per promotion. */
async function settle(platform: StripePlatform, session: Stripe.Checkout.Session, db: PaymentsDb): Promise<void> {
  if (session.payment_status === 'unpaid') return;
  const id = session.client_reference_id || session.metadata?.promotionId || '';
  const promotion = id ? (await db.find(COLLECTIONS.promotions, { _id: id }, 1, true))[0] : undefined;
  if (!promotion || promotion.status !== 'PENDING') return;
  const now = Date.now();
  const saved = await db.set(COLLECTIONS.promotions, promotion._id, {
    status: 'PAID' satisfies PromotionStatus, paidAt: new Date(now),
    paymentIntentId: typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent?.id ?? '',
  }, { status: 'PENDING' }).catch(() => null);
  if (saved?.status !== 'PAID') return;
  const listing = (await db.find(COLLECTIONS.listings, { _id: promotion.listingId }, 1, true))[0];
  if (!listing) return;
  // A new promotion starts when the current one ends, so buying twice adds up.
  const current = listing.promotedUntil ? new Date(listing.promotedUntil).getTime() : 0;
  const endsAt = new Date(Math.max(now, current) + (Number(promotion.days) || 1) * DAY_MS);
  await db.set(COLLECTIONS.listings, listing._id, { promotedUntil: endsAt });
  await db.set(COLLECTIONS.promotions, promotion._id, { endsAt });
}

/** Webhook: a promotion's Checkout session completed, expired or failed. */
export async function handlePromotionSession(platform: StripePlatform, type: string, session: Stripe.Checkout.Session, db: PaymentsDb): Promise<void> {
  let status: PromotionStatus;
  switch (type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded':
      await settle(platform, await platform.stripe.checkout.sessions.retrieve(session.id), db);
      return;
    case 'checkout.session.expired':
      status = 'EXPIRED';
      break;
    case 'checkout.session.async_payment_failed':
      status = 'FAILED';
      break;
    default:
      return;
  }
  const id = session.client_reference_id || session.metadata?.promotionId || '';
  if (id) await db.set(COLLECTIONS.promotions, id, { status }, { status: 'PENDING' }).catch(() => undefined);
}

/** The seller is back from Stripe: settle now rather than wait for the webhook. Returns whether it's paid. */
export async function syncPromotion(sellerId: string, promotionId: string): Promise<boolean> {
  const promotion = (await contextDb.find(COLLECTIONS.promotions, { _id: promotionId, sellerId }, 1, true))[0];
  if (!promotion) return false;
  if (promotion.status === 'PAID') return true;
  if (promotion.status !== 'PENDING' || !promotion.checkoutSessionId) return false;
  const row = await platformRow(contextDb);
  if (!row?.encryptedSecretKey) return false;
  const platform = await platformFrom(row);
  const session = await platform.stripe.checkout.sessions.retrieve(promotion.checkoutSessionId);
  if (session.status === 'complete') await settle(platform, session, contextDb);
  return (await contextDb.find(COLLECTIONS.promotions, { _id: promotionId }, 1, true))[0]?.status === 'PAID';
}
