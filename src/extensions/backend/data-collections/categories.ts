import type { DataCollection } from '@wix/astro/builders'
import { defaultCategories } from '../../../lib/categories';

export const collectionIdSuffix = 'categories';

export default {
  idSuffix: collectionIdSuffix,
  displayName: 'Marketplace Categories',
  fields: [
    { type: 'TEXT', displayName: 'Slug', key: 'slug' },
    { type: 'TEXT', displayName: 'Title', key: 'title' },
    { type: 'TEXT', displayName: 'Parent category', key: 'parentSlug' },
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
  initialData: defaultCategories.map((category) => ({ ...category, enabled: true })),
} satisfies DataCollection;
