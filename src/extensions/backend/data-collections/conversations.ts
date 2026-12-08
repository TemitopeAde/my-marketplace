import type { DataCollection } from '@wix/astro/builders'

export const collectionIdSuffix = 'conversations';

export default {
  idSuffix: collectionIdSuffix,
  displayName: 'Marketplace Conversations',
  fields: [
    { type: 'TEXT', displayName: 'Listing', key: 'listingId' },
    { type: 'TEXT', displayName: 'Listing title', key: 'listingTitle' },
    { type: 'TEXT', displayName: 'Listing image', key: 'listingImage' },
    { type: 'TEXT', displayName: 'Buyer', key: 'buyerId' },
    { type: 'TEXT', displayName: 'Buyer name', key: 'buyerName' },
    { type: 'TEXT', displayName: 'Seller', key: 'sellerId' },
    { type: 'TEXT', displayName: 'Seller name', key: 'sellerName' },
    { type: 'TEXT', displayName: 'Last message', key: 'lastMessage' },
    { type: 'DATETIME', displayName: 'Last message at', key: 'lastMessageAt' },
    { type: 'TEXT', displayName: 'Last sender', key: 'lastSenderId' },
    { type: 'NUMBER', displayName: 'Buyer unread', key: 'buyerUnreadCount' },
    { type: 'NUMBER', displayName: 'Seller unread', key: 'sellerUnreadCount' },
    { type: 'DATETIME', displayName: 'Created', key: 'createdAt' },
    { type: 'DATETIME', displayName: 'Updated', key: 'updatedAt' },
  ],
  displayField: 'listingTitle',
  dataPermissions: {
    itemInsert: 'PRIVILEGED',
    itemRead: 'PRIVILEGED',
    itemRemove: 'PRIVILEGED',
    itemUpdate: 'PRIVILEGED',
  },
  indexes: [],
  initialData: [],
} satisfies DataCollection;
