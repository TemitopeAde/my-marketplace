import type { DataCollection } from '@wix/astro/builders'

export const collectionIdSuffix = 'reviews';

export default {
  idSuffix: collectionIdSuffix,
  displayName: 'Marketplace Seller Reviews',
  fields: [
    { type: 'TEXT', displayName: 'Seller', key: 'sellerId' },
    { type: 'TEXT', displayName: 'Reviewer', key: 'reviewerId' },
    { type: 'TEXT', displayName: 'Reviewer name', key: 'reviewerName' },
    { type: 'TEXT', displayName: 'Listing', key: 'listingId' },
    { type: 'NUMBER', displayName: 'Rating', key: 'rating' },
    { type: 'TEXT', displayName: 'Comment', key: 'comment' },
    { type: 'DATETIME', displayName: 'Created', key: 'createdAt' },
  ],
  displayField: 'comment',
  dataPermissions: {
    itemInsert: 'PRIVILEGED',
    itemRead: 'ANYONE',
    itemRemove: 'PRIVILEGED',
    itemUpdate: 'PRIVILEGED',
  },
  indexes: [],
  initialData: [],
} satisfies DataCollection;
