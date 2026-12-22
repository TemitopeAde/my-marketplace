import type { DataCollection } from '@wix/astro/builders'

export const collectionIdSuffix = 'cart-items';

/**
 * One row per listing in a member's cart. The cart page reads it through /api/cart.
 */
export default {
  idSuffix: collectionIdSuffix,
  displayName: 'Marketplace Cart Items',
  fields: [
    { type: 'TEXT', displayName: 'Member', key: 'memberId' },
    { type: 'TEXT', displayName: 'Listing', key: 'listingId' },
    { type: 'NUMBER', displayName: 'Quantity', key: 'quantity' },
    // SHIPPING or PICKUP: the buyer's choice when the seller offers both.
    { type: 'TEXT', displayName: 'Delivery', key: 'delivery' },
    { type: 'DATETIME', displayName: 'Added at', key: 'addedAt' },
    // The item option the buyer chose (e.g. "M"), when the listing has options.
    { type: 'TEXT', displayName: 'Option', key: 'option' },
    { type: 'TEXT', displayName: 'Marketplace coupon', key: 'couponCode' },
    // A seller's discount code the buyer applied to this seller's items.
    { type: 'TEXT', displayName: 'Discount code', key: 'discountCode' },
  ],
  displayField: 'listingId',
  dataPermissions: {
    itemInsert: 'PRIVILEGED',
    itemRead: 'PRIVILEGED',
    itemRemove: 'PRIVILEGED',
    itemUpdate: 'PRIVILEGED',
  },
  indexes: [],
  initialData: [],
} satisfies DataCollection;
