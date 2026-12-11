import type { DataCollection } from '@wix/astro/builders'

export const collectionIdSuffix = 'stripe-accounts';

/**
 * One Stripe Connect (Express) account per seller, under the site owner's platform. Holds no
 * secrets: the account ID and what Stripe last reported, kept fresh by the Stripe webhook and by
 * on-demand syncs. Only the backend (elevated) and the dashboard read it.
 */
export default {
  idSuffix: collectionIdSuffix,
  displayName: 'Marketplace Seller Payout Accounts',
  fields: [
    { type: 'TEXT', displayName: 'Member', key: 'memberId' },
    { type: 'TEXT', displayName: 'Stripe account', key: 'accountId' },
    { type: 'TEXT', displayName: 'Stripe platform account', key: 'platformAccountId' },
    { type: 'BOOLEAN', displayName: 'Live mode', key: 'livemode' },
    { type: 'TEXT', displayName: 'Country', key: 'country' },
    { type: 'BOOLEAN', displayName: 'Details submitted', key: 'detailsSubmitted' },
    { type: 'BOOLEAN', displayName: 'Charges enabled', key: 'chargesEnabled' },
    { type: 'BOOLEAN', displayName: 'Payouts enabled', key: 'payoutsEnabled' },
    { type: 'NUMBER', displayName: 'Requirements due', key: 'requirementsDue' },
    { type: 'TEXT', displayName: 'Disabled reason', key: 'disabledReason' },
    { type: 'TEXT', displayName: 'Status', key: 'status' },
    { type: 'DATETIME', displayName: 'Last synced', key: 'lastSyncedAt' },
    { type: 'DATETIME', displayName: 'Created at', key: 'createdAt' },
  ],
  displayField: 'accountId',
  dataPermissions: {
    itemInsert: 'PRIVILEGED',
    itemRead: 'PRIVILEGED',
    itemRemove: 'PRIVILEGED',
    itemUpdate: 'PRIVILEGED',
  },
  indexes: [],
  initialData: [],
} satisfies DataCollection;
