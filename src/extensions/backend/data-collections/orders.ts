import type { DataCollection } from '@wix/astro/builders'

export const collectionIdSuffix = 'orders';

/**
 * Checkout orders. Created when a buyer starts Stripe Checkout (PENDING); the Stripe webhook marks
 * it PAID, records each seller's transfer, or EXPIRED when the buyer doesn't pay. Amounts are in
 * the order currency's major unit (e.g. 12.5), as listing prices are.
 */
export default {
  idSuffix: collectionIdSuffix,
  displayName: 'Marketplace Orders',
  fields: [
    { type: 'TEXT', displayName: 'Order number', key: 'number' },
    { type: 'TEXT', displayName: 'Status', key: 'status' },
    { type: 'TEXT', displayName: 'Buyer', key: 'buyerId' },
    { type: 'TEXT', displayName: 'Buyer name', key: 'buyerName' },
    { type: 'TEXT', displayName: 'Buyer email', key: 'buyerEmail' },
    { type: 'ARRAY_STRING', displayName: 'Sellers', key: 'sellerIds' },
    { type: 'ARRAY', displayName: 'Items', key: 'items' },
    { type: 'TEXT', displayName: 'Inventory token', key: 'inventoryToken' },
    { type: 'TEXT', displayName: 'Settlement token', key: 'settlementToken' },
    { type: 'ARRAY', displayName: 'Seller payouts', key: 'payouts' },
    { type: 'TEXT', displayName: 'Currency', key: 'currency' },
    { type: 'NUMBER', displayName: 'Items subtotal', key: 'subtotal' },
    { type: 'NUMBER', displayName: 'Shipping', key: 'shipping' },
    { type: 'NUMBER', displayName: 'Total', key: 'total' },
    { type: 'NUMBER', displayName: 'Commission', key: 'commissionTotal' },
    { type: 'NUMBER', displayName: 'Commission percent', key: 'commissionPercent' },
    { type: 'NUMBER', displayName: 'Refunded', key: 'refundedTotal' },
    { type: 'OBJECT', displayName: 'Shipping address', key: 'shippingAddress' },
    { type: 'TEXT', displayName: 'Stripe Checkout session', key: 'checkoutSessionId' },
    { type: 'TEXT', displayName: 'Stripe payment', key: 'paymentIntentId' },
    { type: 'TEXT', displayName: 'Stripe charge', key: 'chargeId' },
    { type: 'TEXT', displayName: 'Stripe platform account', key: 'platformAccountId' },
    { type: 'BOOLEAN', displayName: 'Live mode', key: 'livemode' },
    { type: 'DATETIME', displayName: 'Created at', key: 'createdAt' },
    { type: 'DATETIME', displayName: 'Paid at', key: 'paidAt' },
    { type: 'DATETIME', displayName: 'Checkout expires at', key: 'expiresAt' },
    // Each seller's shipment: carrier, tracking and whether the buyer has it.
    { type: 'ARRAY', displayName: 'Shipments', key: 'fulfillments' },
    // Problems buyers reported with an item (return or refund requests), one per seller.
    { type: 'ARRAY', displayName: 'Buyer requests', key: 'issues' },
    // A chargeback the buyer's bank opened in Stripe.
    { type: 'OBJECT', displayName: 'Dispute', key: 'dispute' },
    { type: 'TEXT', displayName: 'Dispute status', key: 'disputeStatus' },
    // An escalated request or a dispute that needs the site owner.
    { type: 'BOOLEAN', displayName: 'Needs attention', key: 'needsAttention' },
    { type: 'TEXT', displayName: 'Marketplace coupon', key: 'couponId' },
    { type: 'NUMBER', displayName: 'Discount', key: 'discount' },
    { type: 'ARRAY', displayName: 'Discount codes', key: 'discountCodes' },
    // Serializes shipment and request updates so concurrent changes can't overwrite each other.
    { type: 'TEXT', displayName: 'Revision', key: 'revision' },
  ],
  displayField: 'number',
  dataPermissions: {
    itemInsert: 'PRIVILEGED',
    itemRead: 'PRIVILEGED',
    itemRemove: 'PRIVILEGED',
    itemUpdate: 'PRIVILEGED',
  },
  indexes: [],
  initialData: [],
} satisfies DataCollection;
