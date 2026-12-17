/**
 * Members' saved searches, and the alerts they get: a new listing that matches a saved search
 * with alerts on, and a price drop on a listing they saved as a favourite.
 */
import { COLLECTIONS, HttpError, cleanText } from './server';
import type { AppOps, PaymentsDb } from './stripe-server';
import { notifyMember } from './member-updates-server';
import {
  MAX_SAVED_SEARCHES, SAVED_SEARCH_NAME_MAX, cleanSearchParams, hasCriteria, listingMatches,
  type SavedSearchParams, type SavedSearchView,
} from './saved-searches';

/* eslint-disable @typescript-eslint/no-explicit-any -- Wix Data items are schemaless records */
type DataItem = Record<string, any> & { _id: string };

const HOUR_MS = 3_600_000;
/** A saved search emails at most this often; its in-app updates aren't limited. */
const EMAIL_EVERY_HOURS = 6;
/** A listing's price drop alerts its fans at most this often, so repeated edits don't flood them. */
const PRICE_ALERT_EVERY_HOURS = 24;
/** Most saved searches checked against one new listing. */
const ALERT_SCAN_LIMIT = 1000;

const iso = (value: unknown) => (value ? new Date(value as string).toISOString() : null);

const toView = (row: DataItem): SavedSearchView => ({
  _id: row._id, name: String(row.name ?? ''), params: cleanSearchParams(row.params), alerts: row.alerts === true, createdAt: iso(row.createdAt),
});

export async function listSavedSearches(db: PaymentsDb, memberId: string): Promise<SavedSearchView[]> {
  const rows = await db.find(COLLECTIONS.savedSearches, { memberId }, MAX_SAVED_SEARCHES * 2, true);
  return rows.sort((a, b) => new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime()).map(toView);
}

export async function saveSearch(db: PaymentsDb, memberId: string, input: { name?: unknown; params?: Partial<Record<keyof SavedSearchParams, unknown>>; alerts?: unknown }): Promise<SavedSearchView> {
  const params = cleanSearchParams(input.params);
  if (!hasCriteria(params)) throw new HttpError(400, 'api.savedSearchEmpty');
  const name = cleanText(input.name, SAVED_SEARCH_NAME_MAX);
  const rows = await db.find(COLLECTIONS.savedSearches, { memberId }, MAX_SAVED_SEARCHES * 2, true);
  const same = rows.find((row) => JSON.stringify(cleanSearchParams(row.params)) === JSON.stringify(params));
  if (same) return toView(same);
  if (rows.length >= MAX_SAVED_SEARCHES) throw new HttpError(409, 'api.savedSearchLimit', { max: MAX_SAVED_SEARCHES });
  return toView(await db.insert(COLLECTIONS.savedSearches, { memberId, name, params, alerts: input.alerts !== false, lastEmailedAt: null, createdAt: new Date() }));
}

async function ownSearch(db: PaymentsDb, memberId: string, id: string): Promise<DataItem> {
  const row = id ? (await db.find(COLLECTIONS.savedSearches, { _id: id, memberId }, 1, true))[0] : undefined;
  if (!row) throw new HttpError(404, 'api.savedSearchNotFound');
  return row;
}

export async function updateSavedSearch(db: PaymentsDb, memberId: string, id: string, input: { alerts?: unknown; name?: unknown }): Promise<SavedSearchView> {
  const row = await ownSearch(db, memberId, id);
  const fields: Record<string, unknown> = {};
  if (typeof input.alerts === 'boolean') fields.alerts = input.alerts;
  if (input.name !== undefined) fields.name = cleanText(input.name, SAVED_SEARCH_NAME_MAX);
  return toView(Object.keys(fields).length ? await db.set(COLLECTIONS.savedSearches, row._id, fields) : row);
}

export async function removeSavedSearch(db: PaymentsDb, memberId: string, id: string): Promise<void> {
  const row = await ownSearch(db, memberId, id);
  await db.remove(COLLECTIONS.savedSearches, row._id);
}

/**
 * A listing just went live: tells members whose saved searches (with alerts on) it matches. One
 * update per member even if several of their searches match. Best effort.
 */
export async function alertNewListing(ops: AppOps, listing: DataItem): Promise<void> {
  if (listing.status !== 'ACTIVE') return;
  try {
    const searches = await ops.db.find(COLLECTIONS.savedSearches, { alerts: true }, ALERT_SCAN_LIMIT);
    const notified = new Set<string>([String(listing.sellerId ?? '')]);
    const now = Date.now();
    for (const search of searches) {
      const memberId = String(search.memberId ?? '');
      if (!memberId || notified.has(memberId) || !listingMatches(listing, cleanSearchParams(search.params))) continue;
      notified.add(memberId);
      const email = !search.lastEmailedAt || now - new Date(search.lastEmailedAt).getTime() >= EMAIL_EVERY_HOURS * HOUR_MS;
      if (email) await ops.db.set(COLLECTIONS.savedSearches, search._id, { lastEmailedAt: new Date(now) }).catch(() => undefined);
      await notifyMember(ops, memberId, { kind: 'SEARCH_MATCH', listingTitle: String(listing.title ?? ''), search: String(search.name ?? '') }, { listingId: listing._id, email });
    }
  } catch (error) { console.error('[alerts] Unable to check saved searches', listing._id, error); }
}

/** A live listing got cheaper: tells the members who saved it. Best effort. */
export async function alertPriceDrop(ops: AppOps, listing: DataItem, previousPrice: number): Promise<void> {
  const price = Number(listing.price) || 0;
  if (listing.status !== 'ACTIVE' || !(price < previousPrice)) return;
  try {
    const last = listing.priceAlertedAt ? new Date(listing.priceAlertedAt).getTime() : 0;
    if (Date.now() - last < PRICE_ALERT_EVERY_HOURS * HOUR_MS) return;
    await ops.db.set(COLLECTIONS.listings, listing._id, { priceAlertedAt: new Date() });
    const fans = await ops.db.find(COLLECTIONS.favorites, { listingId: listing._id }, 1000);
    const members = new Set(fans.map((fan) => String(fan.memberId ?? '')).filter((id) => id && id !== listing.sellerId));
    for (const memberId of members) {
      await notifyMember(ops, memberId, { kind: 'PRICE_DROP', listingTitle: String(listing.title ?? '') }, {
        listingId: listing._id, email: true, money: { amount: price, currency: String(listing.currency ?? '') },
      });
    }
  } catch (error) { console.error('[alerts] Unable to send price drop alerts', listing._id, error); }
}
