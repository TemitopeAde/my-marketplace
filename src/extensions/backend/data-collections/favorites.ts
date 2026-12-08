import type { DataCollection } from '@wix/astro/builders'

export const collectionIdSuffix = 'favorites';

export default {
  idSuffix: collectionIdSuffix,
  displayName: 'Marketplace Saved Items',
  fields: [
    { type: 'TEXT', displayName: 'Member', key: 'memberId' },
    { type: 'TEXT', displayName: 'Listing', key: 'listingId' },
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
