import type { DataCollection } from '@wix/astro/builders'

export const collectionIdSuffix = 'marketplace-settings';

export default {
  idSuffix: collectionIdSuffix,
  displayName: 'Marketplace Settings',
  fields: [
    { type: 'BOOLEAN', displayName: 'Require approval', key: 'requireApproval' },
    { type: 'BOOLEAN', displayName: 'Require seller approval', key: 'requireSellerApproval' },
    { type: 'TEXT', displayName: 'Default currency', key: 'defaultCurrency' },
  ],
  displayField: 'defaultCurrency',
  dataPermissions: {
    itemInsert: 'PRIVILEGED',
    itemRead: 'PRIVILEGED',
    itemRemove: 'PRIVILEGED',
    itemUpdate: 'PRIVILEGED',
  },
  indexes: [],
  initialData: [
    // No defaultCurrency: empty means "use the site's currency".
    { requireApproval: false, requireSellerApproval: true },
  ],
} satisfies DataCollection;
