import type { DataCollection } from '@wix/astro/builders'

export const collectionIdSuffix = 'marketplace-settings';

export default {
  idSuffix: collectionIdSuffix,
  displayName: 'Marketplace Settings',
  fields: [
    { type: 'BOOLEAN', displayName: 'Require approval', key: 'requireApproval' },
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
    { requireApproval: false, defaultCurrency: 'USD' },
  ],
} satisfies DataCollection;
