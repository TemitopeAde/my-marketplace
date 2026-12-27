/**
 * Stripe Connect for sellers. Each site owner connects their own Stripe platform account (their
 * secret key, encrypted at rest); sellers onboard as Express connected accounts under it.
 *
 * Seller status reaches the app two ways: the Connect webhook Stripe calls at
 * /api/stripe/webhook/<instanceId> (registered automatically when the owner saves their key), and
 * on-demand syncs when a seller returns from Stripe, opens the Sell page or is about to be refused.
 * The same URL also receives the platform's own Checkout events (see commerce-server.ts).
 */
import Stripe from 'stripe';
import { getSecret, WIX_CLIENT_SECRET } from 'astro:env/server';
import { WIX_CLIENT_ID } from 'astro:env/client';
import { AppStrategy, createClient } from '@wix/sdk';
import { auth } from '@wix/essentials';
import { items } from '@wix/data';
import { members } from '@wix/members';
import { emailTransmissions } from '@wix/email-transmissions';
import { appInstances } from '@wix/app-management';
import { COLLECTIONS, HttpError, elevatedInsert, elevatedPatch, elevatedQuery, elevatedRemove, getSettings, incrementField, setField, type MarketplaceSettings } from './server';
import { WEBHOOK_LOCAL_ERROR, isPayoutStatus, stripeKeyMode, type PayoutAccess, type PayoutStatus, type StripePlatformSummary } from './stripe';

/* eslint-disable @typescript-eslint/no-explicit-any -- Wix Data items are schemaless records */
type DataItem = Record<string, any> & { _id: string };

// ---------------------------------------------------------------------------------------------
// Data access

/**
 * The Wix Data calls the Stripe code makes. `contextDb` runs as the app on the site of the current
 * request (the caller's Wix token decides which). Stripe's webhook calls carry no Wix token, so the
 * webhook route uses `instanceOps` for the site named in its URL.
 */
export interface PaymentsDb {
  find(collectionId: string, filter?: Record<string, unknown>, limit?: number, consistentRead?: boolean): Promise<DataItem[]>;
  insert(collectionId: string, item: Record<string, unknown>): Promise<DataItem>;
  set(collectionId: string, id: string, fields: Record<string, unknown>, condition?: Record<string, unknown>): Promise<DataItem>;
  /** Atomically adds `by` to a number field. */
  increment(collectionId: string, id: string, field: string, by: number): Promise<DataItem>;
  remove(collectionId: string, id: string): Promise<void>;
}

type ItemsApi = { query: typeof items.query; insert: typeof items.insert; patch: typeof items.patch; remove: typeof items.remove };

function paymentsDb(api: ItemsApi): PaymentsDb {
  return {
    find: async (collectionId, filter, limit = 1, consistentRead) => (await api.query(collectionId, { ...(filter ? { filter } : {}), paging: { limit } }, { consistentRead })).items as DataItem[],
    insert: async (collectionId, item) => (await api.insert(collectionId, item as never)) as DataItem,
    set: async (collectionId, id, fields, condition) => (await api.patch(collectionId, id, Object.entries(fields).map(([key, value]) => setField(key, value)), condition ? { condition } : undefined)) as DataItem,
    increment: async (collectionId, id, field, by) => (await api.patch(collectionId, id, [incrementField(field, by)])) as DataItem,
    remove: async (collectionId, id) => { await api.remove(collectionId, id); },
  };
}

export const contextDb: PaymentsDb = paymentsDb({ query: elevatedQuery, insert: elevatedInsert, patch: elevatedPatch, remove: elevatedRemove });
const elevatedGetAppInstance = auth.elevate(appInstances.getAppInstance);

/** Everything backend work needs to act as the app on one site: data, members and email. */
export interface AppOps {
  db: PaymentsDb;
  getMember: typeof members.getMember;
  sendEmail: typeof emailTransmissions.sendEmailTransmission;
  /** The site's name and URL, for emails' header and button. */
  getAppInstance?: typeof appInstances.getAppInstance;
}

/** As the app on the site of the current request. */
export const contextOps: AppOps = {
  db: contextDb, getMember: auth.elevate(members.getMember), sendEmail: auth.elevate(emailTransmissions.sendEmailTransmission),
  getAppInstance: elevatedGetAppInstance,
};

/** As the app on one installed site, by its app instance ID (for calls that carry no Wix token). */
export function instanceOps(instanceId: string): AppOps {
  const client = createClient({
    auth: AppStrategy({ appId: WIX_CLIENT_ID, appSecret: WIX_CLIENT_SECRET, instanceId }),
    modules: { items, members, emailTransmissions, appInstances },
  });
  return {
    db: paymentsDb(client.items as unknown as ItemsApi),
    getMember: client.members.getMember as unknown as typeof members.getMember,
    sendEmail: client.emailTransmissions.sendEmailTransmission as unknown as typeof emailTransmissions.sendEmailTransmission,
    getAppInstance: client.appInstances.getAppInstance as unknown as typeof appInstances.getAppInstance,
  };
}

/** The app instance ID of the calling site (from the caller's Wix token, else the app instance). */
export async function currentInstanceId(): Promise<string> {
  const token = await auth.getTokenInfo().catch(() => null);
  if (token?.instanceId) return token.instanceId;
  const { instance } = await elevatedGetAppInstance();
  return instance?.instanceId ?? '';
}

/**
 * The address Stripe calls for this site's events, on the server the request reached. Null when
 * that server isn't public https (local development), since Stripe can't call it.
 */
export function webhookUrlFor(requestUrl: URL, instanceId: string): string | null {
  const local = /^(localhost|127\.|0\.0\.0\.0|\[::1\]|.*\.local$)/.test(requestUrl.hostname);
  if (requestUrl.protocol !== 'https:' || local || !/^[0-9a-f-]{36}$/i.test(instanceId)) return null;
  return new URL(`/api/stripe/webhook/${instanceId}`, requestUrl.origin).href;
}

/**
 * A page of the caller's own site that Stripe may send the visitor back to: https (http only on
 * localhost) and on the origin the request came from. Throws 400 otherwise.
 */
export function sameSiteUrl(value: unknown, origin: string | null): URL {
  let target: URL;
  try { target = new URL(String(value ?? '')); } catch { throw new HttpError(400, 'api.stripeReturnUrl'); }
  const local = target.hostname === 'localhost' || target.hostname === '127.0.0.1';
  if (target.protocol !== 'https:' && !(local && target.protocol === 'http:')) throw new HttpError(400, 'api.stripeReturnUrl');
  if (origin && origin !== 'null' && origin !== target.origin) throw new HttpError(400, 'api.stripeReturnUrl');
  target.hash = '';
  return target;
}

/** A copy of `url` with these query parameters set. */
export function withParams(url: URL, params: Record<string, string>): string {
  const next = new URL(url);
  for (const [key, value] of Object.entries(params)) next.searchParams.set(key, value);
  return next.href;
}

// ---------------------------------------------------------------------------------------------
// Encryption of the owner's Stripe secrets (AES-GCM, key from the STRIPE_KEY_ENCRYPTION_KEY env secret)

const base64 = {
  encode: (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)),
  decode: (text: string) => Uint8Array.from(atob(text), (char) => char.charCodeAt(0)),
};

let encryptionKeyCache: { raw: string; key: Promise<CryptoKey> } | null = null;

function encryptionKey(): Promise<CryptoKey> {
  const raw = getSecret('STRIPE_KEY_ENCRYPTION_KEY')?.trim() ?? '';
  if (encryptionKeyCache?.raw === raw) return encryptionKeyCache.key;
  let bytes: Uint8Array<ArrayBuffer> | null = null;
  try { bytes = raw ? base64.decode(raw) : null; } catch { bytes = null; }
  if (bytes?.length !== 32) {
    console.error('[stripe] STRIPE_KEY_ENCRYPTION_KEY must be 32 random bytes, base64-encoded (set it with `wix env set`).');
    throw new HttpError(500, 'api.stripeUnavailable');
  }
  encryptionKeyCache = { raw, key: crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']) };
  return encryptionKeyCache.key;
}

async function encryptSecret(plain: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await encryptionKey(), new TextEncoder().encode(plain));
  return `v1:${base64.encode(iv)}:${base64.encode(new Uint8Array(data))}`;
}

async function decryptSecret(stored: string): Promise<string> {
  const [version, iv, data] = stored.split(':');
  if (version !== 'v1' || !iv || !data) throw new Error('Unreadable encrypted Stripe secret');
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: base64.decode(iv) }, await encryptionKey(), base64.decode(data));
  return new TextDecoder().decode(plain);
}

// ---------------------------------------------------------------------------------------------
// The site owner's Stripe platform

/** The app runs on Cloudflare Workers: Stripe must use fetch, and Web Crypto for webhook signatures. */
function stripeClient(secretKey: string): Stripe {
  return new Stripe(secretKey, { httpClient: Stripe.createFetchHttpClient(), maxNetworkRetries: 2, timeout: 20_000 });
}
const cryptoProvider = Stripe.createSubtleCryptoProvider();

export interface StripePlatform { row: DataItem; summary: StripePlatformSummary; stripe: Stripe }

/** Events from sellers' connected accounts: anything that can change their onboarding status. */
const CONNECT_EVENTS = ['account.updated', 'capability.updated', 'account.application.deauthorized'] as const;
/** Events from the owner's own account: Checkout payments, refunds and reversed seller transfers (see commerce-server.ts). */
const PAYMENT_EVENTS = ['checkout.session.completed', 'checkout.session.async_payment_succeeded', 'checkout.session.async_payment_failed', 'checkout.session.expired', 'charge.refunded', 'charge.refund.updated', 'transfer.reversed', 'charge.dispute.created', 'charge.dispute.updated', 'charge.dispute.closed'] as const;
/** Stored with the webhook, so sites registered before an event was added are registered again. */
const WEBHOOK_EVENTS = [...CONNECT_EVENTS, '|', ...PAYMENT_EVENTS].join(',');

export async function platformRow(db: PaymentsDb): Promise<DataItem | null> {
  return (await db.find(COLLECTIONS.paymentSettings))[0] ?? null;
}

const toIso = (value: unknown): string | null => {
  const date = value instanceof Date ? value : typeof value === 'string' ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date.toISOString() : null;
};

export function summarize(row: DataItem | null): StripePlatformSummary {
  if (!row?.encryptedSecretKey) {
    return { configured: false, livemode: false, keyLast4: '', platformAccountId: '', platformName: '', platformCountry: '', webhookActive: false, webhookError: '', connectedAt: null };
  }
  return {
    configured: true,
    livemode: row.livemode === true,
    keyLast4: String(row.keyLast4 ?? ''),
    platformAccountId: String(row.platformAccountId ?? ''),
    platformName: String(row.platformName ?? ''),
    platformCountry: String(row.platformCountry ?? ''),
    webhookActive: Boolean(row.webhookEndpointId && row.encryptedWebhookSecret && row.paymentsWebhookEndpointId && row.encryptedPaymentsWebhookSecret),
    webhookError: String(row.webhookError ?? ''),
    connectedAt: toIso(row.connectedAt),
  };
}

export async function platformFrom(row: DataItem): Promise<StripePlatform> {
  return { row, summary: summarize(row), stripe: stripeClient(await decryptSecret(row.encryptedSecretKey)) };
}

/** What the dashboard may see of the connection: no keys. */
export async function getPlatformSummary(db: PaymentsDb = contextDb): Promise<StripePlatformSummary> {
  return summarize(await platformRow(db));
}

/** The connected platform with a ready Stripe client, or a 409 when the owner hasn't connected Stripe. */
export async function requirePlatform(db: PaymentsDb = contextDb): Promise<StripePlatform> {
  const row = await platformRow(db);
  if (!row?.encryptedSecretKey) throw new HttpError(409, 'api.stripeNotConfigured');
  return platformFrom(row);
}

const stripeMessage = (error: unknown) => (error instanceof Error ? error.message : String(error)).slice(0, 300);

/** Maps a Stripe failure to an error the dashboard or widget can show. */
export function stripeError(error: unknown, fallback: 'api.stripeError' | 'api.stripeOnboardingFailed' | 'api.checkoutFailed' = 'api.stripeError'): HttpError {
  if (error instanceof HttpError) return error;
  console.error('[stripe]', error);
  if (error instanceof Stripe.errors.StripeAuthenticationError) return new HttpError(400, 'api.stripeInvalidKey');
  if (error instanceof Stripe.errors.StripePermissionError) return new HttpError(400, 'api.stripeKeyPermissions');
  // Stripe refused the request itself (unsupported currency or country, a missing setting): say why.
  if (error instanceof Stripe.errors.StripeInvalidRequestError) return new HttpError(400, fallback, { message: stripeMessage(error) });
  return new HttpError(502, fallback, { message: stripeMessage(error) });
}

interface WebhookSetup { url: string; connectId: string; connectSecret: string; paymentsId: string; paymentsSecret: string; error: string }

/**
 * Registers two endpoints on the owner's Stripe account, both at this site's webhook URL: one for
 * connected accounts' events (Connect) and one for the platform's own Checkout events. Stripe
 * only reveals a signing secret when an endpoint is created, so older endpoints for the same URL
 * are replaced. A failure is reported, not thrown: on-demand syncs still keep things current.
 */
async function setUpWebhook(stripe: Stripe, url: string | null, instanceId: string, db: PaymentsDb): Promise<WebhookSetup> {
  const none = { connectId: '', connectSecret: '', paymentsId: '', paymentsSecret: '' };
  if (!url) return { url: '', ...none, error: WEBHOOK_LOCAL_ERROR };
  try {
    for await (const endpoint of stripe.webhookEndpoints.list({ limit: 100 })) {
      if (endpoint.url === url) await stripe.webhookEndpoints.del(endpoint.id);
    }
    const common = { url, api_version: Stripe.API_VERSION, metadata: { wixInstanceId: instanceId } };
    const connect = await stripe.webhookEndpoints.create({ ...common, connect: true, enabled_events: [...CONNECT_EVENTS], description: 'Wix marketplace: seller payout account updates' });
    const payments = await stripe.webhookEndpoints.create({ ...common, enabled_events: [...PAYMENT_EVENTS], description: 'Wix marketplace: checkout payments' });
    if (!connect.secret || !payments.secret) throw new Error('Stripe returned no signing secret for the webhook');
    return { url, connectId: connect.id, connectSecret: connect.secret, paymentsId: payments.id, paymentsSecret: payments.secret, error: '' };
  } catch (error) {
    console.error('[stripe] Unable to register the webhooks', error);
    await auditStripeProblem(db, 'dash.audit.stripe.webhookSetupFailed', url, stripeMessage(error), HOUR_MS);
    return { url, ...none, error: stripeMessage(error) };
  }
}

/** The payment-settings fields for a webhook setup. */
async function webhookFields(hook: WebhookSetup): Promise<Record<string, unknown>> {
  return {
    webhookUrl: hook.url, webhookEvents: WEBHOOK_EVENTS, webhookError: hook.error,
    webhookEndpointId: hook.connectId, encryptedWebhookSecret: hook.connectSecret ? await encryptSecret(hook.connectSecret) : '',
    paymentsWebhookEndpointId: hook.paymentsId, encryptedPaymentsWebhookSecret: hook.paymentsSecret ? await encryptSecret(hook.paymentsSecret) : '',
  };
}

/** Best effort: removes the webhooks a previous connection registered, using that connection's key. */
async function removeWebhook(row: DataItem): Promise<void> {
  const ids = [row.webhookEndpointId, row.paymentsWebhookEndpointId].filter((id): id is string => typeof id === 'string' && Boolean(id));
  if (!ids.length || !row.encryptedSecretKey) return;
  const { stripe } = await platformFrom(row);
  for (const id of ids) {
    try { await stripe.webhookEndpoints.del(id); }
    catch (error) { console.warn('[stripe] Unable to remove a previous webhook endpoint', id, error); }
  }
}

/**
 * Checks the owner's key, registers the webhook and stores the key encrypted. Replacing a key
 * keeps sellers' accounts when it belongs to the same Stripe platform and mode.
 * `webhookUrl` is null when the app isn't reachable from the internet (local development).
 */
export async function connectPlatform(secretKey: string, webhookUrl: string | null, instanceId: string, db: PaymentsDb = contextDb): Promise<StripePlatformSummary> {
  const mode = stripeKeyMode(secretKey);
  if (!mode) throw new HttpError(400, 'api.stripeInvalidKey');
  // Fail before calling Stripe if the app can't store the key.
  await encryptionKey();
  const stripe = stripeClient(secretKey);
  let platform: Stripe.Account;
  try { platform = await stripe.accounts.retrieveCurrent(); } catch (error) { throw stripeError(error); }
  try { await stripe.accounts.list({ limit: 1 }); } catch (error) {
    // Listing connected accounts fails until the owner has signed up for Connect.
    if (error instanceof Stripe.errors.StripeInvalidRequestError) { console.error('[stripe]', error); throw new HttpError(400, 'api.stripeConnectDisabled'); }
    throw stripeError(error);
  }

  const previous = await platformRow(db);
  if (previous) await removeWebhook(previous);
  const hook = await setUpWebhook(stripe, webhookUrl, instanceId, db);
  const fields = {
    encryptedSecretKey: await encryptSecret(secretKey),
    keyLast4: secretKey.slice(-4),
    livemode: mode === 'live',
    platformAccountId: platform.id,
    platformName: platform.settings?.dashboard?.display_name || platform.business_profile?.name || platform.email || platform.id,
    platformCountry: platform.country ?? '',
    ...(await webhookFields(hook)),
    connectedAt: new Date(),
  };
  const row = previous ? await db.set(COLLECTIONS.paymentSettings, previous._id, fields) : await db.insert(COLLECTIONS.paymentSettings, fields);
  return summarize(row);
}

/**
 * Keeps the registered webhook pointing at this app and listening for the events it handles. The
 * URL comes from the address the request reached, which can change when a new app version is
 * released, and a new version can handle more events, so routes the owner or sellers use call this
 * and the endpoints are re-registered on the first visit after a change.
 */
export async function ensureWebhook(webhookUrl: string | null, instanceId: string, db: PaymentsDb = contextDb): Promise<void> {
  if (!webhookUrl) return;
  const row = await platformRow(db);
  if (!row?.encryptedSecretKey || (row.webhookUrl === webhookUrl && row.webhookEvents === WEBHOOK_EVENTS)) return;
  console.info('[stripe] Registering the Stripe webhooks at', webhookUrl);
  const platform = await platformFrom(row);
  await removeWebhook(row);
  const hook = await setUpWebhook(platform.stripe, webhookUrl, instanceId, db);
  await db.set(COLLECTIONS.paymentSettings, row._id, await webhookFields(hook));
}

/** Forgets the owner's key and removes the webhook. Sellers' account records stay for a reconnect. */
export async function disconnectPlatform(db: PaymentsDb = contextDb): Promise<StripePlatformSummary> {
  const row = await platformRow(db);
  if (row) {
    await removeWebhook(row);
    await db.remove(COLLECTIONS.paymentSettings, row._id);
  }
  return summarize(null);
}

// ---------------------------------------------------------------------------------------------
// Sellers' connected accounts

/** How Stripe's view of a connected account maps to what the marketplace shows. */
function deriveStatus(account: Stripe.Account): PayoutStatus {
  if (!account.details_submitted) return 'ONBOARDING';
  if (account.charges_enabled) return 'ACTIVE';
  const requirements = account.requirements;
  const due = (requirements?.currently_due?.length ?? 0) + (requirements?.past_due?.length ?? 0);
  const reason = requirements?.disabled_reason ?? '';
  // Stripe is still checking what the seller sent: nothing for them to do yet.
  const verifying = reason === 'requirements.pending_verification' || reason === 'under_review';
  return due > 0 || (reason && !verifying) ? 'ACTION_REQUIRED' : 'IN_REVIEW';
}

function accountFields(account: Stripe.Account): Record<string, unknown> {
  const requirements = account.requirements;
  return {
    country: account.country ?? '',
    detailsSubmitted: account.details_submitted === true,
    chargesEnabled: account.charges_enabled === true,
    payoutsEnabled: account.payouts_enabled === true,
    requirementsDue: (requirements?.currently_due?.length ?? 0) + (requirements?.past_due?.length ?? 0),
    disabledReason: requirements?.disabled_reason ?? '',
    status: deriveStatus(account),
    lastSyncedAt: new Date(),
  };
}

/** Accounts made under another Stripe platform, or in the other mode (test/live), don't count. */
export const belongsTo = (row: DataItem, summary: StripePlatformSummary) =>
  Boolean(row.accountId) && row.platformAccountId === summary.platformAccountId && (row.livemode === true) === summary.livemode;

async function findSellerRow(memberId: string, summary: StripePlatformSummary, db: PaymentsDb): Promise<DataItem | null> {
  const rows = await db.find(COLLECTIONS.stripeAccounts, { memberId }, 20);
  return rows.find((row) => belongsTo(row, summary)) ?? null;
}

/** Sellers' connected accounts under the current platform, by member ID. */
export async function sellerAccounts(memberIds: string[], summary: StripePlatformSummary, db: PaymentsDb = contextDb): Promise<Map<string, DataItem>> {
  const unique = [...new Set(memberIds.filter(Boolean))];
  const accounts = new Map<string, DataItem>();
  if (!unique.length || !summary.configured) return accounts;
  for (const row of await db.find(COLLECTIONS.stripeAccounts, { memberId: { $in: unique } }, 500)) {
    if (belongsTo(row, summary) && !accounts.has(row.memberId)) accounts.set(row.memberId, row);
  }
  return accounts;
}

const SYNC_MAX_AGE_MS = 60 * 60 * 1000;
const SYNC_MIN_INTERVAL_MS = 5_000;

/** Statuses that aren't ACTIVE may change any minute; ACTIVE ones are re-checked hourly. */
function needsSync(row: DataItem): boolean {
  const syncedAt = toIso(row.lastSyncedAt), age = syncedAt ? Date.now() - Date.parse(syncedAt) : Infinity;
  if (age < SYNC_MIN_INTERVAL_MS) return false;
  return row.status !== 'ACTIVE' || age > SYNC_MAX_AGE_MS;
}

/** Reads the account from Stripe and stores what changed. Keeps the stored row if Stripe can't be reached. */
async function syncSellerRow(platform: StripePlatform, row: DataItem, db: PaymentsDb): Promise<DataItem> {
  try {
    const account = await platform.stripe.accounts.retrieve(row.accountId);
    return await db.set(COLLECTIONS.stripeAccounts, row._id, accountFields(account));
  } catch (error) {
    console.error('[stripe] Unable to sync connected account', row.accountId, error);
    return row;
  }
}

function toAccess(summary: StripePlatformSummary, settings: MarketplaceSettings, row: DataItem | null): PayoutAccess {
  return {
    configured: summary.configured,
    required: summary.configured && settings.requireStripeOnboarding,
    status: row && isPayoutStatus(row.status) ? row.status : 'NOT_STARTED',
    livemode: summary.livemode,
    canOpenDashboard: row?.detailsSubmitted === true,
  };
}

/**
 * A member's payout setup. Reads stored data only unless `sync` is set; then a status that may
 * have changed is refreshed from Stripe first.
 */
export async function getPayoutAccess(memberId: string, options: { settings?: MarketplaceSettings; sync?: boolean } = {}): Promise<PayoutAccess> {
  const [settings, row] = await Promise.all([options.settings ?? getSettings(), platformRow(contextDb)]);
  const summary = summarize(row);
  if (!summary.configured) return toAccess(summary, settings, null);
  let seller = await findSellerRow(memberId, summary, contextDb);
  if (seller && options.sync && needsSync(seller)) {
    try { seller = await syncSellerRow(await platformFrom(row!), seller, contextDb); }
    catch (error) { console.error('[stripe] Unable to read the platform key', error); }
  }
  return toAccess(summary, settings, seller);
}

/** Throws 403 when the marketplace requires Stripe and the member hasn't finished onboarding. */
export async function assertPayoutsReady(memberId: string, settings?: MarketplaceSettings): Promise<void> {
  const access = await getPayoutAccess(memberId, { settings, sync: true });
  if (access.required && access.status !== 'ACTIVE') throw new HttpError(403, 'api.connectStripe');
}

/** The seller's Stripe account country, once they have one. */
export async function getSellerCountry(memberId: string, platform: StripePlatform): Promise<string> {
  return String((await findSellerRow(memberId, platform.summary, contextDb))?.country ?? '');
}

const countryCache = new Map<string, Promise<string[]>>();

/** Countries Stripe supports for the owner's platform, cached per worker. Empty if Stripe can't say. */
export function supportedCountries(platform: StripePlatform): Promise<string[]> {
  const key = `${platform.summary.platformAccountId}:${platform.summary.livemode}`;
  let countries = countryCache.get(key);
  if (!countries) {
    countries = (async () => {
      const codes: string[] = [];
      for await (const spec of platform.stripe.countrySpecs.list({ limit: 100 })) codes.push(spec.id);
      return codes.sort();
    })().catch((error) => { console.error('[stripe] Unable to list supported countries', error); countryCache.delete(key); return []; });
    countryCache.set(key, countries);
  }
  return countries;
}

export interface OnboardingRequest {
  memberId: string; email: string; businessName: string; country: string;
  expectedLivemode?: boolean;
  /** Where Stripe sends the seller when they finish, and when the link has expired. */
  returnUrl: string; refreshUrl: string;
}

/** Creates the seller's Express account on first use, then a single-use Stripe onboarding link. */
export async function startOnboarding(request: OnboardingRequest): Promise<string> {
  const platform = await requirePlatform();
  const { summary, stripe } = platform;
  if (request.expectedLivemode !== undefined && request.expectedLivemode !== summary.livemode) {
    throw new HttpError(409, 'api.stripeModeChanged');
  }
  let row = await findSellerRow(request.memberId, summary, contextDb);
  try {
    if (!row) {
      const country = request.country.toUpperCase();
      const supported = await supportedCountries(platform);
      if (!/^[A-Z]{2}$/.test(country) || (supported.length && !supported.includes(country))) throw new HttpError(400, 'api.stripeCountry');
      const account = await stripe.accounts.create({
        country,
        ...(request.email ? { email: request.email } : {}),
        // Express: Stripe hosts onboarding and the seller's dashboard; the platform covers fees and losses.
        controller: {
          stripe_dashboard: { type: 'express' },
          fees: { payer: 'application' },
          losses: { payments: 'application' },
          requirement_collection: 'stripe',
        },
        capabilities: { card_payments: { requested: true }, transfers: { requested: true } },
        ...(request.businessName ? { business_profile: { name: request.businessName } } : {}),
        metadata: { wixMemberId: request.memberId },
      }, { idempotencyKey: `wix-mkt-acct-${request.memberId}-${country}` });
      row = await contextDb.insert(COLLECTIONS.stripeAccounts, {
        memberId: request.memberId, accountId: account.id, platformAccountId: summary.platformAccountId, livemode: summary.livemode, createdAt: new Date(), ...accountFields(account),
      });
    }
    const link = await stripe.accountLinks.create({
      account: row.accountId, type: 'account_onboarding', return_url: request.returnUrl, refresh_url: request.refreshUrl,
      // Ask for everything Stripe will eventually need now, so sellers aren't interrupted later.
      collection_options: { fields: 'eventually_due' },
    });
    return link.url;
  } catch (error) { throw stripeError(error, 'api.stripeOnboardingFailed'); }
}

/** A single-use link to the seller's Stripe Express dashboard. */
export async function createDashboardLink(memberId: string): Promise<string> {
  const platform = await requirePlatform();
  const row = await findSellerRow(memberId, platform.summary, contextDb);
  if (!row?.detailsSubmitted) throw new HttpError(409, 'api.stripeNotOnboarded');
  try { return (await platform.stripe.accounts.createLoginLink(row.accountId)).url; }
  catch (error) { throw stripeError(error); }
}

const SYNC_ALL_LIMIT = 200;

/** Refreshes every seller's status from Stripe (dashboard "Refresh"). Returns how many were checked. */
export async function syncAllSellers(): Promise<number> {
  const platform = await requirePlatform();
  const rows = (await contextDb.find(COLLECTIONS.stripeAccounts, { platformAccountId: platform.summary.platformAccountId }, SYNC_ALL_LIMIT))
    .filter((row) => belongsTo(row, platform.summary));
  for (let index = 0; index < rows.length; index += 5) {
    await Promise.all(rows.slice(index, index + 5).map((row) => syncSellerRow(platform, row, contextDb)));
  }
  return rows.length;
}

// ---------------------------------------------------------------------------------------------
// Webhook

const HOUR_MS = 60 * 60 * 1000;

/** The audit log labels for webhook problems: message keys, shown in the dashboard's language. */
export type StripeAuditLabel =
  | 'dash.audit.stripe.webhookSetupFailed'
  | 'dash.audit.stripe.webhookRejected'
  | 'dash.audit.stripe.webhookVerifyFailed'
  | 'dash.audit.stripe.webhookEventFailed';

/**
 * Records a Stripe webhook problem in the dashboard's audit log, attributed to Stripe. Stripe
 * retries a failed call for days, so a problem is recorded once per label and reference (the event
 * or the URL), or with `withinMs` once per that period. Never throws: the log is a side channel and
 * must not change how Stripe's call is answered.
 */
export async function auditStripeProblem(db: PaymentsDb, label: StripeAuditLabel, entityId: string, detail: string, withinMs?: number): Promise<void> {
  try {
    const filter: Record<string, unknown> = { label, entityId };
    if (withinMs) filter.createdAt = { $gt: new Date(Date.now() - withinMs) };
    if ((await db.find(COLLECTIONS.auditLog, filter, 1, true)).length) return;
    await db.insert(COLLECTIONS.auditLog, {
      action: label, label, entityType: 'Stripe', entityId: entityId.slice(0, 300),
      actorName: 'Stripe', detail: detail.slice(0, 500), createdAt: new Date(),
    });
  } catch (error) {
    console.error('[stripe] Unable to record a webhook problem in the audit log', error);
  }
}

/**
 * Verifies a Stripe webhook call against the signing secret stored for the site. Returns null when
 * the site has no webhook set up; throws when the signature doesn't match.
 */
export async function verifyWebhook(db: PaymentsDb, payload: string, signature: string): Promise<{ platform: StripePlatform; event: Stripe.Event } | null> {
  const row = await platformRow(db);
  const stored = [row?.encryptedWebhookSecret, row?.encryptedPaymentsWebhookSecret].filter((value): value is string => typeof value === 'string' && Boolean(value));
  if (!row?.encryptedSecretKey || !stored.length) return null;
  // Both endpoints share the URL, so the call is signed with one of the two secrets.
  let lastError: unknown = null;
  for (const encrypted of stored) {
    try {
      const event = await Stripe.webhooks.constructEventAsync(payload, signature, await decryptSecret(encrypted), undefined, cryptoProvider);
      return { platform: await platformFrom(row), event };
    } catch (error) {
      if (!(error instanceof Stripe.errors.StripeSignatureVerificationError)) throw error;
      lastError = error;
    }
  }
  throw lastError;
}

/** Brings stored seller accounts in line with a Connect event. Other events are ignored. */
export async function applyWebhookEvent(platform: StripePlatform, event: Stripe.Event, db: PaymentsDb): Promise<void> {
  if (event.livemode !== platform.summary.livemode) return;
  const rowsFor = async (accountId: string) => (await db.find(COLLECTIONS.stripeAccounts, { accountId }, 20)).filter((row) => belongsTo(row, platform.summary));

  if (event.type === 'account.application.deauthorized') {
    // The seller disconnected their account from the marketplace: they'll need to onboard again.
    if (!event.account) return;
    for (const row of await rowsFor(event.account)) await db.remove(COLLECTIONS.stripeAccounts, row._id);
    return;
  }

  let accountId = '';
  if (event.type === 'account.updated') accountId = event.data.object.id;
  else if (event.type === 'capability.updated') {
    const owner = event.data.object.account;
    accountId = typeof owner === 'string' ? owner : owner.id;
  } else return;

  const rows = await rowsFor(accountId);
  if (!rows.length) return;
  // Events can arrive out of order, so store Stripe's current view rather than the event's snapshot.
  const fields = accountFields(await platform.stripe.accounts.retrieve(accountId));
  for (const row of rows) await db.set(COLLECTIONS.stripeAccounts, row._id, fields);
}
