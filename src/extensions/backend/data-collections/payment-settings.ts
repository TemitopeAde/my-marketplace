import type { DataCollection } from '@wix/astro/builders'

export const collectionIdSuffix = 'payment-settings';

/**
 * The site owner's Stripe Connect platform (single row). The secret key and the webhook signing
 * secret are stored encrypted with the app's STRIPE_KEY_ENCRYPTION_KEY; the dashboard never reads
 * this collection directly and only sees the masked summary from /api/stripe/platform.
 */
export default {
  idSuffix: collectionIdSuffix,
  displayName: 'Marketplace Payment Settings',
  fields: [
    { type: 'TEXT', displayName: 'Stripe secret key (encrypted)', key: 'encryptedSecretKey' },
    { type: 'TEXT', displayName: 'Key ends with', key: 'keyLast4' },
    { type: 'BOOLEAN', displayName: 'Live mode', key: 'livemode' },
    { type: 'TEXT', displayName: 'Stripe platform account', key: 'platformAccountId' },
    { type: 'TEXT', displayName: 'Stripe platform name', key: 'platformName' },
    { type: 'TEXT', displayName: 'Stripe platform country', key: 'platformCountry' },
    { type: 'TEXT', displayName: 'Webhook endpoint', key: 'webhookEndpointId' },
    { type: 'TEXT', displayName: 'Webhook URL', key: 'webhookUrl' },
    { type: 'TEXT', displayName: 'Webhook events', key: 'webhookEvents' },
    { type: 'TEXT', displayName: 'Webhook signing secret (encrypted)', key: 'encryptedWebhookSecret' },
    { type: 'TEXT', displayName: 'Payments webhook endpoint', key: 'paymentsWebhookEndpointId' },
    { type: 'TEXT', displayName: 'Payments webhook signing secret (encrypted)', key: 'encryptedPaymentsWebhookSecret' },
    { type: 'TEXT', displayName: 'Webhook setup error', key: 'webhookError' },
    { type: 'DATETIME', displayName: 'Connected at', key: 'connectedAt' },
  ],
  displayField: 'platformName',
  dataPermissions: {
    itemInsert: 'PRIVILEGED',
    itemRead: 'PRIVILEGED',
    itemRemove: 'PRIVILEGED',
    itemUpdate: 'PRIVILEGED',
  },
  indexes: [],
  initialData: [],
} satisfies DataCollection;
