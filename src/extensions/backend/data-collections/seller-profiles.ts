import type { DataCollection } from '@wix/astro/builders'

export const collectionIdSuffix = 'seller-profiles';

export default {
  idSuffix: collectionIdSuffix,
  displayName: 'Marketplace Seller Profiles',
  fields: [
    { type: 'TEXT', displayName: 'Member', key: 'memberId' },
    { type: 'TEXT', displayName: 'Display name', key: 'displayName' },
    { type: 'IMAGE', displayName: 'Photo', key: 'photo' },
    { type: 'TEXT', displayName: 'Bio', key: 'bio' },
    { type: 'TEXT', displayName: 'City', key: 'city' },
    { type: 'DATETIME', displayName: 'Member since', key: 'memberSince' },
    { type: 'DATETIME', displayName: 'Last active', key: 'lastActiveAt' },
    { type: 'BOOLEAN', displayName: 'Suspended', key: 'suspended' },
    { type: 'TEXT', displayName: 'Suspension reason', key: 'suspensionReason' },
    { type: 'DATETIME', displayName: 'Suspended at', key: 'suspendedAt' },
    // Away mode: listings stay visible, but buyers can't buy or make offers.
    { type: 'BOOLEAN', displayName: 'Away', key: 'away' },
    { type: 'TEXT', displayName: 'Away message', key: 'awayMessage' },
  ],
  displayField: 'displayName',
  dataPermissions: {
    itemInsert: 'PRIVILEGED',
    itemRead: 'ANYONE',
    itemRemove: 'PRIVILEGED',
    itemUpdate: 'PRIVILEGED',
  },
  indexes: [],
  initialData: [],
} satisfies DataCollection;
