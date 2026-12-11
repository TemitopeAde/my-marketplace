import type { DataCollection } from '@wix/astro/builders'

export const collectionIdSuffix = 'cart-items';

/**
 * Members' carts: one row per listing a member added. Listings are one-of-a-kind, so there is no
 * quantity. Only the backend (elevated) reads it; the cart page gets it through /api/cart.
 */
export default {
  idSuffix: collectionIdSuffix,
  displayName: 'Marketplace Cart Items',
  fields: [
    { type: 'TEXT', displayName: 'Member', key: 'memberId' },
    { type: 'TEXT', displayName: 'Listing', key: 'listingId' },
    // SHIPPING or PICKUP: the buyer's choice when the seller offers both.
    { type: 'TEXT', displayName: 'Delivery', key: 'delivery' },
    { type: 'DATETIME', displayName: 'Added at', key: 'addedAt' },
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
