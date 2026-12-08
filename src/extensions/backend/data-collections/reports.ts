import type { DataCollection } from '@wix/astro/builders'

export const collectionIdSuffix = 'reports';

export default {
  idSuffix: collectionIdSuffix,
  displayName: 'Marketplace Reports',
  fields: [
    { type: 'TEXT', displayName: 'Reporter', key: 'reporterId' },
    { type: 'TEXT', displayName: 'Listing', key: 'listingId' },
    { type: 'TEXT', displayName: 'Listing title', key: 'listingTitle' },
    { type: 'TEXT', displayName: 'Reason', key: 'reason' },
    { type: 'TEXT', displayName: 'Description', key: 'description' },
    { type: 'TEXT', displayName: 'Status', key: 'status' },
    { type: 'TEXT', displayName: 'Resolution', key: 'resolution' },
    { type: 'TEXT', displayName: 'Moderator notes', key: 'moderatorNotes' },
    { type: 'DATETIME', displayName: 'Created', key: 'createdAt' },
    { type: 'DATETIME', displayName: 'Resolved', key: 'resolvedAt' },
  ],
  displayField: 'reason',
  dataPermissions: {
    itemInsert: 'PRIVILEGED',
    itemRead: 'PRIVILEGED',
    itemRemove: 'PRIVILEGED',
    itemUpdate: 'PRIVILEGED',
  },
  indexes: [],
  initialData: [],
} satisfies DataCollection;
