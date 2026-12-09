import { auth } from '@wix/essentials';
import { items } from '@wix/data';
import { members as membersApi } from '@wix/members';
import { appInstances } from '@wix/app-management';
import { listingInputSchema } from './validation';

import { COLLECTIONS } from './collections';

export { COLLECTIONS };

/**
 * Listing statuses anyone may see. Everything else is visible to its seller only. Sold listings
 * are archived: they leave the feed, seller pages and saved items, and stay in the seller's own
 * Selling list (and in sales counts) until relisted.
 */
export const PUBLIC_STATUSES = ['ACTIVE'];

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export interface CurrentMember { id: string; name: string; photo: string }

export async function currentMember(): Promise<CurrentMember> {
  const result = await membersApi.getCurrentMember();
  const member = result.member;
  if (!member?._id) throw new Error('AUTH_REQUIRED');
  return { id: member._id, name: member.profile?.nickname?.trim() || 'Marketplace member', photo: member.profile?.photo?.url ?? '' };
}

export async function currentMemberId(): Promise<string> {
  return (await currentMember()).id;
}

export async function assertMemberActive(memberId: string): Promise<void> {
  const profile = await elevatedQuery(COLLECTIONS.profiles, { filter: { memberId }, paging: { limit: 1 } });
  if (profile.items[0]?.suspended === true) throw new HttpError(403, 'This seller account is suspended');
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

type FieldModification = { fieldPath: string; action: 'SET_FIELD' | 'INCREMENT_FIELD'; setFieldOptions?: { value: unknown }; incrementFieldOptions?: { value: number } };
export const setField = (fieldPath: string, value: unknown): FieldModification => ({ fieldPath, action: 'SET_FIELD', setFieldOptions: { value } });
export const incrementField = (fieldPath: string, by: number): FieldModification => ({ fieldPath, action: 'INCREMENT_FIELD', incrementFieldOptions: { value: by } });

/**
 * Partial, server-side update: only the listed fields change, and increments are applied atomically
 * by Wix Data. Use this instead of get-then-update so concurrent writers can't overwrite each other.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Wix Data items are schemaless records
export async function patchItem(collectionId: string, id: string, modifications: FieldModification[], condition?: Record<string, unknown>): Promise<Record<string, any>> {
  return elevatedPatch(collectionId, id, modifications as never, condition ? { condition } : undefined);
}

/** Sets several fields at once, leaving the item's other fields untouched. */
export function patchFields(collectionId: string, id: string, fields: Record<string, unknown>) {
  return patchItem(collectionId, id, Object.entries(fields).map(([key, value]) => setField(key, value)));
}

export interface MarketplaceSettings {
  requireApproval: boolean; requireSellerApproval: boolean;
  /** Currency new listings start with: the admin's choice, else the site's currency. Empty if neither is known. */
  defaultCurrency: string;
  /** The site's own payment currency in Wix (Settings → Language & region). */
  siteCurrency: string;
}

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

export async function getSettings(): Promise<MarketplaceSettings> {
  const [result, site] = await Promise.all([elevatedQuery(COLLECTIONS.settings, { paging: { limit: 1 } }), siteCurrency()]);
  const row = result.items[0] ?? {};
  return {
    requireApproval: row.requireApproval === true,
    // On unless the site admin turned it off; also on for sites created before the setting existed.
    requireSellerApproval: row.requireSellerApproval !== false,
    defaultCurrency: isCurrencyCode(row.defaultCurrency) ? row.defaultCurrency : site,
    siteCurrency: site,
  };
}

/** Atomically adjusts a numeric counter on an item. Counters are informational, so failures are logged, not thrown. */
export async function bumpCounter(collectionId: string, id: string, field: string, delta: number): Promise<void> {
  try { await patchItem(collectionId, id, [incrementField(field, delta)]); }
  catch (error) { console.error(`Unable to update ${field} on ${id}`, error); }
}

export function json(data: unknown, status = 200): Response { return Response.json(data, { status }); }
export function handleError(error: unknown): Response {
  if (error instanceof HttpError) return json({ error: error.message }, error.status);
  const message = error instanceof Error ? error.message : 'Unexpected server error';
  if (message === 'AUTH_REQUIRED') return json({ error: 'Sign in to continue', code: 'AUTH_REQUIRED' }, 401);
  console.error(error); return json({ error: 'Unexpected server error' }, 500);
}
export function cleanText(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().replace(/[<>]/g, '').slice(0, max) : '';
}
export function validateListing(input: unknown): string | null {
  const result = listingInputSchema.safeParse(input);
  return result.success ? null : result.error.issues[0]?.message ?? 'Invalid listing';
}
export async function readJson<T>(request: Request): Promise<Partial<T>> {
  try { return await request.json() as Partial<T>; } catch { throw new HttpError(400, 'Invalid request body'); }
}

/** Creates or refreshes the public seller profile for the signed-in member. */
export async function ensureProfile(member: CurrentMember): Promise<void> {
  const existing = await elevatedQuery(COLLECTIONS.profiles, { filter: { memberId: member.id }, paging: { limit: 1 } });
  const now = new Date(), profile = existing.items[0];
  if (profile) await patchFields(COLLECTIONS.profiles, profile._id, { displayName: member.name, photo: member.photo || profile.photo || '', lastActiveAt: now });
  else await elevatedInsert(COLLECTIONS.profiles, { memberId: member.id, displayName: member.name, photo: member.photo, bio: '', city: '', memberSince: now, lastActiveAt: now });
}
