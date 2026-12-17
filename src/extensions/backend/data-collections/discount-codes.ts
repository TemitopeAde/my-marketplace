import type { DataCollection } from '@wix/astro/builders'

export const collectionIdSuffix = 'discount-codes';

/** Percentage discount codes a seller offers on their own items. Codes are unique per seller. */
export default {
  idSuffix: collectionIdSuffix,
  displayName: 'Marketplace Discount Codes',
  fields: [
    { type: 'TEXT', displayName: 'Seller', key: 'sellerId' },
    { type: 'TEXT', displayName: 'Code', key: 'code' },
    { type: 'NUMBER', displayName: 'Percent off', key: 'percentOff' },
    { type: 'DATETIME', displayName: 'Expires', key: 'expiresAt' },
    // 0 means no limit.
    { type: 'NUMBER', displayName: 'Maximum uses', key: 'maxUses' },
    { type: 'NUMBER', displayName: 'Uses', key: 'uses' },
    { type: 'BOOLEAN', displayName: 'Active', key: 'active' },
    { type: 'DATETIME', displayName: 'Created', key: 'createdAt' },
  ],
  displayField: 'code',
  dataPermissions: { itemInsert: 'PRIVILEGED', itemRead: 'PRIVILEGED', itemRemove: 'PRIVILEGED', itemUpdate: 'PRIVILEGED' },
  indexes: [],
  initialData: [],
} satisfies DataCollection;
