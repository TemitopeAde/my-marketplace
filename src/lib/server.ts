import { auth } from '@wix/essentials';
import { items } from '@wix/data';
import { members as membersApi } from '@wix/members';
import { appInstances } from '@wix/app-management';
import { listingInputSchema } from './validation';
import enSite from './i18n/catalog/en/site';
import { createTranslator, type Params, type Translator } from './i18n/core';
import { siteCatalogSource } from './i18n/index';
import { DEFAULT_LOCALE, toLocale, type Locale } from './i18n/locales';
import type { SiteKey } from './i18n/types';

import { COLLECTIONS } from './collections';
import { toPromotionDays } from './promotions';

export { COLLECTIONS };

/**
 * Listing statuses anyone may see. Everything else is visible to its seller only. Sold listings
 * are archived: they leave the feed, seller pages and saved items, and stay in the seller's own
 * Selling list (and in sales counts) until relisted.
 */
export const PUBLIC_STATUSES = ['ACTIVE'];

const english = createTranslator<SiteKey>(DEFAULT_LOCALE, [enSite]);

/**
 * An error for the visitor. The response carries the message key and params, and the widget shows
 * it in the site language (see `api()` in site-client); `message` is the English text, for logs.
 */
export class HttpError extends Error {
  constructor(public status: number, public key: SiteKey, public params?: Params) { super(english.t(key, params)); }
}

/** JSON error response: English text plus the key the browser translates. */
export function apiError(status: number, key: SiteKey, params?: Params, extra?: Record<string, unknown>): Response {
  return json({ error: english.t(key, params), errorKey: key, ...(params ? { errorParams: params } : {}), ...extra }, status);
}

export interface CurrentMember { id: string; name: string; photo: string }

export async function currentMember(): Promise<CurrentMember> {
  const result = await membersApi.getCurrentMember();
  const member = result.member;
  if (!member?._id) throw new Error('AUTH_REQUIRED');
  const name = member.profile?.nickname?.trim() || (await serverTranslator()).t('common.marketplaceMember');
  return { id: member._id, name, photo: member.profile?.photo?.url ?? '' };
}

export async function currentMemberId(): Promise<string> {
  return (await currentMember()).id;
}

export async function assertMemberActive(memberId: string): Promise<void> {
  const profile = await elevatedQuery(COLLECTIONS.profiles, { filter: { memberId }, paging: { limit: 1 } });
  if (profile.items[0]?.suspended === true) throw new HttpError(403, 'api.sellerSuspended');
}

/**
 * Throws 403 unless the caller is a Wix user (a site collaborator in the dashboard). Use before
 * elevated, owner-only work: site members and visitors never get a USER token.
 */
export async function assertSiteAdmin(): Promise<void> {
  const caller = await auth.getTokenInfo();
  if (!caller.active || caller.subjectType !== 'USER') throw new HttpError(403, 'api.adminsOnly');
}

/** Visitors who are not signed in get null instead of an error. */
export async function optionalMemberId(): Promise<string | null> {
  try { return await currentMemberId(); } catch { return null; }
}

export const elevatedQuery = auth.elevate(items.query);
export const elevatedGet = auth.elevate(items.get);
export const elevatedInsert = auth.elevate(items.insert);
export const elevatedUpdate = auth.elevate(items.update);
export const elevatedRemove = auth.elevate(items.remove);
export const elevatedPatch = auth.elevate(items.patch);

export const setField = (fieldPath: string, value: unknown) => ({ fieldPath, action: 'SET_FIELD' as const, value });
export const incrementField = (fieldPath: string, by: number) => ({ fieldPath, action: 'INCREMENT_FIELD' as const, value: by });
type FieldModification = ReturnType<typeof setField> | ReturnType<typeof incrementField>;

/**
 * Partial, server-side update: only the listed fields change, and increments are applied atomically
 * by Wix Data. Use this instead of get-then-update so concurrent writers can't overwrite each other.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Wix Data items are schemaless records
export async function patchItem(collectionId: string, id: string, modifications: FieldModification[], condition?: Record<string, unknown>): Promise<Record<string, any>> {
  return elevatedPatch(collectionId, id, modifications, condition ? { condition } : undefined);
}

/** Sets several fields at once, leaving the item's other fields untouched. */
export function patchFields(collectionId: string, id: string, fields: Record<string, unknown>) {
  return patchItem(collectionId, id, Object.entries(fields).map(([key, value]) => setField(key, value)));
}

export interface MarketplaceSettings {
  requireApproval: boolean; requireSellerApproval: boolean;
  /** Sellers must finish Stripe onboarding before publishing; only enforced while Stripe is connected. */
  requireStripeOnboarding: boolean;
  /** Marketplace commission on items sold through checkout, as a percentage of the item price (0–100). */
  commissionPercent: number;
  /** Currency new listings start with: the admin's choice, else the site's currency. Empty if neither is known. */
  defaultCurrency: string;
  /** The site's own payment currency in Wix (Settings → Language & region). */
  siteCurrency: string;
  /** Language chosen in the dashboard sidebar; drives the dashboard, widgets, editor components and emails. */
  language: Locale;
  /** Paid promotions: sellers pay `promotionPrice` (marketplace currency) to feature a listing for `promotionDays`. */
  promotionsEnabled: boolean; promotionPrice: number; promotionDays: number;
}

/** Promotion length the owner may set, in days. */
export { PROMOTION_DAYS, toPromotionDays } from './promotions';

/** A saved commission: a number from 0 to 100 with at most two decimals; anything else is 0. */
export const toCommissionPercent = (value: unknown): number =>
  (typeof value === 'number' && Number.isFinite(value) ? Math.round(Math.min(Math.max(value, 0), 100) * 100) / 100 : 0);

const isCurrencyCode = (value: unknown): value is string => typeof value === 'string' && /^[A-Z]{3}$/.test(value);
const elevatedGetAppInstance = auth.elevate(appInstances.getAppInstance);
let siteCurrencyLookup: Promise<string> | null = null;

/** The site's payment currency, looked up once per worker; a failed lookup is retried next time. */
export function siteCurrency(): Promise<string> {
  siteCurrencyLookup ??= elevatedGetAppInstance()
    .then(({ site }) => (isCurrencyCode(site?.paymentCurrency) ? site.paymentCurrency : ''))
    .catch((error) => { console.error('Unable to read the site currency', error); return ''; })
    .then((code) => { if (!code) siteCurrencyLookup = null; return code; });
  return siteCurrencyLookup;
}

const LANGUAGE_TTL_MS = 30_000;
let languageCache: { value: Locale; at: number } | null = null;

/**
 * The marketplace language. Cached briefly per worker for server-side text (emails, names);
 * pass `fresh` to read the saved setting now (the /api/language endpoint does).
 */
export async function getLanguage({ fresh = false } = {}): Promise<Locale> {
  if (!fresh && languageCache && Date.now() - languageCache.at < LANGUAGE_TTL_MS) return languageCache.value;
  try {
    const result = await elevatedQuery(COLLECTIONS.settings, { paging: { limit: 1 } });
    languageCache = { value: toLocale(result.items[0]?.language), at: Date.now() };
    console.info('[i18n] Loaded marketplace language setting', languageCache.value);
    return languageCache.value;
  } catch (error) {
    console.error('[i18n] Unable to read the marketplace language setting', error);
    return languageCache?.value ?? DEFAULT_LOCALE;
  }
}

/** Translator for text the backend writes in the marketplace language (emails, default names). */
export async function serverTranslator(): Promise<Translator<SiteKey>> {
  return translatorFor(await getLanguage());
}

/** Translator for a given language, for backend work that knows the site's language itself (webhooks). */
export async function translatorFor(value: unknown): Promise<Translator<SiteKey>> {
  const locale = toLocale(value);
  if (locale === DEFAULT_LOCALE) return english;
  const translated = await siteCatalogSource.load(locale).catch(() => null);
  return createTranslator<SiteKey>(locale, translated ? [translated, enSite] : [enSite]);
}

export async function getSettings(): Promise<MarketplaceSettings> {
  const [result, site] = await Promise.all([elevatedQuery(COLLECTIONS.settings, { paging: { limit: 1 } }), siteCurrency()]);
  const row = result.items[0] ?? {};
  const language = toLocale(row.language);
  languageCache = { value: language, at: Date.now() };
  return {
    requireApproval: row.requireApproval === true,
    // On unless the site admin turned it off; also on for sites created before the setting existed.
    requireSellerApproval: row.requireSellerApproval !== false,
    // On unless turned off: connecting Stripe means sellers must onboard.
    requireStripeOnboarding: row.requireStripeOnboarding !== false,
    commissionPercent: toCommissionPercent(row.commissionPercent),
    defaultCurrency: isCurrencyCode(row.defaultCurrency) ? row.defaultCurrency : site,
    siteCurrency: site,
    language,
    promotionsEnabled: row.promotionsEnabled === true,
    promotionPrice: typeof row.promotionPrice === 'number' && Number.isFinite(row.promotionPrice) && row.promotionPrice > 0 ? row.promotionPrice : 0,
    promotionDays: toPromotionDays(row.promotionDays),
  };
}

/** Atomically adjusts a numeric counter on an item. Counters are informational, so failures are logged, not thrown. */
export async function bumpCounter(collectionId: string, id: string, field: string, delta: number): Promise<void> {
  try { await patchItem(collectionId, id, [incrementField(field, delta)]); }
  catch (error) { console.error(`Unable to update ${field} on ${id}`, error); }
}

/**
 * A listing as the public API returns it: without the checkout hold, which names the buyer who is
 * paying for it and their order.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Wix Data items are schemaless records
export function publicListing<T extends Record<string, any>>(listing: T): Omit<T, 'reservedBy' | 'reservedFor' | 'reservedUntil' | 'soldOrderId' | 'inventoryRevision' | 'inventoryHolds' | 'searchKeys' | 'priceAlertedAt'> {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- dropped on purpose
  const { reservedBy, reservedFor, reservedUntil, soldOrderId, inventoryRevision, inventoryHolds, searchKeys, priceAlertedAt, ...rest } = listing;
  return rest;
}

export function json(data: unknown, status = 200): Response { return Response.json(data, { status }); }
export function handleError(error: unknown): Response {
  if (error instanceof HttpError) return apiError(error.status, error.key, error.params);
  const message = error instanceof Error ? error.message : '';
  if (message === 'AUTH_REQUIRED') return apiError(401, 'api.signIn', undefined, { code: 'AUTH_REQUIRED' });
  console.error(error); return apiError(500, 'api.unexpected');
}
export function cleanText(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().replace(/[<>]/g, '').slice(0, max) : '';
}
/** The first problem with a listing, as a message key, or null when it is valid. */
export function validateListing(input: unknown): SiteKey | null {
  const result = listingInputSchema.safeParse(input);
  if (result.success) return null;
  const message = result.error.issues[0]?.message;
  return message && english.has(message) ? message : 'validation.invalidListing';
}
export async function readJson<T>(request: Request): Promise<Partial<T>> {
  try { return await request.json() as Partial<T>; } catch { throw new HttpError(400, 'api.invalidBody'); }
}

/** Creates or refreshes the public seller profile for the signed-in member. */
export async function ensureProfile(member: CurrentMember): Promise<void> {
  const existing = await elevatedQuery(COLLECTIONS.profiles, { filter: { memberId: member.id }, paging: { limit: 1 } });
  const now = new Date(), profile = existing.items[0];
  if (profile) await patchFields(COLLECTIONS.profiles, profile._id, { displayName: member.name, photo: member.photo || profile.photo || '', lastActiveAt: now });
  else await elevatedInsert(COLLECTIONS.profiles, { memberId: member.id, displayName: member.name, photo: member.photo, bio: '', city: '', memberSince: now, lastActiveAt: now });
}
