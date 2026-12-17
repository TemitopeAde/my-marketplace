import type { DataCollection } from '@wix/astro/builders'

export const collectionIdSuffix = 'offers';

/**
 * Price offers on listings. A buyer makes one, then buyer and seller take turns: the one who didn't
 * make the last move accepts, declines or counters. An accepted offer sets the item's price in the
 * buyer's cart until `acceptedUntil`. Every move is also posted in the listing's conversation.
 */
export default {
  idSuffix: collectionIdSuffix,
  displayName: 'Marketplace Offers',
  fields: [
    { type: 'TEXT', displayName: 'Listing', key: 'listingId' },
    { type: 'TEXT', displayName: 'Listing title', key: 'listingTitle' },
    { type: 'TEXT', displayName: 'Listing image', key: 'listingImage' },
    { type: 'TEXT', displayName: 'Seller', key: 'sellerId' },
    { type: 'TEXT', displayName: 'Seller name', key: 'sellerName' },
    { type: 'TEXT', displayName: 'Buyer', key: 'buyerId' },
    { type: 'TEXT', displayName: 'Buyer name', key: 'buyerName' },
    { type: 'TEXT', displayName: 'Conversation', key: 'conversationId' },
    { type: 'NUMBER', displayName: 'Amount', key: 'amount' },
    { type: 'TEXT', displayName: 'Currency', key: 'currency' },
    // PENDING, ACCEPTED, DECLINED, WITHDRAWN, EXPIRED or PURCHASED.
    { type: 'TEXT', displayName: 'Status', key: 'status' },
    // BUYER or SELLER: who made the last move; the other side responds.
    { type: 'TEXT', displayName: 'Last move by', key: 'lastBy' },
    { type: 'DATETIME', displayName: 'Respond by', key: 'respondBy' },
    { type: 'DATETIME', displayName: 'Accepted price valid until', key: 'acceptedUntil' },
    { type: 'TEXT', displayName: 'Order', key: 'orderId' },
    { type: 'TEXT', displayName: 'Revision', key: 'revision' },
    { type: 'DATETIME', displayName: 'Created', key: 'createdAt' },
    { type: 'DATETIME', displayName: 'Updated', key: 'updatedAt' },
  ],
  displayField: 'listingTitle',
  dataPermissions: { itemInsert: 'PRIVILEGED', itemRead: 'PRIVILEGED', itemRemove: 'PRIVILEGED', itemUpdate: 'PRIVILEGED' },
  indexes: [],
  initialData: [],
} satisfies DataCollection;
