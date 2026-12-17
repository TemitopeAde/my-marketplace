import type { APIRoute } from 'astro';
import { COLLECTIONS, assertSiteAdmin, cleanText, elevatedGet, elevatedQuery, handleError, json, readJson, apiError } from '../../../lib/server';
import { contextOps } from '../../../lib/stripe-server';
import { runInBackground } from '../../../backend/run-in-background';
import { listingSearchKeys } from '../../../lib/search-index';
import { alertNewListing } from '../../../lib/saved-searches-server';

const INDEX_BATCH = 100;

/* eslint-disable @typescript-eslint/no-explicit-any -- Wix Data items are schemaless records */
type Row = Record<string, any> & { _id: string };

/**
 * Listing upkeep the dashboard triggers. Dashboard (Wix user) callers only.
 * `{ action: 'INDEX', offset }`: adds search keys to a batch of listings that have none; call
 * again with `nextOffset` until `done`.
 * `{ action: 'PUBLISHED', listingId }`: the owner approved a listing; alerts matching saved searches.
 */
export const POST: APIRoute = async ({ request }) => {
  try {
    await assertSiteAdmin();
    const body = await readJson<{ action: string; offset: number; listingId: string }>(request);
    if (body.action === 'INDEX') {
      const offset = Math.max(Number(body.offset) || 0, 0);
      const result = await elevatedQuery(COLLECTIONS.listings, { sort: [{ fieldName: '_createdDate', order: 'ASC' }], paging: { limit: INDEX_BATCH, offset } });
      const missing = (result.items as Row[]).filter((row) => !Array.isArray(row.searchKeys) || !row.searchKeys.length);
      for (const row of missing) await contextOps.db.set(COLLECTIONS.listings, row._id, { searchKeys: listingSearchKeys(row) });
      return json({ updated: missing.length, nextOffset: offset + result.items.length, done: result.items.length < INDEX_BATCH });
    }
    if (body.action === 'PUBLISHED') {
      const listing = await elevatedGet(COLLECTIONS.listings, cleanText(body.listingId, 100)).catch(() => null) as Row | null;
      if (!listing) return apiError(404, 'api.listingNotFound');
      runInBackground('Alert saved searches', () => alertNewListing(contextOps, listing));
      return json({ ok: true });
    }
    return apiError(400, 'api.unknownAction');
  } catch (error) { return handleError(error); }
};
