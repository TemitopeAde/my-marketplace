import type { DataCollection } from '@wix/astro/builders'

export const collectionIdSuffix = 'discount-codes';

/** Seller codes and owner coupons. Owner coupons carry scoped rules and checkout reservations. */
export default {
  idSuffix: collectionIdSuffix,
  displayName: 'Marketplace Discount Codes',
  fields: [
    { type: 'TEXT', displayName: 'Seller', key: 'sellerId' },
    { type: 'TEXT', displayName: 'Code', key: 'code' },
    { type: 'NUMBER', displayName: 'Percent off', key: 'percentOff' },
    { type: 'OBJECT', displayName: 'Coupon rules', key: 'couponRules' },
    { type: 'ARRAY', displayName: 'Coupon reservations', key: 'couponHolds' },
    { type: 'TEXT', displayName: 'Coupon version', key: 'couponVersion' },
    { type: 'TEXT', displayName: 'Revision', key: 'revision' },
    { type: 'DATETIME', displayName: 'Starts', key: 'startsAt' },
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
