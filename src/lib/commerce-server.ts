/**
 * Cart and checkout. A buyer pays once with Stripe Checkout on the site owner's platform account;
 * after payment the app transfers each seller their items and shipping minus the marketplace
 * commission ("separate charges and transfers": the order ID is the transfer group).
 *
 * Checkout reserves units while the buyer pays. If a payment clears after its hold was reclaimed,
 * the buyer is refunded for the unavailable line.
 *
 * Refunds the owner makes in their Stripe dashboard reach the order through the webhook; sellers
 * keep their payouts unless the owner also reverses the transfers, which the order then records.
 *
 * Amounts are kept in each listing's own currency, in major units (as prices are entered), and
 * converted to Stripe's minor units with the currency's own decimal places. No currency is assumed.
 */
import Stripe from 'stripe';
import { COLLECTIONS, HttpError, elevatedQuery, getSettings, translatorFor, type CurrentMember } from './server';
import {
  contextDb, contextOps, platformFrom, platformRow, requirePlatform, sellerAccounts, stripeError, summarize, supportedCountries,
  type AppOps, type PaymentsDb, type StripePlatform,
} from './stripe-server';
import { emailSeller } from './seller-email-server';
import { sellerUpdateText } from './seller-notifications';
import {
  MARKETPLACE_SELLER_ID, fromMinorUnits, orderNeedsAttention, resolveDelivery, sumMoney, toAmount, toMinorUnits,
  type CartDiscount, type CartItemView, type CartResponse, type DeliveryChoice, type Fulfillment, type OrderDispute, type OrderIssue, type OrderItem, type OrderPayout, type OrderStatus, type OrderView,
  type PurchaseBlock, type PurchaseInfo, type ShippingAddress,
} from './commerce';
import type { DeliveryMethod } from './types';
import type { SiteKey } from './i18n/types';
import { isStockQuantity, listingOptions, optionStock, optionText, orderQuantity, stockQuantity } from './inventory';
import { availableStock, consumeStock, optionAvailability, releaseStock, reserveStock } from './inventory-server';
import { COUPON_OWNER, distributeCoupon } from './coupons';
import { couponId, couponUnavailable, couponView, findCoupon, finishCoupon, reconcileCoupon, reserveCoupon } from './coupons-server';
import { codeIsUsable, codesFor, countUses, isCodeFormat, normalizeCode } from './discounts-server';
import { awaySellers } from './seller-profile-server';
import { handlePromotionSession, isPromotionSession } from './promotions-server';

/* eslint-disable @typescript-eslint/no-explicit-any -- Wix Data items are schemaless records */
type DataItem = Record<string, any> & { _id: string };

/** Stripe Checkout sessions last at least 30 minutes; items are held a little longer than the session. */
const CHECKOUT_SECONDS = 31 * 60;
const HOLD_GRACE_MS = 120_000;
const MAX_CART_ITEMS = 50;

const BLOCK_ERRORS: Record<PurchaseBlock, SiteKey> = {
  SOLD: 'api.itemSold', OUT_OF_STOCK: 'api.outOfStock', UNAVAILABLE: 'api.listingUnavailable', NOT_FOR_SALE: 'api.notForSale', OWN_LISTING: 'api.cannotBuyOwn',
  SELLER_NOT_READY: 'api.sellerNotReady', RESERVED: 'api.itemReserved', OTHER_CURRENCY: 'api.otherCurrency', SELLER_AWAY: 'api.sellerAway',
  CHOOSE_OPTION: 'api.chooseOption',
};

/** A cart row's identity: the listing plus the option value chosen. */
const rowKey = (listingId: unknown, option: unknown) => `${String(listingId ?? '')}|${String(option ?? '')}`;

const asTime = (value: unknown): number => {
  const date = value instanceof Date ? value : typeof value === 'string' ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date.getTime() : 0;
};
const toIso = (value: unknown): string | null => (asTime(value) ? new Date(asTime(value)).toISOString() : null);
const imageOf = (listing: DataItem): string => String(listing.coverImage || (Array.isArray(listing.images) ? listing.images[0] : '') || listing.image || '');

async function hashId(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * Why `memberId` can't buy `listing` now, or null when they can. A listing with options needs the
 * option value chosen; its stock is that value's.
 */
function purchaseBlock(listing: DataItem | undefined, memberId: string | null, sellerReady: boolean, quantity: number, available: number, extra: { away?: boolean; option?: string } = {}): PurchaseBlock | null {
  if (!listing) return 'UNAVAILABLE';
  if (listing.status === 'SOLD') return 'SOLD';
  if (listing.status !== 'ACTIVE' || listing.salePending) return 'UNAVAILABLE';
  const options = listingOptions(listing);
  if (options && !extra.option) return 'CHOOSE_OPTION';
  if (options && !options.values.some((entry) => entry.label === extra.option)) return 'UNAVAILABLE';
  if (quantity > (options && extra.option ? optionStock(options, extra.option) : stockQuantity(listing))) return 'OUT_OF_STOCK';
  if (!(toAmount(listing.price) > 0) || !listing.currency) return 'NOT_FOR_SALE';
  if (memberId && listing.sellerId === memberId) return 'OWN_LISTING';
  if (extra.away) return 'SELLER_AWAY';
  if (!sellerReady) return 'SELLER_NOT_READY';
  if (quantity > available) return 'RESERVED';
  return null;
}

async function listingsById(ids: string[], db: PaymentsDb = contextDb): Promise<Map<string, DataItem>> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.length) return new Map();
  return new Map((await db.find(COLLECTIONS.listings, { _id: { $in: unique } }, unique.length, true)).map((listing) => [listing._id, listing]));
}

/** A seller can be paid: their Stripe account is active. The Marketplace team needs none: its sales stay with the owner. */
const sellerReady = (accounts: Map<string, DataItem>, sellerId: unknown) =>
  sellerId === MARKETPLACE_SELLER_ID || accounts.get(String(sellerId ?? ''))?.status === 'ACTIVE';

// ---------------------------------------------------------------------------------------------
// Listing page

/** Whether the viewer can add this listing to their cart. */
export async function purchaseInfo(listing: DataItem, viewerId: string | null): Promise<PurchaseInfo> {
  const summary = summarize(await platformRow(contextDb));
  const deliveryMethod = (listing.deliveryMethod ?? 'PICKUP') as DeliveryMethod, now = Date.now();
  const availableQuantity = availableStock(listing, now, undefined, viewerId);
  const options = optionAvailability(listing, now, undefined, viewerId);
  const away = await awaySellers(contextDb, [listing.sellerId]);
  const base = {
    enabled: summary.configured, shippingFee: toAmount(listing.shippingFee), deliveryMethod, inCart: false, availableQuantity, options,
    sellerAway: away.has(listing.sellerId), awayMessage: away.get(listing.sellerId) ?? '',
  };
  if (!summary.configured) return { ...base, purchasable: false, reason: null };
  const [accounts, inCart] = await Promise.all([
    sellerAccounts([listing.sellerId], summary),
    viewerId ? contextDb.find(COLLECTIONS.cartItems, { memberId: viewerId, listingId: listing._id }).then((rows) => rows.length > 0) : false,
  ]);
  // With options, the listing can be bought when any value can: the buyer picks one on the page.
  const option = options ? (options.values.find((entry) => entry.available > 0) ?? options.values[0]).label : undefined;
  const reason = purchaseBlock(listing, viewerId, sellerReady(accounts, listing.sellerId), 1, option ? availableStock(listing, now, undefined, viewerId, option) : availableQuantity, { away: base.sellerAway, option });
  return { ...base, purchasable: !reason, reason, inCart };
}

// ---------------------------------------------------------------------------------------------
// Cart

const cartRows = (memberId: string) => contextDb.find(COLLECTIONS.cartItems, { memberId }, MAX_CART_ITEMS, true);
const openOrders = (buyerId: string) => contextDb.find(COLLECTIONS.orders, { buyerId, status: 'PENDING' }, 20, true);

/** How many units are in the member's cart, and which listings, so listing cards can show them as added. */
export async function cartSummary(memberId: string): Promise<{ count: number; listingIds: string[] }> {
  const rows = await cartRows(memberId);
  const count = [...new Map(rows.map((row) => [rowKey(row.listingId, row.option), orderQuantity(row.quantity)])).values()].reduce((total, quantity) => total + quantity, 0);
  return { count, listingIds: [...new Set(rows.map((row) => String(row.listingId ?? '')).filter(Boolean))] };
}

/** Per-unit price after a percentage discount, in minor units. */
const discountedUnit = (unitMinor: number, percent: number) => unitMinor - Math.round(unitMinor * percent / 100);

export async function getCart(memberId: string, previewCode?: string): Promise<CartResponse> {
  const summary = summarize(await platformRow(contextDb));
  const rows = await cartRows(memberId);
  const listings = await listingsById(rows.map((row) => row.listingId));
  // Rows whose listing was deleted can't come back: drop them.
  const gone = rows.filter((row) => !listings.has(row.listingId));
  if (gone.length) await Promise.all(gone.map((row) => contextDb.remove(COLLECTIONS.cartItems, row._id).catch(() => undefined)));

  const kept = [...new Map(rows.filter((row) => listings.has(row.listingId)).map((row) => [rowKey(row.listingId, row.option), row])).values()]
    .sort((a, b) => asTime(a.addedAt) - asTime(b.addedAt));
  const sellerIds = kept.map((row) => String(listings.get(row.listingId)!.sellerId ?? ''));
  // A code applied to any of a seller's rows covers all of that seller's items.
  const wantedCodes = new Map<string, string>();
  kept.forEach((row, index) => { if (row.discountCode) wantedCodes.set(sellerIds[index], String(row.discountCode)); });
  const couponCode = previewCode ?? kept.find(row => row.couponCode)?.couponCode;
  const [accounts, orders, away, codeRows, coupon] = await Promise.all([
    sellerAccounts(sellerIds, summary),
    kept.some((row) => Array.isArray(listings.get(row.listingId)?.inventoryHolds) && listings.get(row.listingId)?.inventoryHolds.length) ? openOrders(memberId) : [],
    awaySellers(contextDb, sellerIds),
    codesFor(contextDb, [...wantedCodes].map(([sellerId, code]) => ({ sellerId, code }))),
    couponCode ? findCoupon(contextDb, couponCode).then(row => row && reconcileCoupon(contextDb, row, requirePlatform)) : undefined,
  ]);
  const ownTokens = new Set<string>(orders.filter((order) => order.checkoutSessionId && order.inventoryToken).map((order) => order.inventoryToken));
  const now = Date.now();
  const items: CartItemView[] = kept.map((row) => {
    const listing = listings.get(row.listingId)!, sellerId = String(listing.sellerId ?? ''), currencyOf = String(listing.currency ?? '');
    const options = listingOptions(listing), option = options ? String(row.option ?? '') : '';
    const deliveryMethod = (listing.deliveryMethod ?? 'PICKUP') as DeliveryMethod, delivery = resolveDelivery(deliveryMethod, row.delivery);
    const quantity = orderQuantity(row.quantity), availableQuantity = availableStock(listing, now, ownTokens, memberId, option || null);
    const price = toAmount(listing.price);
    const code = codeRows.get(sellerId), percent = codeIsUsable(code, now) ? Number(code!.percentOff) : 0;
    const discount = percent ? fromMinorUnits((toMinorUnits(price, currencyOf) - discountedUnit(toMinorUnits(price, currencyOf), percent)) * quantity, currencyOf) : 0;
    return {
      key: rowKey(listing._id, option), listingId: listing._id, title: String(listing.title ?? ''), image: imageOf(listing), price, currency: currencyOf,
      option, optionName: options?.name ?? '',
      discount, discountCode: percent ? String(code!.code) : '',
      listingShippingFee: toAmount(listing.shippingFee), shippingFee: delivery === 'SHIPPING' ? toAmount(listing.shippingFee) : 0,
      quantity, availableQuantity, deliveryMethod, delivery, sellerId, sellerName: String(listing.sellerName ?? ''),
      reason: summary.configured ? purchaseBlock(listing, memberId, sellerReady(accounts, sellerId), quantity, availableQuantity, { away: away.has(sellerId), option: option || undefined }) : 'NOT_FOR_SALE',
    };
  });
  // One payment has one currency: the first payable item's. Others wait in the cart.
  const currency = items.find((item) => !item.reason)?.currency ?? '';
  for (const item of items) if (!item.reason && item.currency !== currency) item.reason = 'OTHER_CURRENCY';
  const payable = items.filter((item) => !item.reason);
  const subtotal = fromMinorUnits(payable.reduce((total, item) => total + toMinorUnits(item.price, currency) * item.quantity, 0), currency);
  const couponError = !couponCode ? null : wantedCodes.size ? 'api.couponStack'
    : !coupon ? 'api.discountInvalid'
    : await couponUnavailable(contextDb, coupon, memberId, true) ?? distributeCoupon(couponView(coupon), payable, listings);
  if (previewCode && couponError) throw new HttpError(400, couponError);
  const discount = sumMoney(payable.map((item) => item.discount), currency);
  const shipping = sumMoney(payable.map((item) => item.shippingFee), currency);
  const discounts: CartDiscount[] = [...wantedCodes].map(([sellerId, code]) => {
    const row = codeRows.get(sellerId);
    return {
      sellerId, sellerName: items.find((item) => item.sellerId === sellerId)?.sellerName ?? '', code, percentOff: Number(row?.percentOff) || 0,
      valid: payable.some((item) => item.sellerId === sellerId && item.discount > 0),
    };
  });
  if (couponCode) discounts.push({
    sellerId: COUPON_OWNER, sellerName: '', code: couponCode, valid: !couponError,
    couponVersion: coupon?.couponVersion, percentOff: coupon?.couponRules.kind === 'PERCENT' ? coupon.couponRules.value : 0,
    ...(couponError ? { error: couponError } : {}),
  });
  return {
    enabled: summary.configured, livemode: summary.livemode, items, currency, subtotal, shipping, discount, discounts,
    total: fromMinorUnits(toMinorUnits(subtotal, currency) - toMinorUnits(discount, currency) + toMinorUnits(shipping, currency), currency), payable: payable.length,
  };
}

export async function addToCart(memberId: string, listingId: string, delivery: unknown, requestedQuantity?: unknown, requestedOption?: unknown): Promise<CartResponse> {
  if (requestedQuantity !== undefined && (!isStockQuantity(requestedQuantity) || requestedQuantity === 0)) throw new HttpError(400, 'api.invalidCartQuantity');
  const summary = summarize(await platformRow(contextDb));
  if (!summary.configured) throw new HttpError(409, 'api.checkoutUnavailable');
  const [listings, rows] = await Promise.all([listingsById([listingId]), cartRows(memberId)]);
  const listing = listings.get(listingId);
  if (!listing) throw new HttpError(409, 'api.listingUnavailable');
  const options = listingOptions(listing), option = options ? String(requestedOption ?? '').trim() : '';
  if (options && !options.values.some((entry) => entry.label === option)) throw new HttpError(400, 'api.chooseOption');
  const existing = rows.find((row) => row.listingId === listingId && String(row.option ?? '') === option);
  const quantity = requestedQuantity === undefined ? orderQuantity(existing?.quantity) : orderQuantity(requestedQuantity);
  const [accounts, away] = await Promise.all([sellerAccounts([String(listing?.sellerId ?? '')], summary), awaySellers(contextDb, [String(listing.sellerId ?? '')])]);
  const block = purchaseBlock(listing, memberId, sellerReady(accounts, listing.sellerId), quantity, availableStock(listing, Date.now(), undefined, undefined, option || null), { away: away.has(listing.sellerId), option: option || undefined });
  // Reserved units can wait in the cart until a hold lapses.
  if (block && block !== 'RESERVED') throw new HttpError(409, BLOCK_ERRORS[block]);
  const choice = resolveDelivery(listing.deliveryMethod, delivery ?? existing?.delivery);
  const fields = { ...(delivery !== undefined ? { delivery: choice } : {}), ...(requestedQuantity !== undefined ? { quantity } : {}) };
  if (existing) {
    if (Object.keys(fields).length) await contextDb.set(COLLECTIONS.cartItems, existing._id, fields);
  }
  else {
    if (rows.length >= MAX_CART_ITEMS) throw new HttpError(409, 'api.cartFull', { max: MAX_CART_ITEMS });
    // Rows without an option keep the ID they always had.
    const id = await hashId(JSON.stringify(option ? [memberId, listingId, option] : [memberId, listingId]));
    // A code already applied to this seller's other items covers this one too (see getCart).
    try { await contextDb.insert(COLLECTIONS.cartItems, { _id: id, memberId, listingId, option, quantity, delivery: choice, discountCode: '', couponCode: rows.find(row => row.couponCode)?.couponCode ?? '', addedAt: new Date() }); }
    catch (error) {
      if (!(await contextDb.find(COLLECTIONS.cartItems, { _id: id }, 1, true)).length) throw error;
      if (Object.keys(fields).length) await contextDb.set(COLLECTIONS.cartItems, id, fields);
    }
  }
  return getCart(memberId);
}

/** Removes a listing from the cart: one option value, or every row of the listing when `option` is undefined. */
export async function removeFromCart(memberId: string, listingId: string, option?: string): Promise<CartResponse> {
  for (const row of await contextDb.find(COLLECTIONS.cartItems, { memberId, listingId }, MAX_CART_ITEMS, true)) {
    if (option === undefined || String(row.option ?? '') === option) await contextDb.remove(COLLECTIONS.cartItems, row._id);
  }
  return getCart(memberId);
}

/** One marketplace coupon or seller codes. Validate before replacing any saved coupon. */
export async function applyDiscountCode(memberId: string, value: unknown): Promise<CartResponse> {
  const code = normalizeCode(value);
  if (!isCodeFormat(code)) throw new HttpError(400, 'api.discountInvalid');
  const rows = await cartRows(memberId);
  if (await findCoupon(contextDb, code)) {
    const cart = await getCart(memberId, code);
    await Promise.all(rows.map(row => contextDb.set(COLLECTIONS.cartItems, row._id, { couponCode: code })));
    return cart;
  }
  if (rows.some(row => row.couponCode)) throw new HttpError(400, 'api.couponStack');
  const listings = await listingsById(rows.map((row) => row.listingId));
  const sellerIds = [...new Set(rows.map((row) => String(listings.get(row.listingId)?.sellerId ?? '')).filter(Boolean))];
  const found = code && sellerIds.length ? await contextDb.find(COLLECTIONS.discountCodes, { code, sellerId: { $in: sellerIds } }, 20, true) : [];
  const usable = found.filter((row) => codeIsUsable(row));
  if (!usable.length) throw new HttpError(400, 'api.discountInvalid');
  const sellers = new Set(usable.map((row) => String(row.sellerId)));
  for (const row of rows) {
    if (sellers.has(String(listings.get(row.listingId)?.sellerId ?? ''))) await contextDb.set(COLLECTIONS.cartItems, row._id, { discountCode: code });
  }
  return getCart(memberId);
}

/** Removes the code applied to a seller's items. */
export async function removeDiscountCode(memberId: string, sellerId: string): Promise<CartResponse> {
  const rows = await cartRows(memberId);
  if (sellerId === COUPON_OWNER) {
    await Promise.all(rows.filter(row => row.couponCode).map(row => contextDb.set(COLLECTIONS.cartItems, row._id, { couponCode: '' })));
    return getCart(memberId);
  }
  const listings = await listingsById(rows.map((row) => row.listingId));
  for (const row of rows) {
    if (row.discountCode && String(listings.get(row.listingId)?.sellerId ?? '') === sellerId) await contextDb.set(COLLECTIONS.cartItems, row._id, { discountCode: '' });
  }
  return getCart(memberId);
}

// ---------------------------------------------------------------------------------------------
// Checkout

/** Short, readable order number for receipts and support (not a secret). */
function orderNumber(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join('');
}

// Older pending orders have no inventory token. Derive an opaque one for their fulfillment marker.
const inventoryToken = async (order: DataItem): Promise<string> => order.inventoryToken || hashId(order._id);

async function releaseHolds(order: DataItem, db: PaymentsDb, settled = false): Promise<void> {
  const items: OrderItem[] = order.items ?? [], token = await inventoryToken(order);
  await Promise.all(items.map((item) => releaseStock(db, item.listingId, order._id, token, settled)));
}

async function holdItems(order: DataItem, items: OrderItem[], until: number): Promise<void> {
  const token = await inventoryToken(order);
  const results = await Promise.allSettled(items.map((item) => reserveStock(contextDb, item.listingId, { token, quantity: orderQuantity(item.quantity), until, ...(item.optionValue ? { option: item.optionValue } : {}) })));
  for (const result of results) {
    if (result.status === 'rejected') throw result.reason;
    if (!result.value) throw new HttpError(409, 'api.inventoryChanged');
  }
}

async function expireCheckout(order: DataItem, platform: StripePlatform): Promise<void> {
  if (!order.checkoutSessionId) return;
  try {
    await platform.stripe.checkout.sessions.expire(order.checkoutSessionId);
  } catch {
    const session = await platform.stripe.checkout.sessions.retrieve(order.checkoutSessionId).catch(() => null);
    if (session?.status !== 'expired') return;
  }
  await closeOrder(order, 'EXPIRED', contextDb);
}

export async function cancelCheckout(buyerId: string, orderId: string): Promise<void> {
  const order = (await contextDb.find(COLLECTIONS.orders, { _id: orderId, buyerId, status: 'PENDING' }, 1, true))[0];
  if (order) await expireCheckout(order, await requirePlatform());
}

export interface CheckoutUrls { successUrl: string; cancelUrl: string }

/**
 * Starts Stripe Checkout for every payable item in the member's cart and returns the Stripe page
 * to open. Items that can't be bought now stay in the cart.
 */
export async function startCheckout(member: CurrentMember, urls: (orderId: string) => CheckoutUrls, expectedCouponVersion?: string): Promise<string> {
  const [platform, settings] = await Promise.all([requirePlatform(), getSettings()]);
  // Earlier open sessions may hold this buyer's units. A concurrent request can still be creating one.
  for (const order of await openOrders(member.id)) await expireCheckout(order, platform);
  const cart = await getCart(member.id);
  const coupon = cart.discounts.find(entry => entry.sellerId === COUPON_OWNER);
  if (expectedCouponVersion && expectedCouponVersion !== coupon?.couponVersion) throw new HttpError(409, 'api.couponChanged');
  if (coupon && (!coupon.valid || !coupon.couponVersion)) throw new HttpError(409, coupon.error ?? 'api.discountInvalid');
  const payable = cart.items.filter((item) => !item.reason);
  if (!payable.length) throw new HttpError(409, cart.items.length ? 'api.cartNothingPayable' : 'api.cartEmpty');
  const { currency } = cart, percent = settings.commissionPercent;
  const accounts = await sellerAccounts(payable.map((item) => item.sellerId), platform.summary);
  const items: OrderItem[] = payable.map((item) => {
    // The line after its discount: what the buyer pays and commission is taken on.
    const lineMinor = toMinorUnits(item.price, currency) * item.quantity - toMinorUnits(item.discount, currency);
    return {
      listingId: item.listingId, title: item.title, image: item.image, sellerId: item.sellerId, sellerName: item.sellerName,
      sellerAccountId: String(accounts.get(item.sellerId)?.accountId ?? ''), quantity: item.quantity,
      price: fromMinorUnits(lineMinor, currency), shippingFee: item.shippingFee, delivery: item.delivery,
      // Commission is the marketplace's cut of a seller's sale; the Marketplace team's own sales have none.
      commission: item.sellerId === MARKETPLACE_SELLER_ID ? 0 : fromMinorUnits(Math.round(lineMinor * percent / 100), currency), refunded: false,
      ...(item.option ? { option: optionText(item.optionName, item.option), optionValue: item.option } : {}),
      ...(item.discount > 0 ? { discount: item.discount, discountCode: item.discountCode } : {}),
    };
  });
  const discountCodes = coupon ? [] : [...new Map(items.filter((item) => item.discountCode).map((item) => [item.sellerId, { sellerId: item.sellerId, code: item.discountCode! }])).values()];
  const email = await contextOps.getMember(member.id, { fieldsets: ['FULL'] }).then((full) => full.loginEmail ?? '').catch(() => '');

  const now = new Date(), expiresAt = Math.floor(now.getTime() / 1000) + CHECKOUT_SECONDS;
  const order = await contextDb.insert(COLLECTIONS.orders, {
    number: orderNumber(), status: 'PENDING' satisfies OrderStatus, buyerId: member.id, buyerName: member.name, buyerEmail: email,
    inventoryToken: crypto.randomUUID(),
    sellerIds: [...new Set(items.map((item) => item.sellerId))], items, payouts: [], currency,
    subtotal: cart.subtotal, discount: cart.discount, shipping: cart.shipping, total: cart.total, commissionTotal: sumMoney(items.map((item) => item.commission), currency),
    commissionPercent: percent, refundedTotal: 0, platformAccountId: platform.summary.platformAccountId, livemode: platform.summary.livemode,
    ...(coupon ? { couponId: couponId(coupon.code) } : {}),
    discountCodes, fulfillments: [], issues: [], needsAttention: false,
    createdAt: now, expiresAt: new Date(expiresAt * 1000),
  });
  let creationRequested = false, sessionId = '';
  try {
    const translator = await translatorFor(settings.language), stripeCurrency = currency.toLowerCase();
    const shipped = items.some((item) => item.delivery === 'SHIPPING');
    const countries = shipped ? await supportedCountries(platform) : [];
    if (shipped && !countries.length) throw new Error('Stripe did not return the countries to ship to');
    const { successUrl, cancelUrl } = urls(order._id);
    if (coupon?.couponVersion) await reserveCoupon(contextDb, order, coupon.couponVersion);
    await holdItems(order, items, expiresAt * 1000 + HOLD_GRACE_MS);
    // A fixed discount may leave an indivisible line total. Charge that line once
    // and show its quantity in the label so Stripe always receives whole minor units.
    function productLine(item: OrderItem) {
      const units = orderQuantity(item.quantity), amount = toMinorUnits(item.price, currency);
      const quantity = coupon ? 1 : units;
      const name = [item.title.slice(0, 200) || translator.t('listing.untitled'), item.option ? `(${item.option.slice(0, 45)})` : '',
        coupon && units > 1 ? `× ${units}` : '', item.discountCode ? `· ${item.discountCode}` : ''].filter(Boolean).join(' ');
      return { quantity, price_data: { currency: stripeCurrency, unit_amount: amount / quantity, product_data: {
        name, ...(/^https:\/\//.test(item.image) ? { images: [item.image] } : {}), metadata: { listingId: item.listingId },
      } } };
    }
    creationRequested = true;
    const session = await platform.stripe.checkout.sessions.create({
      mode: 'payment',
      line_items: items.flatMap((item) => [
        productLine(item),
        ...(item.shippingFee > 0 ? [{ quantity: 1, price_data: { currency: stripeCurrency, unit_amount: toMinorUnits(item.shippingFee, currency), product_data: { name: translator.t('checkout.shippingLine', { title: item.title.slice(0, 200) }) } } }] : []),
      ]),
      client_reference_id: order._id,
      ...(email ? { customer_email: email } : {}),
      metadata: { orderId: order._id, wixMemberId: member.id },
      payment_intent_data: { transfer_group: order._id, description: translator.t('checkout.paymentDescription', { number: order.number }), metadata: { orderId: order._id } },
      ...(shipped ? { shipping_address_collection: { allowed_countries: countries as Stripe.Checkout.SessionCreateParams.ShippingAddressCollection.AllowedCountry[] }, phone_number_collection: { enabled: true } } : {}),
      success_url: successUrl, cancel_url: cancelUrl,
      expires_at: expiresAt,
    }, { idempotencyKey: `wix-mkt-checkout-${order._id}` });
    sessionId = session.id;
    if (!session.url) throw new Error('Stripe returned no checkout page');
    await contextDb.set(COLLECTIONS.orders, order._id, { checkoutSessionId: session.id });
    return session.url;
  } catch (error) {
    const expired = sessionId ? await platform.stripe.checkout.sessions.expire(sessionId).then(() => true, () => false) : false;
    // If Stripe received a request whose result is unknown, let the session or local hold expire.
    if (!creationRequested || expired || error instanceof Stripe.errors.StripeInvalidRequestError
      || error instanceof Stripe.errors.StripeAuthenticationError || error instanceof Stripe.errors.StripePermissionError) {
      await closeOrder(order, 'FAILED', contextDb).catch((cleanupError) => console.error('[checkout] Unable to close failed checkout', order._id, cleanupError));
    }
    throw stripeError(error, 'api.checkoutFailed');
  }
}

// ---------------------------------------------------------------------------------------------
// After payment (Stripe webhook, or the buyer's return as a fallback)

async function closeOrder(order: DataItem, status: 'EXPIRED' | 'FAILED', db: PaymentsDb): Promise<void> {
  if (order.status !== 'PENDING' && order.status !== status) return;
  await releaseHolds(order, db);
  await finishCoupon(db, order, false);
  if (order.status === 'PENDING') {
    await db.set(COLLECTIONS.orders, order._id, { status }, { status: 'PENDING' }).catch(async (error) => {
      const current = (await db.find(COLLECTIONS.orders, { _id: order._id }, 1, true))[0];
      if (current?.status === 'PENDING') throw error;
    });
  }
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

/**
 * Sends each seller their share. Idempotent per order and seller, so a retried webhook can't pay
 * twice. The Marketplace team's items have no payout: that money stays in the owner's account.
 */
async function paySellers(platform: StripePlatform, orderId: string, currency: string, items: OrderItem[], chargeId: string): Promise<OrderPayout[]> {
  const bySeller = new Map<string, OrderItem[]>();
  for (const item of items) if (!item.refunded && item.sellerId !== MARKETPLACE_SELLER_ID) bySeller.set(item.sellerId, [...(bySeller.get(item.sellerId) ?? []), item]);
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

/**
 * Tells sellers in the Updates tab and by email. Best effort: a failure never undoes the sale.
 * The Marketplace team isn't a member: its sales show as needing attention in the dashboard.
 */
async function notifySellers(ops: AppOps, items: OrderItem[]): Promise<void> {
  const settings = (await ops.db.find(COLLECTIONS.settings))[0];
  const translator = await translatorFor(settings?.language);
  for (const item of items.filter((entry) => !entry.refunded && entry.sellerId !== MARKETPLACE_SELLER_ID)) {
    const details = { kind: 'ITEM_SOLD' as const, listingTitle: item.title };
    const { title, message } = sellerUpdateText(details, translator.t);
    await ops.db.insert(COLLECTIONS.notifications, { memberId: item.sellerId, listingId: item.listingId, kind: details.kind, listingTitle: item.title, reason: '', title, message, read: false, createdAt: new Date() })
      .catch((error) => console.error('[checkout] Unable to add the sale notification', error));
    await emailSeller(ops, translator, item.sellerId, details).catch((error) => console.error('[checkout] Unable to email the seller', error));
  }
}

/**
 * Settles a paid Checkout session by consuming reserved stock, refunding unavailable lines,
 * paying sellers and removing the purchased items from the buyer's cart.
 */
async function fulfillCheckout(platform: StripePlatform, sessionId: string, ops: AppOps): Promise<void> {
  const { db } = ops;
  const session = await platform.stripe.checkout.sessions.retrieve(sessionId, { expand: ['payment_intent.latest_charge'] });
  if (session.payment_status === 'unpaid') return; // A delayed payment method: async_payment_succeeded follows.
  const orderId = session.client_reference_id || session.metadata?.orderId || '';
  const readOrder = async () => (await db.find(COLLECTIONS.orders, { _id: orderId }, 1, true))[0];
  const order = await readOrder();
  if (!order) return;
  const isSettled = (row: DataItem | undefined) => row?.status === 'PAID' || row?.status === 'REFUNDED';
  if (isSettled(order)) { await finishCoupon(db, order, true); await releaseHolds(order, db, true); return; }

  const currency = String(order.currency), now = new Date();
  const intent = session.payment_intent && typeof session.payment_intent === 'object' ? session.payment_intent : null;
  const charge = intent?.latest_charge, chargeId = typeof charge === 'string' ? charge : charge?.id ?? '';
  const items = (order.items as OrderItem[] ?? []).map((item) => ({ ...item }));
  const token = await inventoryToken(order);

  let refundMinor = 0;
  for (const item of items) {
    if (!await consumeStock(db, item.listingId, order._id, token, orderQuantity(item.quantity), !order.inventoryToken, item.optionValue)) {
      item.refunded = true;
      refundMinor += toMinorUnits(item.price, currency) + toMinorUnits(item.shippingFee, currency);
    }
  }
  // Another handler may have finalized and removed its stock markers while this one was running.
  if (isSettled(await readOrder())) return;
  let refundedAll = false;
  if (refundMinor > 0) {
    if (!intent) throw new Error(`Missing payment intent for order ${order._id}`);
    await platform.stripe.refunds.create({ payment_intent: intent.id, amount: refundMinor, metadata: { orderId: order._id, reason: 'item_no_longer_available' } }, { idempotencyKey: `wix-mkt-refund-${order._id}` });
    refundedAll = refundMinor >= (session.amount_total ?? Infinity);
  }

  const payouts = await paySellers(platform, order._id, currency, items, chargeId);
  const settlementToken = crypto.randomUUID();
  const saved = await db.set(COLLECTIONS.orders, order._id, {
    status: (refundedAll ? 'REFUNDED' : 'PAID') satisfies OrderStatus, paidAt: now, paymentIntentId: intent?.id ?? '', chargeId, items, payouts,
    shippingAddress: shippingAddressOf(session), refundedTotal: fromMinorUnits(refundMinor, currency), settlementToken,
    commissionTotal: sumMoney(items.filter((item) => !item.refunded).map((item) => item.commission), currency),
    needsAttention: orderNeedsAttention({ ...order, items }),
  }, { status: { $nin: ['PAID', 'REFUNDED'] } }).catch(async (error) => {
    const row = await readOrder();
    if (isSettled(row)) return row;
    throw error;
  });
  await finishCoupon(db, order, true);
  if (saved?.settlementToken !== settlementToken) return;

  const sold = new Set(items.map((item) => rowKey(item.listingId, item.optionValue ?? '')));
  for (const row of await db.find(COLLECTIONS.cartItems, { memberId: order.buyerId }, MAX_CART_ITEMS, true)) {
    if (sold.has(rowKey(row.listingId, row.option ?? ''))) await db.remove(COLLECTIONS.cartItems, row._id).catch(() => undefined);
    else if (row.couponCode && couponId(row.couponCode) === order.couponId) {
      await db.set(COLLECTIONS.cartItems, row._id, { couponCode: '' }, { couponCode: row.couponCode }).catch(() => undefined);
    }
  }
  const bought = items.filter((item) => !item.refunded);
  await countUses(((order.discountCodes as { sellerId: string; code: string }[] | undefined) ?? []).filter((entry) => bought.some((item) => item.sellerId === entry.sellerId)), db);
  await notifySellers(ops, items);
  await releaseHolds(order, db, true);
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

/**
 * Records a chargeback on its order: Stripe emails the site owner about it; the dashboard shows
 * it, and flags the order while it needs a response.
 */
async function recordDispute(platform: StripePlatform, dispute: Stripe.Dispute, db: PaymentsDb): Promise<void> {
  const chargeId = typeof dispute.charge === 'string' ? dispute.charge : dispute.charge.id;
  const charge = await platform.stripe.charges.retrieve(chargeId).catch(() => null);
  const order = await findOrder(db, charge?.transfer_group, { chargeId });
  if (!order) return;
  const current = await platform.stripe.disputes.retrieve(dispute.id).catch(() => dispute);
  const dueBy = current.evidence_details?.due_by;
  const record: OrderDispute = {
    id: current.id, status: current.status, reason: current.reason, amount: fromMinorUnits(current.amount, String(order.currency)),
    evidenceDueBy: dueBy ? new Date(dueBy * 1000).toISOString() : null, updatedAt: new Date().toISOString(),
  };
  await db.set(COLLECTIONS.orders, order._id, { dispute: record, disputeStatus: record.status, needsAttention: orderNeedsAttention({ ...order, disputeStatus: record.status }) });
}

/** Handles a payment event from the webhook (checkout, refunds, reversed transfers, disputes, promotions). False for events it doesn't handle. */
export async function handlePaymentEvent(platform: StripePlatform, event: Stripe.Event, ops: AppOps): Promise<boolean> {
  if (event.type.startsWith('checkout.session.') && isPromotionSession(event.data.object as Stripe.Checkout.Session)) {
    await handlePromotionSession(platform, event.type, event.data.object as Stripe.Checkout.Session, ops.db);
    return true;
  }
  switch (event.type) {
    case 'charge.dispute.created':
    case 'charge.dispute.updated':
    case 'charge.dispute.closed':
      if (event.livemode === platform.summary.livemode) await recordDispute(platform, event.data.object, ops.db);
      return true;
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
      const session = event.data.object;
      const orderId = session.client_reference_id || session.metadata?.orderId;
      const order = orderId ? (await ops.db.find(COLLECTIONS.orders, { _id: orderId }, 1, true))[0] : null;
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

export function toView(order: DataItem, memberId: string, role: 'BUYER' | 'SELLER'): OrderView {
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
    fulfillments: ((order.fulfillments as Fulfillment[] | undefined) ?? []).filter((entry) => role === 'BUYER' || entry.sellerId === memberId),
    issues: ((order.issues as OrderIssue[] | undefined) ?? []).filter((entry) => role === 'BUYER' || entry.sellerId === memberId),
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
