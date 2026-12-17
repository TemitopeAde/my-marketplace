import type { DataCollection } from '@wix/astro/builders'

export const collectionIdSuffix = 'marketplace-settings';

export default {
  idSuffix: collectionIdSuffix,
  displayName: 'Marketplace Settings',
  fields: [
    { type: 'BOOLEAN', displayName: 'Require approval', key: 'requireApproval' },
    { type: 'BOOLEAN', displayName: 'Require seller approval', key: 'requireSellerApproval' },
    { type: 'TEXT', displayName: 'Default currency', key: 'defaultCurrency' },
    // Sellers must finish Stripe Connect onboarding before publishing. Only applies once Stripe is connected.
    { type: 'BOOLEAN', displayName: 'Require Stripe onboarding', key: 'requireStripeOnboarding' },
    // Marketplace commission on each item sold through checkout, as a percentage of the item price (0–100).
    { type: 'NUMBER', displayName: 'Commission percent', key: 'commissionPercent' },
    // Language code chosen in the dashboard sidebar (e.g. "en", "fr"); drives the dashboard, widgets and editor components.
    { type: 'TEXT', displayName: 'Language', key: 'language' },
    // Paid promotions: sellers pay promotionPrice (marketplace currency) to feature a listing for promotionDays.
    { type: 'BOOLEAN', displayName: 'Promotions enabled', key: 'promotionsEnabled' },
    { type: 'NUMBER', displayName: 'Promotion price', key: 'promotionPrice' },
    { type: 'NUMBER', displayName: 'Promotion days', key: 'promotionDays' },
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
    { requireApproval: false, requireSellerApproval: true, language: 'en' },
  ],
} satisfies DataCollection;
