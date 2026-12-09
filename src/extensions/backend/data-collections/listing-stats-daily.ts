import type { DataCollection } from '@wix/astro/builders'

export const collectionIdSuffix = 'listing-stats-daily';

/**
 * Daily impression and click totals, one row per seller per day (scope SELLER) and one for the
 * whole marketplace per day (scope SITE). Row IDs are deterministic (`seller-<id>-<date>`,
 * `site-<date>`) so the server can increment them atomically. Per-listing totals live on the
 * listing itself (`impressions`, `clicks`).
 */
export default {
  idSuffix: collectionIdSuffix,
  displayName: 'Marketplace Listing Stats (Daily)',
  fields: [
    { type: 'TEXT', displayName: 'Scope', key: 'scope' },
    { type: 'TEXT', displayName: 'Seller', key: 'sellerId' },
    { type: 'TEXT', displayName: 'Date (UTC)', key: 'date' },
    { type: 'NUMBER', displayName: 'Impressions', key: 'impressions' },
    { type: 'NUMBER', displayName: 'Clicks', key: 'clicks' },
  ],
  displayField: 'date',
  dataPermissions: {
    itemInsert: 'PRIVILEGED',
    itemRead: 'PRIVILEGED',
    itemRemove: 'PRIVILEGED',
    itemUpdate: 'PRIVILEGED',
  },
  indexes: [
    { fields: [{ path: 'scope' }, { path: 'date', order: 'DESC' }] },
    { fields: [{ path: 'sellerId' }, { path: 'date', order: 'DESC' }] },
  ],
  initialData: [],
} satisfies DataCollection;
