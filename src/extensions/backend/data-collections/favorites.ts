import type { DataCollection } from '@wix/astro/builders'

export const collectionIdSuffix = 'favorites';

export default {
  idSuffix: collectionIdSuffix,
  displayName: 'Marketplace Saved Items',
  fields: [
    { type: 'TEXT', displayName: 'Member', key: 'memberId' },
    { type: 'TEXT', displayName: 'Listing', key: 'listingId' },
    { type: 'OBJECT', displayName: 'Listing details at save time', key: 'listing' },
    { type: 'DATETIME', displayName: 'Created', key: 'createdAt' },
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
