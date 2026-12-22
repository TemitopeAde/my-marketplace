/** Cart, checkout and orders: types and money helpers shared by the site widgets, the API routes and the dashboard. */
import type { DeliveryMethod } from './types';

/** How the buyer gets an item: shipped (with the seller's shipping fee) or picked up. */
export type DeliveryChoice = 'SHIPPING' | 'PICKUP';

/**
 * The seller of listings the site owner creates in the dashboard ("Marketplace team"). It is not a
 * member and has no payout account: its sales stay in the owner's Stripe account, with no
 * commission, and the owner ships them from the dashboard.
 */
export const MARKETPLACE_SELLER_ID = 'site-admin';

/**
 * Why a listing can't be bought right now. RESERVED: another buyer is paying for it.
 * SELLER_NOT_READY: the seller hasn't finished Stripe onboarding. OTHER_CURRENCY: priced in a
 * different currency from the rest of the cart (one payment has one currency).
 */
export type PurchaseBlock = 'SOLD' | 'OUT_OF_STOCK' | 'UNAVAILABLE' | 'NOT_FOR_SALE' | 'OWN_LISTING' | 'SELLER_NOT_READY' | 'RESERVED' | 'OTHER_CURRENCY' | 'SELLER_AWAY' | 'CHOOSE_OPTION';

/** One value of a listing's option, with what can be bought now. */
export interface OptionAvailability { label: string; available: number }

/** What the listing page needs to offer "Add to cart". */
export interface PurchaseInfo {
  /** The site owner connected Stripe, so the marketplace takes payments. */
  enabled: boolean;
  purchasable: boolean;
  reason: PurchaseBlock | null;
  inCart: boolean;
  availableQuantity: number;
  shippingFee: number;
  deliveryMethod: DeliveryMethod;
  /** The listing's option name (e.g. Size) and each value's stock now; null without options. */
  options: { name: string; values: OptionAvailability[] } | null;
  /** The seller turned on away mode, with their note to buyers. */
  sellerAway: boolean; awayMessage: string;
}

export interface CartItemView {
  /** Identifies the row: the listing plus the chosen option. */
  key: string;
  listingId: string; title: string; image: string; price: number; currency: string;
  /** The option value the buyer chose (e.g. "M") and the option's name (e.g. "Size"); empty when the listing has none. */
  option: string; optionName: string;
  /** Taken off the whole line by the seller's discount code. `price` is per unit before it: the line costs price × quantity − discount. */
  discount: number; discountCode: string;
  quantity: number;
  availableQuantity: number;
  /** Shipping for the chosen delivery: the seller's fee when shipped, else 0. */
  shippingFee: number;
  /** The seller's fee if the buyer chooses shipping. */
  listingShippingFee: number;
  deliveryMethod: DeliveryMethod; delivery: DeliveryChoice;
  sellerId: string; sellerName: string;
  reason: PurchaseBlock | null;
}

/** An owner coupon or seller discount in the cart. */
export interface CartDiscount { couponVersion?: string; error?: import('./i18n/types').SiteKey; sellerId: string; sellerName: string; code: string; percentOff: number; valid: boolean }

export interface CartResponse {
  enabled: boolean;
  /** False when the site owner connected Stripe with test keys. */
  livemode: boolean;
  items: CartItemView[];
  /** The currency of the items that can be paid for together. */
  currency: string;
  subtotal: number; shipping: number; total: number;
  /** Taken off the subtotal by discount codes (the subtotal is before discounts). */
  discount: number;
  discounts: CartDiscount[];
  /** Number of items checkout would include. */
  payable: number;
}

/** REFUNDED: the whole payment was refunded (in Stripe, or by the app). Partial refunds stay PAID. */
export type OrderStatus = 'PENDING' | 'PAID' | 'REFUNDED' | 'EXPIRED' | 'FAILED';

export interface OrderItem {
  listingId: string; title: string; image: string; sellerId: string; sellerName: string; sellerAccountId: string;
  /** Orders placed before stock tracking contain one unit. Price is the total for this line. */
  quantity?: number;
  price: number; shippingFee: number; delivery: DeliveryChoice;
  /** Marketplace commission on this item. */
  commission: number;
  /** Refunded because the item sold to someone else while this buyer was paying, or after a buyer's request. */
  refunded: boolean;
  /** The option the buyer chose ("Size: M"), and its raw value for stock. */
  option?: string; optionValue?: string;
  /** Taken off the line by a discount code; `price` is after the discount. */
  discount?: number; discountCode?: string;
}

/** A seller's shipment in an order. No entry means the seller hasn't sent it yet. */
export type FulfillmentStatus = 'SHIPPED' | 'DELIVERED';
export interface Fulfillment {
  sellerId: string; status: FulfillmentStatus;
  carrier: string; trackingNumber: string; trackingUrl: string;
  shippedAt: string | null; deliveredAt: string | null;
  /** Who said it arrived: the buyer, or the seller (a handover, or tracking showing it delivered). */
  confirmedBy: 'BUYER' | 'SELLER' | '';
}

/**
 * A buyer's request about a seller's items (a return or refund). The seller refunds or declines;
 * a declined (or unanswered) request can go to the marketplace, which refunds or closes it.
 */
export type IssueReason = 'NOT_RECEIVED' | 'NOT_AS_DESCRIBED' | 'DAMAGED' | 'OTHER';
export type IssueStatus = 'OPEN' | 'DECLINED' | 'ESCALATED' | 'REFUNDED' | 'CLOSED';
export const ISSUE_REASONS: IssueReason[] = ['NOT_RECEIVED', 'NOT_AS_DESCRIBED', 'DAMAGED', 'OTHER'];
export const OPEN_ISSUE_STATUSES: IssueStatus[] = ['OPEN', 'DECLINED', 'ESCALATED'];
/** How long after payment a buyer may report a problem, and when an unanswered request can be escalated. */
export const ISSUE_WINDOW_DAYS = 90;
export const ISSUE_ESCALATE_AFTER_DAYS = 3;
export interface OrderIssue {
  id: string; sellerId: string; reason: IssueReason; details: string; status: IssueStatus;
  sellerNote: string; adminNote: string;
  /** What went back to the buyer when refunded. */
  refundAmount: number;
  createdAt: string; updatedAt: string;
  /** Why taking back the seller's payout failed, when the marketplace refunded anyway. */
  error: string;
}

/** A chargeback the buyer's bank opened (Stripe dispute). */
export interface OrderDispute { id: string; status: string; reason: string; amount: number; evidenceDueBy: string | null; updatedAt: string }
export const DISPUTE_NEEDS_RESPONSE = ['needs_response', 'warning_needs_response'];

/**
 * Whether the site owner has something to do on a paid order: a request escalated to the
 * marketplace, a chargeback awaiting a response, or, as the Marketplace team's seller, items still
 * to send or a request about them.
 */
export function orderNeedsAttention(order: { items?: OrderItem[]; fulfillments?: Fulfillment[]; issues?: OrderIssue[]; disputeStatus?: unknown }): boolean {
  const issues = order.issues ?? [];
  if (issues.some((issue) => issue.status === 'ESCALATED' || (issue.sellerId === MARKETPLACE_SELLER_ID && issue.status === 'OPEN'))) return true;
  if (DISPUTE_NEEDS_RESPONSE.includes(String(order.disputeStatus ?? ''))) return true;
  const teamToSend = (order.items ?? []).some((item) => item.sellerId === MARKETPLACE_SELLER_ID && !item.refunded);
  return teamToSend && !(order.fulfillments ?? []).some((entry) => entry.sellerId === MARKETPLACE_SELLER_ID);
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
  /** Shipments and buyer requests; a seller sees only their own. */
  fulfillments: Fulfillment[];
  issues: OrderIssue[];
}

/** Items of one seller in an order, which ship and are refunded together. */
export const sellerItems = (items: OrderItem[], sellerId: string) => items.filter((item) => item.sellerId === sellerId);

/** Prices of a seller's items still not refunded, with their shipping, in major units. */
export function refundableTotal(items: OrderItem[], sellerId: string, currency: string): number {
  return sumMoney(sellerItems(items, sellerId).filter((item) => !item.refunded).flatMap((item) => [item.price, item.shippingFee]), currency);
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
