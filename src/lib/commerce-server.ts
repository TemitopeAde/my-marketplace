/**
 * Cart and checkout. A buyer pays once with Stripe Checkout on the site owner's platform account;
 * after payment the app transfers each seller their items and shipping minus the marketplace
 * commission ("separate charges and transfers": the order ID is the transfer group).
 *
 * Listings are one-of-a-kind, so an item is held for the buyer while they pay (reservedBy/Until).
 * If two payments still race for the same item, the later buyer is refunded for it.
 *
 * Refunds the owner makes in their Stripe dashboard reach the order through the webhook; sellers
 * keep their payouts unless the owner also reverses the transfers, which the order then records.
 *
 * Amounts are kept in each listing's own currency, in major units (as prices are entered), and
 * converted to Stripe's minor units with the currency's own decimal places. No currency is assumed.
 */
import type Stripe from 'stripe';
import { COLLECTIONS, HttpError, elevatedQuery, getSettings, patchFields, translatorFor, type CurrentMember } from './server';
import {
  contextDb, contextOps, platformFrom, platformRow, requirePlatform, sellerAccounts, stripeError, summarize, supportedCountries,
  type AppOps, type PaymentsDb, type StripePlatform,
} from './stripe-server';
import { emailSeller } from './seller-email-server';
import { sellerUpdateText } from './seller-notifications';
import {
  fromMinorUnits, resolveDelivery, sumMoney, toAmount, toMinorUnits,
  type CartItemView, type CartResponse, type DeliveryChoice, type OrderItem, type OrderPayout, type OrderStatus, type OrderView,
  type PurchaseBlock, type PurchaseInfo, type ShippingAddress,
} from './commerce';
import type { DeliveryMethod } from './types';
import type { SiteKey } from './i18n/types';

/* eslint-disable @typescript-eslint/no-explicit-any -- Wix Data items are schemaless records */
type DataItem = Record<string, any> & { _id: string };

/** Stripe Checkout sessions last at least 30 minutes; items are held a little longer than the session. */
const CHECKOUT_SECONDS = 31 * 60;
const HOLD_MS = (CHECKOUT_SECONDS + 120) * 1000;
const MAX_CART_ITEMS = 50;

const BLOCK_ERRORS: Record<PurchaseBlock, SiteKey> = {
  SOLD: 'api.itemSold', UNAVAILABLE: 'api.listingUnavailable', NOT_FOR_SALE: 'api.notForSale', OWN_LISTING: 'api.cannotBuyOwn',
  SELLER_NOT_READY: 'api.sellerNotReady', RESERVED: 'api.itemReserved', OTHER_CURRENCY: 'api.otherCurrency',
};

const asTime = (value: unknown): number => {
  const date = value instanceof Date ? value : typeof value === 'string' ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date.getTime() : 0;
};
const toIso = (value: unknown): string | null => (asTime(value) ? new Date(asTime(value)).toISOString() : null);
const imageOf = (listing: DataItem): string => String(listing.coverImage || (Array.isArray(listing.images) ? listing.images[0] : '') || listing.image || '');

/** Another buyer is paying for this item right now. A member's own hold never blocks them. */
const heldForOther = (listing: DataItem, memberId: string | null, now: number) =>
  Boolean(listing.reservedBy) && asTime(listing.reservedUntil) > now && listing.reservedFor !== memberId;

/** Why `memberId` can't buy `listing` now, or null when they can. */
function purchaseBlock(listing: DataItem | undefined, memberId: string | null, sellerReady: boolean, now: number): PurchaseBlock | null {
  if (!listing) return 'UNAVAILABLE';
  if (listing.status === 'SOLD') return 'SOLD';
  if (listing.status !== 'ACTIVE' || listing.salePending) return 'UNAVAILABLE';
  if (!(toAmount(listing.price) > 0) || !listing.currency) return 'NOT_FOR_SALE';
  if (memberId && listing.sellerId === memberId) return 'OWN_LISTING';
  if (!sellerReady) return 'SELLER_NOT_READY';
  if (heldForOther(listing, memberId, now)) return 'RESERVED';
  return null;
}

async function listingsById(ids: string[], db: PaymentsDb = contextDb): Promise<Map<string, DataItem>> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.length) return new Map();
  return new Map((await db.find(COLLECTIONS.listings, { _id: { $in: unique } }, 100)).map((listing) => [listing._id, listing]));
}

const sellerReady = (accounts: Map<string, DataItem>, sellerId: unknown) => accounts.get(String(sellerId ?? ''))?.status === 'ACTIVE';

// ---------------------------------------------------------------------------------------------
// Listing page

/** Whether the viewer can add this listing to their cart. */
export async function purchaseInfo(listing: DataItem, viewerId: string | null): Promise<PurchaseInfo> {
  const summary = summarize(await platformRow(contextDb));
  const deliveryMethod = (listing.deliveryMethod ?? 'PICKUP') as DeliveryMethod;
  const base = { enabled: summary.configured, shippingFee: toAmount(listing.shippingFee), deliveryMethod, inCart: false };
  if (!summary.configured) return { ...base, purchasable: false, reason: null };
  const [accounts, inCart] = await Promise.all([
    sellerAccounts([listing.sellerId], summary),
    viewerId ? contextDb.find(COLLECTIONS.cartItems, { memberId: viewerId, listingId: listing._id }).then((rows) => rows.length > 0) : false,
  ]);
  const reason = purchaseBlock(listing, viewerId, sellerReady(accounts, listing.sellerId), Date.now());
  return { ...base, purchasable: !reason, reason, inCart };
}

// ---------------------------------------------------------------------------------------------
// Cart

const cartRows = (memberId: string) => contextDb.find(COLLECTIONS.cartItems, { memberId }, MAX_CART_ITEMS);

export async function cartCount(memberId: string): Promise<number> {
  return (await cartRows(memberId)).length;
}

export async function getCart(memberId: string): Promise<CartResponse> {
  const summary = summarize(await platformRow(contextDb));
  const rows = await cartRows(memberId);
  const listings = await listingsById(rows.map((row) => row.listingId));
  // Rows whose listing was deleted can't come back: drop them.
  const gone = rows.filter((row) => !listings.has(row.listingId));
  if (gone.length) await Promise.all(gone.map((row) => contextDb.remove(COLLECTIONS.cartItems, row._id).catch(() => undefined)));

  const kept = rows.filter((row) => listings.has(row.listingId))
    .sort((a, b) => asTime(a.addedAt) - asTime(b.addedAt));
  const accounts = await sellerAccounts(kept.map((row) => listings.get(row.listingId)!.sellerId), summary);
  const now = Date.now();
  const items: CartItemView[] = kept.map((row) => {
    const listing = listings.get(row.listingId)!;
    const deliveryMethod = (listing.deliveryMethod ?? 'PICKUP') as DeliveryMethod, delivery = resolveDelivery(deliveryMethod, row.delivery);
    return {
      listingId: listing._id, title: String(listing.title ?? ''), image: imageOf(listing), price: toAmount(listing.price), currency: String(listing.currency ?? ''),
      listingShippingFee: toAmount(listing.shippingFee), shippingFee: delivery === 'SHIPPING' ? toAmount(listing.shippingFee) : 0,
      deliveryMethod, delivery, sellerId: String(listing.sellerId ?? ''), sellerName: String(listing.sellerName ?? ''),
      reason: summary.configured ? purchaseBlock(listing, memberId, sellerReady(accounts, listing.sellerId), now) : 'NOT_FOR_SALE',
    };
  });
  // One payment has one currency: the first payable item's. Others wait in the cart.
  const currency = items.find((item) => !item.reason)?.currency ?? '';
  for (const item of items) if (!item.reason && item.currency !== currency) item.reason = 'OTHER_CURRENCY';
  const payable = items.filter((item) => !item.reason);
  const subtotal = sumMoney(payable.map((item) => item.price), currency), shipping = sumMoney(payable.map((item) => item.shippingFee), currency);
  return { enabled: summary.configured, livemode: summary.livemode, items, currency, subtotal, shipping, total: sumMoney([subtotal, shipping], currency), payable: payable.length };
}

/** Adds a listing to the member's cart, or updates the delivery choice if it is already there. */
export async function addToCart(memberId: string, listingId: string, delivery: unknown): Promise<CartResponse> {
  const summary = summarize(await platformRow(contextDb));
  if (!summary.configured) throw new HttpError(409, 'api.checkoutUnavailable');
  const listing = (await listingsById([listingId])).get(listingId);
  const accounts = await sellerAccounts([String(listing?.sellerId ?? '')], summary);
  const block = purchaseBlock(listing, memberId, sellerReady(accounts, listing?.sellerId), Date.now());
  // An item another buyer is paying for can still wait in the cart: the hold may lapse.
  if (block && block !== 'RESERVED') throw new HttpError(409, BLOCK_ERRORS[block]);
  const existing = (await contextDb.find(COLLECTIONS.cartItems, { memberId, listingId }))[0];
  const choice = resolveDelivery(listing!.deliveryMethod, delivery);
  if (existing) await contextDb.set(COLLECTIONS.cartItems, existing._id, { delivery: choice });
  else {
    if ((await cartRows(memberId)).length >= MAX_CART_ITEMS) throw new HttpError(409, 'api.cartFull', { max: MAX_CART_ITEMS });
    await contextDb.insert(COLLECTIONS.cartItems, { memberId, listingId, delivery: choice, addedAt: new Date() });
  }
  return getCart(memberId);
}

export async function removeFromCart(memberId: string, listingId: string): Promise<CartResponse> {
  for (const row of await contextDb.find(COLLECTIONS.cartItems, { memberId, listingId }, 10)) await contextDb.remove(COLLECTIONS.cartItems, row._id);
  return getCart(memberId);
}

// ---------------------------------------------------------------------------------------------
// Checkout

/** Short, readable order number for receipts and support (not a secret). */
function orderNumber(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join('');
}

async function releaseHolds(orderId: string, listingIds: string[], db: PaymentsDb): Promise<void> {
  const listings = await listingsById(listingIds, db);
  await Promise.all([...listings.values()].filter((listing) => listing.reservedBy === orderId)
    .map((listing) => db.set(COLLECTIONS.listings, listing._id, { reservedBy: '', reservedFor: '', reservedUntil: null }).catch((error) => console.error('[checkout] Unable to release hold', listing._id, error))));
}

/** Holds every item for the order. False (and nothing held) if any is gone or held for someone else. */
async function holdItems(orderId: string, memberId: string, listingIds: string[]): Promise<boolean> {
  const until = new Date(Date.now() + HOLD_MS);
  await Promise.all(listingIds.map((id) => patchFields(COLLECTIONS.listings, id, { reservedBy: orderId, reservedFor: memberId, reservedUntil: until })));
  // Read back: if two buyers held the same item at once, only the last write stands.
  const listings = await listingsById(listingIds);
  const held = listingIds.every((id) => listings.get(id)?.reservedBy === orderId && listings.get(id)?.status === 'ACTIVE');
  if (!held) await releaseHolds(orderId, listingIds, contextDb);
  return held;
}

/** Closes the buyer's earlier unpaid checkouts, so the same item can't be paid for twice. */
async function closeOpenCheckouts(buyerId: string, platform: StripePlatform): Promise<void> {
  const open = await contextDb.find(COLLECTIONS.orders, { buyerId, status: 'PENDING' }, 20);
  for (const order of open) {
    if (!order.checkoutSessionId) { await closeOrder(order, 'FAILED', contextDb); continue; }
    try {
      await platform.stripe.checkout.sessions.expire(order.checkoutSessionId);
      await closeOrder(order, 'EXPIRED', contextDb);
    } catch {
      // Already complete or expired: the webhook (or the next sync) settles it.
      const session = await platform.stripe.checkout.sessions.retrieve(order.checkoutSessionId).catch(() => null);
      if (session?.status === 'expired') await closeOrder(order, 'EXPIRED', contextDb);
    }
  }
}

export interface CheckoutUrls { successUrl: string; cancelUrl: string }

/**
 * Starts Stripe Checkout for every payable item in the member's cart and returns the Stripe page
 * to open. Items that can't be bought now stay in the cart.
 */
export async function startCheckout(member: CurrentMember, urls: (orderId: string) => CheckoutUrls): Promise<string> {
  const [platform, settings, cart] = await Promise.all([requirePlatform(), getSettings(), getCart(member.id)]);
  const payable = cart.items.filter((item) => !item.reason);
  if (!payable.length) throw new HttpError(409, cart.items.length ? 'api.cartNothingPayable' : 'api.cartEmpty');
  const { currency } = cart, percent = settings.commissionPercent;
  const accounts = await sellerAccounts(payable.map((item) => item.sellerId), platform.summary);
  const items: OrderItem[] = payable.map((item) => ({
    listingId: item.listingId, title: item.title, image: item.image, sellerId: item.sellerId, sellerName: item.sellerName,
    sellerAccountId: String(accounts.get(item.sellerId)?.accountId ?? ''), price: item.price, shippingFee: item.shippingFee, delivery: item.delivery,
    commission: fromMinorUnits(Math.round(toMinorUnits(item.price, currency) * percent / 100), currency), refunded: false,
  }));
  const email = await contextOps.getMember(member.id, { fieldsets: ['FULL'] }).then((full) => full.loginEmail ?? '').catch(() => '');
  await closeOpenCheckouts(member.id, platform);

  const now = new Date();
  const order = await contextDb.insert(COLLECTIONS.orders, {
    number: orderNumber(), status: 'PENDING' satisfies OrderStatus, buyerId: member.id, buyerName: member.name, buyerEmail: email,
    sellerIds: [...new Set(items.map((item) => item.sellerId))], items, payouts: [], currency,
    subtotal: cart.subtotal, shipping: cart.shipping, total: cart.total, commissionTotal: sumMoney(items.map((item) => item.commission), currency),
    commissionPercent: percent, refundedTotal: 0, platformAccountId: platform.summary.platformAccountId, livemode: platform.summary.livemode,
    createdAt: now, expiresAt: new Date(now.getTime() + CHECKOUT_SECONDS * 1000),
  });
  if (!await holdItems(order._id, member.id, items.map((item) => item.listingId))) {
    await contextDb.set(COLLECTIONS.orders, order._id, { status: 'FAILED' });
    throw new HttpError(409, 'api.itemReserved');
  }

  try {
    const translator = await translatorFor(settings.language), stripeCurrency = currency.toLowerCase();
    const shipped = items.some((item) => item.delivery === 'SHIPPING');
    const countries = shipped ? await supportedCountries(platform) : [];
    if (shipped && !countries.length) throw new Error('Stripe did not return the countries to ship to');
    const { successUrl, cancelUrl } = urls(order._id);
    const session = await platform.stripe.checkout.sessions.create({
      mode: 'payment',
      line_items: items.flatMap((item) => [
        { quantity: 1, price_data: { currency: stripeCurrency, unit_amount: toMinorUnits(item.price, currency), product_data: { name: item.title.slice(0, 250) || translator.t('listing.untitled'), ...(/^https:\/\//.test(item.image) ? { images: [item.image] } : {}), metadata: { listingId: item.listingId } } } },
        ...(item.shippingFee > 0 ? [{ quantity: 1, price_data: { currency: stripeCurrency, unit_amount: toMinorUnits(item.shippingFee, currency), product_data: { name: translator.t('checkout.shippingLine', { title: item.title.slice(0, 200) }) } } }] : []),
      ]),
      client_reference_id: order._id,
      ...(email ? { customer_email: email } : {}),
      metadata: { orderId: order._id, wixMemberId: member.id },
      payment_intent_data: { transfer_group: order._id, description: translator.t('checkout.paymentDescription', { number: order.number }), metadata: { orderId: order._id } },
      ...(shipped ? { shipping_address_collection: { allowed_countries: countries as Stripe.Checkout.SessionCreateParams.ShippingAddressCollection.AllowedCountry[] }, phone_number_collection: { enabled: true } } : {}),
      success_url: successUrl, cancel_url: cancelUrl,
      expires_at: Math.floor(Date.now() / 1000) + CHECKOUT_SECONDS,
    }, { idempotencyKey: `wix-mkt-checkout-${order._id}` });
    if (!session.url) throw new Error('Stripe returned no checkout page');
    await contextDb.set(COLLECTIONS.orders, order._id, { checkoutSessionId: session.id });
    return session.url;
  } catch (error) {
    await releaseHolds(order._id, items.map((item) => item.listingId), contextDb);
    await contextDb.set(COLLECTIONS.orders, order._id, { status: 'FAILED' });
    throw stripeError(error, 'api.checkoutFailed');
  }
}

// ---------------------------------------------------------------------------------------------
// After payment (Stripe webhook, or the buyer's return as a fallback)

async function closeOrder(order: DataItem, status: 'EXPIRED' | 'FAILED', db: PaymentsDb): Promise<void> {
  if (order.status !== 'PENDING') return;
  await db.set(COLLECTIONS.orders, order._id, { status });
  await releaseHolds(order._id, (order.items as OrderItem[] ?? []).map((item) => item.listingId), db);
}

function shippingAddressOf(session: Stripe.Checkout.Session): ShippingAddress | null {
  const details = session.collected_information?.shipping_details;
  if (!details?.address) return null;
  const { address } = details;
  return {
    name: details.name ?? '', line1: address.line1 ?? '', line2: address.line2 ?? '', city: address.city ?? '', state: address.state ?? '',
    postalCode: address.postal_code ?? '', country: address.country ?? '', phone: session.customer_details?.phone ?? '',
  };
}

/** Sends each seller their share. Idempotent per order and seller, so a retried webhook can't pay twice. */
async function paySellers(platform: StripePlatform, orderId: string, currency: string, items: OrderItem[], chargeId: string): Promise<OrderPayout[]> {
  const bySeller = new Map<string, OrderItem[]>();
  for (const item of items) if (!item.refunded) bySeller.set(item.sellerId, [...(bySeller.get(item.sellerId) ?? []), item]);
  const payouts: OrderPayout[] = [];
  for (const [sellerId, sellerItems] of bySeller) {
    const gross = sellerItems.reduce((total, item) => total + toMinorUnits(item.price, currency) + toMinorUnits(item.shippingFee, currency), 0);
    const commission = sellerItems.reduce((total, item) => total + toMinorUnits(item.commission, currency), 0);
    const accountId = sellerItems[0].sellerAccountId, amount = Math.max(gross - commission, 0);
    const payout: OrderPayout = { sellerId, accountId, amount: fromMinorUnits(amount, currency), commission: fromMinorUnits(commission, currency), transferId: '', status: 'PAID', error: '' };
    try {
      if (amount > 0) {
        const transfer = await platform.stripe.transfers.create({
          amount, currency: currency.toLowerCase(), destination: accountId, transfer_group: orderId,
          // Ties the transfer to the payment, so it goes out as soon as the charge's funds exist.
          ...(chargeId ? { source_transaction: chargeId } : {}),
          metadata: { orderId, sellerId },
        }, { idempotencyKey: `wix-mkt-transfer-${orderId}-${sellerId}` });
        payout.transferId = transfer.id;
      }
    } catch (error) {
      console.error('[checkout] Transfer to seller failed', orderId, sellerId, error);
      payout.status = 'FAILED'; payout.error = (error instanceof Error ? error.message : String(error)).slice(0, 300);
    }
    payouts.push(payout);
  }
  return payouts;
}

/** Tells sellers in the Updates tab and by email. Best effort: a failure never undoes the sale. */
async function notifySellers(ops: AppOps, items: OrderItem[]): Promise<void> {
  const settings = (await ops.db.find(COLLECTIONS.settings))[0];
  const translator = await translatorFor(settings?.language);
  for (const item of items.filter((entry) => !entry.refunded)) {
    const details = { kind: 'ITEM_SOLD' as const, listingTitle: item.title };
    const { title, message } = sellerUpdateText(details, translator.t);
    await ops.db.insert(COLLECTIONS.notifications, { memberId: item.sellerId, listingId: item.listingId, kind: details.kind, listingTitle: item.title, reason: '', title, message, read: false, createdAt: new Date() })
      .catch((error) => console.error('[checkout] Unable to add the sale notification', error));
    await emailSeller(ops, translator, item.sellerId, details).catch((error) => console.error('[checkout] Unable to email the seller', error));
  }
}

/**
 * Settles a paid Checkout session: marks the items sold, refunds any that sold to someone else
 * meanwhile, pays the sellers, empties those items from the buyer's cart and tells the sellers.
 */
async function fulfillCheckout(platform: StripePlatform, sessionId: string, ops: AppOps): Promise<void> {
  const { db } = ops;
  const session = await platform.stripe.checkout.sessions.retrieve(sessionId, { expand: ['payment_intent.latest_charge'] });
  if (session.payment_status === 'unpaid') return; // A delayed payment method: async_payment_succeeded follows.
  const orderId = session.client_reference_id || session.metadata?.orderId || '';
  const order = (await db.find(COLLECTIONS.orders, { _id: orderId }))[0];
  if (!order || order.status === 'PAID' || order.status === 'REFUNDED') return;

  const currency = String(order.currency), now = new Date();
  const intent = session.payment_intent && typeof session.payment_intent === 'object' ? session.payment_intent : null;
  const charge = intent?.latest_charge, chargeId = typeof charge === 'string' ? charge : charge?.id ?? '';
  const items = (order.items as OrderItem[] ?? []).map((item) => ({ ...item }));
  const listings = await listingsById(items.map((item) => item.listingId), db);

  let refundMinor = 0;
  for (const item of items) {
    const listing = listings.get(item.listingId);
    if (listing?.status === 'SOLD' && listing.soldOrderId === order._id) continue;
    if (!listing || listing.status !== 'ACTIVE') {
      item.refunded = true;
      refundMinor += toMinorUnits(item.price, currency) + toMinorUnits(item.shippingFee, currency);
      continue;
    }
    await db.set(COLLECTIONS.listings, listing._id, { status: 'SOLD', soldAt: now, salePending: false, soldOrderId: order._id, reservedBy: '', reservedFor: '', reservedUntil: null, updatedAt: now });
  }
  let refundedAll = false;
  if (refundMinor > 0 && intent) {
    const refund = await platform.stripe.refunds.create({ payment_intent: intent.id, amount: refundMinor, metadata: { orderId: order._id, reason: 'item_no_longer_available' } }, { idempotencyKey: `wix-mkt-refund-${order._id}` })
      .catch((error) => { console.error('[checkout] Refund for unavailable items failed', order._id, error); return null; });
    refundedAll = Boolean(refund) && refundMinor >= (session.amount_total ?? Infinity);
  }

  const payouts = await paySellers(platform, order._id, currency, items, chargeId);
  await db.set(COLLECTIONS.orders, order._id, {
    status: (refundedAll ? 'REFUNDED' : 'PAID') satisfies OrderStatus, paidAt: now, paymentIntentId: intent?.id ?? '', chargeId, items, payouts,
    shippingAddress: shippingAddressOf(session), refundedTotal: fromMinorUnits(refundMinor, currency),
    commissionTotal: sumMoney(items.filter((item) => !item.refunded).map((item) => item.commission), currency),
  });

  const sold = new Set(items.map((item) => item.listingId));
  for (const row of await db.find(COLLECTIONS.cartItems, { memberId: order.buyerId }, MAX_CART_ITEMS)) {
    if (sold.has(row.listingId)) await db.remove(COLLECTIONS.cartItems, row._id).catch(() => undefined);
  }
  await notifySellers(ops, items);
}

/** The order a payment or transfer belongs to: checkout makes the order ID their transfer group. */
async function findOrder(db: PaymentsDb, orderId: string | null | undefined, fallback: Record<string, unknown> | null): Promise<DataItem | null> {
  const byId = orderId ? (await db.find(COLLECTIONS.orders, { _id: orderId }))[0] : undefined;
  return byId ?? (fallback ? (await db.find(COLLECTIONS.orders, fallback))[0] ?? null : null);
}

/**
 * Records on the order what has been refunded of its payment, whether the owner refunded it in
 * their Stripe dashboard or the app did. Reads the charge again rather than trusting the event,
 * since events can arrive out of order: a refund that later fails puts the order back to PAID.
 */
async function recordRefunds(platform: StripePlatform, chargeId: string, db: PaymentsDb): Promise<void> {
  const charge = await platform.stripe.charges.retrieve(chargeId);
  const order = await findOrder(db, charge.transfer_group, { chargeId: charge.id });
  // An order still being settled records its own refunds (fulfillCheckout).
  if (!order || (order.status !== 'PAID' && order.status !== 'REFUNDED')) return;
  await db.set(COLLECTIONS.orders, order._id, {
    status: (charge.refunded ? 'REFUNDED' : 'PAID') satisfies OrderStatus,
    refundedTotal: fromMinorUnits(charge.amount_refunded, String(order.currency)),
  });
}

/** Records transfers the owner reversed in Stripe (taking a seller's payout back) on the order's payouts. */
async function recordReversals(platform: StripePlatform, transfer: Stripe.Transfer, db: PaymentsDb): Promise<void> {
  const order = await findOrder(db, transfer.transfer_group || transfer.metadata?.orderId, null);
  if (!order) return;
  // Every transfer of the order, read fresh, so events handled out of order still leave it right.
  const reversed = new Map<string, number>();
  for await (const each of platform.stripe.transfers.list({ transfer_group: order._id, limit: 100 })) reversed.set(each.id, each.amount_reversed);
  const currency = String(order.currency);
  const payouts = ((order.payouts as OrderPayout[] | undefined) ?? []).map((payout) => (reversed.has(payout.transferId)
    ? { ...payout, reversed: fromMinorUnits(reversed.get(payout.transferId) ?? 0, currency) } : payout));
  await db.set(COLLECTIONS.orders, order._id, { payouts });
}

/** Handles a payment event from the webhook (checkout, refunds, reversed transfers). False for events it doesn't handle. */
export async function handlePaymentEvent(platform: StripePlatform, event: Stripe.Event, ops: AppOps): Promise<boolean> {
  switch (event.type) {
    case 'charge.refunded':
      if (event.livemode === platform.summary.livemode) await recordRefunds(platform, event.data.object.id, ops.db);
      return true;
    case 'charge.refund.updated': {
      const { charge } = event.data.object;
      const chargeId = typeof charge === 'string' ? charge : charge?.id;
      if (chargeId && event.livemode === platform.summary.livemode) await recordRefunds(platform, chargeId, ops.db);
      return true;
    }
    case 'transfer.reversed':
      if (event.livemode === platform.summary.livemode) await recordReversals(platform, event.data.object, ops.db);
      return true;
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded':
      await fulfillCheckout(platform, event.data.object.id, ops);
      return true;
    case 'checkout.session.expired':
    case 'checkout.session.async_payment_failed': {
      const order = (await ops.db.find(COLLECTIONS.orders, { checkoutSessionId: event.data.object.id }))[0];
      if (order) await closeOrder(order, event.type === 'checkout.session.expired' ? 'EXPIRED' : 'FAILED', ops.db);
      return true;
    }
    default:
      return false;
  }
}

/**
 * Brings the buyer's order up to date from Stripe when they return from Checkout, in case the
 * webhook hasn't arrived (or can't, as in local development).
 */
export async function syncOrder(buyerId: string, orderId: string): Promise<void> {
  const order = (await contextDb.find(COLLECTIONS.orders, { _id: orderId, buyerId }))[0];
  if (!order || order.status !== 'PENDING' || !order.checkoutSessionId) return;
  const row = await platformRow(contextDb);
  if (!row?.encryptedSecretKey) return;
  const platform = await platformFrom(row);
  const session = await platform.stripe.checkout.sessions.retrieve(order.checkoutSessionId);
  if (session.status === 'complete' && session.payment_status !== 'unpaid') await fulfillCheckout(platform, session.id, contextOps);
  else if (session.status === 'expired') await closeOrder(order, 'EXPIRED', contextDb);
}

// ---------------------------------------------------------------------------------------------
// Orders in the member's account

function toView(order: DataItem, memberId: string, role: 'BUYER' | 'SELLER'): OrderView {
  const currency = String(order.currency ?? '');
  const all = (order.items as OrderItem[] | undefined) ?? [];
  // A fully refunded order refunded every item.
  const refundedAll = order.status === 'REFUNDED';
  const items = (role === 'SELLER' ? all.filter((item) => item.sellerId === memberId) : all).map((item) => (refundedAll ? { ...item, refunded: true } : item));
  const subtotal = sumMoney(items.map((item) => item.price), currency), shipping = sumMoney(items.map((item) => item.shippingFee), currency);
  const itemRefunds = sumMoney(items.filter((item) => item.refunded).map((item) => item.price + item.shippingFee), currency);
  const ships = items.some((item) => item.delivery === 'SHIPPING');
  return {
    _id: order._id, number: String(order.number ?? ''), status: order.status as OrderStatus, role, currency, subtotal, shipping,
    total: sumMoney([subtotal, shipping], currency),
    // The buyer sees every refund of their payment, including partial ones made in Stripe. Those
    // aren't tied to items, so a seller sees only their refunded items.
    refunded: role === 'BUYER' ? Math.max(toAmount(order.refundedTotal), itemRefunds) : itemRefunds,
    items, buyerName: String(order.buyerName ?? ''), createdAt: toIso(order.createdAt), paidAt: toIso(order.paidAt),
    shippingAddress: ships ? (order.shippingAddress as ShippingAddress | null) ?? null : null,
    payout: role === 'SELLER' ? ((order.payouts as OrderPayout[] | undefined) ?? []).find((payout) => payout.sellerId === memberId) ?? null : null,
  };
}

/** The member's paid (or since refunded) orders: what they bought, or what they sold. Newest first. */
export async function listOrders(memberId: string, role: 'BUYER' | 'SELLER'): Promise<OrderView[]> {
  const status = { $in: ['PAID', 'REFUNDED'] satisfies OrderStatus[] };
  const filter = role === 'BUYER' ? { buyerId: memberId, status } : { sellerIds: { $hasSome: [memberId] }, status };
  const result = await elevatedQuery(COLLECTIONS.orders, { filter, sort: [{ fieldName: 'paidAt', order: 'DESC' }], paging: { limit: 50 } });
  return (result.items as DataItem[]).map((order) => toView(order, memberId, role));
}

export type { DeliveryChoice };
