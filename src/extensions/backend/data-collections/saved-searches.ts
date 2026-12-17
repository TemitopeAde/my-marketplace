import type { DataCollection } from '@wix/astro/builders'

export const collectionIdSuffix = 'saved-searches';

/** Searches members saved on the browse page. With alerts on, new matching listings notify them. */
export default {
  idSuffix: collectionIdSuffix,
  displayName: 'Marketplace Saved Searches',
  fields: [
    { type: 'TEXT', displayName: 'Member', key: 'memberId' },
    { type: 'TEXT', displayName: 'Name', key: 'name' },
    // The browse filters: search, categoryId, subcategoryId, city, condition, minPrice, maxPrice, free, lat, lng, radiusKm, place.
    { type: 'OBJECT', displayName: 'Filters', key: 'params' },
    { type: 'BOOLEAN', displayName: 'Alerts', key: 'alerts' },
    // Emails are sent at most every few hours per search; in-app updates always.
    { type: 'DATETIME', displayName: 'Last emailed', key: 'lastEmailedAt' },
    { type: 'DATETIME', displayName: 'Created', key: 'createdAt' },
  ],
  displayField: 'name',
  dataPermissions: { itemInsert: 'PRIVILEGED', itemRead: 'PRIVILEGED', itemRemove: 'PRIVILEGED', itemUpdate: 'PRIVILEGED' },
  indexes: [],
  initialData: [],
} satisfies DataCollection;
