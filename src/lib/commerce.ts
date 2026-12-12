/** Cart, checkout and orders: types and money helpers shared by the site widgets, the API routes and the dashboard. */
import type { DeliveryMethod } from './types';

/** How the buyer gets an item: shipped (with the seller's shipping fee) or picked up. */
export type DeliveryChoice = 'SHIPPING' | 'PICKUP';

/**
 * Why a listing can't be bought right now. RESERVED: another buyer is paying for it.
 * SELLER_NOT_READY: the seller hasn't finished Stripe onboarding. OTHER_CURRENCY: priced in a
 * different currency from the rest of the cart (one payment has one currency).
 */
export type PurchaseBlock = 'SOLD' | 'UNAVAILABLE' | 'NOT_FOR_SALE' | 'OWN_LISTING' | 'SELLER_NOT_READY' | 'RESERVED' | 'OTHER_CURRENCY';

/** What the listing page needs to offer "Add to cart". */
export interface PurchaseInfo {
  /** The site owner connected Stripe, so the marketplace takes payments. */
  enabled: boolean;
  purchasable: boolean;
  reason: PurchaseBlock | null;
  inCart: boolean;
  shippingFee: number;
  deliveryMethod: DeliveryMethod;
}

export interface CartItemView {
  listingId: string; title: string; image: string; price: number; currency: string;
  /** Shipping for the chosen delivery: the seller's fee when shipped, else 0. */
  shippingFee: number;
  /** The seller's fee if the buyer chooses shipping. */
  listingShippingFee: number;
  deliveryMethod: DeliveryMethod; delivery: DeliveryChoice;
  sellerId: string; sellerName: string;
  reason: PurchaseBlock | null;
}

export interface CartResponse {
  enabled: boolean;
  /** False when the site owner connected Stripe with test keys. */
  livemode: boolean;
  items: CartItemView[];
  /** The currency of the items that can be paid for together. */
  currency: string;
  subtotal: number; shipping: number; total: number;
  /** Number of items checkout would include. */
  payable: number;
}

/** REFUNDED: the whole payment was refunded (in Stripe, or by the app). Partial refunds stay PAID. */
export type OrderStatus = 'PENDING' | 'PAID' | 'REFUNDED' | 'EXPIRED' | 'FAILED';

export interface OrderItem {
  listingId: string; title: string; image: string; sellerId: string; sellerName: string; sellerAccountId: string;
  price: number; shippingFee: number; delivery: DeliveryChoice;
  /** Marketplace commission on this item. */
  commission: number;
  /** Refunded because the item sold to someone else while this buyer was paying. */
  refunded: boolean;
}

export interface OrderPayout {
  sellerId: string; accountId: string;
  /** What the seller receives: their items and shipping, minus commission. */
  amount: number; commission: number;
  transferId: string; status: 'PAID' | 'FAILED'; error: string;
  /** Taken back from the seller: the owner reversed the transfer in Stripe, usually after a refund. */
  reversed?: number;
}

export interface ShippingAddress { name: string; line1: string; line2: string; city: string; state: string; postalCode: string; country: string; phone: string }

/** An order as a buyer or seller sees it in their account. Sellers see only their own items. */
export interface OrderView {
  _id: string; number: string; status: OrderStatus; role: 'BUYER' | 'SELLER';
  /** What was charged for these items; `refunded` is what went back to the buyer. */
  currency: string; subtotal: number; shipping: number; total: number; refunded: number;
  items: OrderItem[];
  buyerName: string;
  createdAt: string | null; paidAt: string | null;
  /** Only when an item ships. */
  shippingAddress: ShippingAddress | null;
  /** The seller's payout (sellers only). */
  payout: OrderPayout | null;
}

/** The buyer's delivery: the seller's only option, or the buyer's choice when they offer both (pickup by default). */
export function resolveDelivery(method: unknown, choice: unknown): DeliveryChoice {
  if (method === 'SHIPPING') return 'SHIPPING';
  if (method === 'BOTH') return choice === 'SHIPPING' ? 'SHIPPING' : 'PICKUP';
  return 'PICKUP';
}

export const toAmount = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0);

/** Decimal places of a currency (2 for most, 0 for JPY, 3 for KWD…), from the runtime's currency data. */
export function currencyDigits(currency: string): number {
  try { return new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2; }
  catch { return 2; }
}

/** An amount in the currency's smallest unit, as Stripe expects it (three-decimal currencies must end in 0). */
export function toMinorUnits(amount: number, currency: string): number {
  const digits = currencyDigits(currency), minor = Math.round(amount * 10 ** digits);
  return digits === 3 ? Math.round(minor / 10) * 10 : minor;
}

export const fromMinorUnits = (minor: number, currency: string): number => minor / 10 ** currencyDigits(currency);

/** Adds amounts without floating-point drift. */
export const sumMoney = (amounts: number[], currency: string): number =>
  fromMinorUnits(amounts.reduce((total, amount) => total + toMinorUnits(amount, currency), 0), currency);

/** Query parameters on the account page when Stripe Checkout sends the buyer back. */
export const CHECKOUT_PARAM = 'checkout';
export const ORDER_PARAM = 'order';
export type CheckoutReturn = 'success' | 'cancel';
