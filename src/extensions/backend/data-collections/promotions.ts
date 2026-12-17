import type { DataCollection } from '@wix/astro/builders'

export const collectionIdSuffix = 'promotions';

/**
 * Promotions sellers bought for a listing, paid with Stripe Checkout to the site owner's account.
 * PENDING while the seller pays; PAID moves the listing's `promotedUntil` forward by `days`.
 */
export default {
  idSuffix: collectionIdSuffix,
  displayName: 'Marketplace Promotions',
  fields: [
    { type: 'TEXT', displayName: 'Listing', key: 'listingId' },
    { type: 'TEXT', displayName: 'Listing title', key: 'listingTitle' },
    { type: 'TEXT', displayName: 'Seller', key: 'sellerId' },
    { type: 'TEXT', displayName: 'Seller name', key: 'sellerName' },
    { type: 'NUMBER', displayName: 'Amount', key: 'amount' },
    { type: 'TEXT', displayName: 'Currency', key: 'currency' },
    { type: 'NUMBER', displayName: 'Days', key: 'days' },
    // PENDING, PAID, EXPIRED or FAILED.
    { type: 'TEXT', displayName: 'Status', key: 'status' },
    { type: 'TEXT', displayName: 'Stripe Checkout session', key: 'checkoutSessionId' },
    { type: 'TEXT', displayName: 'Stripe payment', key: 'paymentIntentId' },
    { type: 'BOOLEAN', displayName: 'Live mode', key: 'livemode' },
    { type: 'DATETIME', displayName: 'Paid at', key: 'paidAt' },
    { type: 'DATETIME', displayName: 'Ends at', key: 'endsAt' },
    { type: 'DATETIME', displayName: 'Created', key: 'createdAt' },
  ],
  displayField: 'listingTitle',
  dataPermissions: { itemInsert: 'PRIVILEGED', itemRead: 'PRIVILEGED', itemRemove: 'PRIVILEGED', itemUpdate: 'PRIVILEGED' },
  indexes: [],
  initialData: [],
} satisfies DataCollection;
