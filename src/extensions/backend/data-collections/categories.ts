import type { DataCollection } from '@wix/astro/builders'

export const collectionIdSuffix = 'categories';

export default {
  idSuffix: collectionIdSuffix,
  displayName: 'Marketplace Categories',
  fields: [
    { type: 'TEXT', displayName: 'Slug', key: 'slug' },
    { type: 'TEXT', displayName: 'Title', key: 'title' },
    { type: 'TEXT', displayName: 'Icon', key: 'icon' },
    { type: 'IMAGE', displayName: 'Image', key: 'image' },
    { type: 'NUMBER', displayName: 'Sort order', key: 'sortOrder' },
    { type: 'BOOLEAN', displayName: 'Enabled', key: 'enabled' },
  ],
  displayField: 'title',
  dataPermissions: {
    itemInsert: 'PRIVILEGED',
    itemRead: 'ANYONE',
    itemRemove: 'PRIVILEGED',
    itemUpdate: 'PRIVILEGED',
  },
  indexes: [],
  initialData: [
    { slug: 'vehicles', title: 'Vehicles', icon: '🚗', sortOrder: 1, enabled: true },
    { slug: 'property-rentals', title: 'Property rentals', icon: '🏠', sortOrder: 2, enabled: true },
    { slug: 'electronics', title: 'Electronics', icon: '💻', sortOrder: 3, enabled: true },
    { slug: 'furniture', title: 'Furniture', icon: '🛋️', sortOrder: 4, enabled: true },
    { slug: 'home-garden', title: 'Home & garden', icon: '🪴', sortOrder: 5, enabled: true },
    { slug: 'fashion', title: 'Clothing & shoes', icon: '👟', sortOrder: 6, enabled: true },
    { slug: 'accessories', title: 'Accessories', icon: '⌚', sortOrder: 7, enabled: true },
    { slug: 'family', title: 'Family & baby', icon: '🧸', sortOrder: 8, enabled: true },
    { slug: 'hobbies', title: 'Hobbies', icon: '🎨', sortOrder: 9, enabled: true },
    { slug: 'sports', title: 'Sports & outdoors', icon: '⚽', sortOrder: 10, enabled: true },
    { slug: 'musical-instruments', title: 'Musical instruments', icon: '🎸', sortOrder: 11, enabled: true },
    { slug: 'pet-supplies', title: 'Pet supplies', icon: '🐾', sortOrder: 12, enabled: true },
    { slug: 'food-drink', title: 'Food & drink', icon: '☕', sortOrder: 13, enabled: true },
    { slug: 'other', title: 'Other', icon: '📦', sortOrder: 99, enabled: true },
  ],
} satisfies DataCollection;
