import type { DataCollection } from '@wix/astro/builders'

export const collectionIdSuffix = 'listings';

export default {
  idSuffix: collectionIdSuffix,
  displayName: 'Marketplace Listings',
  fields: [
    { type: 'TEXT', key: 'sellerId' },
    { type: 'TEXT', key: 'sellerName' },
    { type: 'IMAGE', key: 'sellerPhoto' },
    { type: 'TEXT', displayName: 'Title', key: 'title' },
    { type: 'TEXT', displayName: 'URL slug', key: 'slug' },
    { type: 'RICH_TEXT', key: 'description' },
    { type: 'NUMBER', key: 'price' },
    { type: 'TEXT', key: 'currency' },
    { type: 'TEXT', key: 'categoryId' },
    { type: 'TEXT', key: 'subcategoryId' },
    { type: 'TEXT', key: 'condition' },
    { type: 'TEXT', key: 'location' },
    { type: 'TEXT', key: 'city' },
    { type: 'TEXT', displayName: 'State / province', key: 'state' },
    { type: 'TEXT', key: 'country' },
    { type: 'NUMBER', key: 'latitude' },
    { type: 'NUMBER', key: 'longitude' },
    { type: 'IMAGE', key: 'image' },
    { type: 'MEDIA_GALLERY', key: 'images' },
    { type: 'IMAGE', key: 'coverImage' },
    { type: 'TEXT', key: 'status' },
    { type: 'TEXT', key: 'suspendedPreviousStatus' },
    { type: 'BOOLEAN', key: 'salePending' },
    { type: 'TEXT', key: 'deliveryMethod' },
    // Seller's shipping price for shipped items, in the listing currency (0 or empty: free shipping).
    { type: 'NUMBER', displayName: 'Shipping fee', key: 'shippingFee' },
    { type: 'NUMBER', displayName: 'Stock quantity', key: 'stockQuantity' },
    { type: 'TEXT', displayName: 'Inventory revision', key: 'inventoryRevision' },
    { type: 'ARRAY', displayName: 'Inventory holds', key: 'inventoryHolds' },
    // Single-unit holds from checkouts started before stock tracking.
    { type: 'TEXT', displayName: 'Reserved by order', key: 'reservedBy' },
    { type: 'TEXT', displayName: 'Reserved for member', key: 'reservedFor' },
    { type: 'DATETIME', displayName: 'Reserved until', key: 'reservedUntil' },
    { type: 'TEXT', displayName: 'Sold in order', key: 'soldOrderId' },
    { type: 'TEXT', key: 'rejectionReason' },
    { type: 'DATETIME', key: 'soldAt' },
    { type: 'NUMBER', key: 'views' },
    { type: 'NUMBER', displayName: 'Impressions', key: 'impressions' },
    { type: 'NUMBER', displayName: 'Clicks', key: 'clicks' },
    { type: 'NUMBER', key: 'favoriteCount' },
    { type: 'DATETIME', key: 'publishedAt' },
    { type: 'DATETIME', key: 'createdAt' },
    { type: 'DATETIME', key: 'updatedAt' },
    // Marks placeholder/demo listings so they can be filtered out or bulk-deleted.
    { type: 'BOOLEAN', displayName: 'Sample data', key: 'isSample' },
    // Words, prefixes and one-letter variants of the listing's text, for search that tolerates typos.
    { type: 'ARRAY_STRING', displayName: 'Search keys', key: 'searchKeys' },
    // A paid promotion keeps the listing at the top of the feed until this time.
    { type: 'DATETIME', displayName: 'Promoted until', key: 'promotedUntil' },
    // One choice buyers make (e.g. Size), each value with its own stock: { name, values: [{ label, stock }] }.
    { type: 'OBJECT', displayName: 'Item options', key: 'options' },
    // When members who saved the listing were last told its price dropped (at most daily).
    { type: 'DATETIME', displayName: 'Price alert sent', key: 'priceAlertedAt' },
  ],
  displayField: 'title',
  dataPermissions: {
    itemInsert: 'PRIVILEGED',
    itemRead: 'ANYONE',
    itemRemove: 'PRIVILEGED',
    itemUpdate: 'PRIVILEGED',
  },
  // Listing detail pages look listings up by slug.
  indexes: [{ fields: [{ path: 'slug' }] }],
  initialData: [],
} satisfies DataCollection;
