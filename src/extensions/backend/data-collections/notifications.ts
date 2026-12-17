import type { DataCollection } from '@wix/astro/builders'

export const collectionIdSuffix = 'notifications';

export default {
  idSuffix: collectionIdSuffix,
  displayName: 'Marketplace Seller Notifications',
  fields: [
    { type: 'TEXT', key: 'memberId' },
    { type: 'TEXT', key: 'title' },
    { type: 'TEXT', key: 'message' },
    { type: 'TEXT', key: 'listingId' },
    // Kind of update plus its details, so the message renders in the current marketplace language.
    { type: 'TEXT', key: 'kind' },
    { type: 'TEXT', key: 'listingTitle' },
    { type: 'TEXT', key: 'reason' },
    // Formatted amount (offers, price drops) and saved-search name, for the update's text.
    { type: 'TEXT', key: 'amount' },
    { type: 'TEXT', key: 'search' },
    { type: 'BOOLEAN', key: 'read' },
    { type: 'DATETIME', key: 'createdAt' },
  ],
  displayField: 'title',
  dataPermissions: { itemInsert: 'PRIVILEGED', itemRead: 'PRIVILEGED', itemRemove: 'PRIVILEGED', itemUpdate: 'PRIVILEGED' },
  indexes: [],
  initialData: [],
} satisfies DataCollection;
