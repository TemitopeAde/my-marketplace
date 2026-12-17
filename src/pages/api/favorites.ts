import type { APIRoute } from 'astro';
import { COLLECTIONS, PUBLIC_STATUSES, bumpCounter, cleanText, currentMemberId, elevatedGet, elevatedInsert, elevatedQuery, elevatedRemove, handleError, json, patchFields, publicListing, readJson, apiError } from '../../lib/server';

const PAGE_SIZE = 100;

function savedPage(memberId: string, offset: number, limit: number, listingId?: string) {
  return elevatedQuery(COLLECTIONS.favorites, {
    filter: listingId ? { memberId, listingId } : { memberId },
    sort: [{ fieldName: '_createdDate', order: 'DESC' }, { fieldName: '_id', order: 'ASC' }],
    paging: { limit, offset },
  }, { consistentRead: true });
}

async function savedRows(memberId: string, listingId?: string) {
  const page = (offset: number) => savedPage(memberId, offset, PAGE_SIZE, listingId);
  const rows = (await page(0)).items;
  while (rows.length && rows.length % PAGE_SIZE === 0) {
    const next = await page(rows.length);
    if (!next.items.length) break;
    rows.push(...next.items);
  }
  return rows;
}

/** Expand saved IDs into visible listings, keeping the newest save first. */
export const GET: APIRoute = async ({ url }) => {
  try {
    const memberId = await currentMemberId();
    const limit = Math.min(99, Math.max(0, Math.trunc(Number(url.searchParams.get('limit'))) || 0));
    const start = Math.max(0, Math.trunc(Number(url.searchParams.get('offset'))) || 0);
    const page = limit ? await savedPage(memberId, start, limit + 1) : null;
    const rows = page ? page.items.slice(0, limit) : await savedRows(memberId);
    const seen = new Set<string>();
    const favorites = rows.filter(({ listingId }) => {
      if (!listingId || seen.has(listingId)) return false;
      seen.add(listingId);
      return true;
    });
    const response = (body: unknown) => Response.json(body, { headers: { 'Cache-Control': 'private, no-store' } });
    // Only heart controls need the compact response. Default to details if a proxy drops the query.
    if (url.searchParams.get('expand') === '0') return response({ favorites: favorites.map(({ listingId }) => ({ listingId })) });
    const listings = [];
    for (let offset = 0; offset < favorites.length; offset += PAGE_SIZE) {
      const ids = favorites.slice(offset, offset + PAGE_SIZE).map((row) => String(row.listingId));
      const result = await elevatedQuery(COLLECTIONS.listings, {
        filter: { _id: { $in: ids }, status: { $in: PUBLIC_STATUSES } }, paging: { limit: PAGE_SIZE },
      }, { consistentRead: true });
      const byId = new Map(result.items.map((listing) => [listing._id, listing]));
      for (const id of ids) {
        const listing = byId.get(id);
        if (listing) listings.push(publicListing(listing));
      }
    }
    // Advance past hidden or duplicate rows too, even when a page has no visible items.
    if (page) return response({ listings, hasMore: page.items.length > limit, nextOffset: start + rows.length });
    // Never expose a saved snapshot after the listing becomes unavailable.
    const current = new Map(listings.map((listing) => [listing._id, listing]));
    return response({ favorites: favorites.map((row) => ({ ...row, listing: current.get(row.listingId) ?? null })), listings });
  } catch (error) { return handleError(error); }
};

export const POST: APIRoute = async ({ request }) => {
  try {
    const memberId = await currentMemberId(), listingId = cleanText((await readJson<{ listingId: string }>(request)).listingId, 100);
    if (!listingId) return apiError(400, 'api.listingRequired');
    const [item, existing] = await Promise.all([
      elevatedGet(COLLECTIONS.listings, listingId, { consistentRead: true }),
      elevatedQuery(COLLECTIONS.favorites, { filter: { memberId, listingId }, paging: { limit: 1 } }, { consistentRead: true }),
    ]);
    if (!item || !PUBLIC_STATUSES.includes(item.status)) return apiError(404, 'api.listingNotFound');
    const listing = publicListing(item);
    const saved = existing.items[0];
    if (saved) {
      if (!saved.listing && saved._id) await patchFields(COLLECTIONS.favorites, saved._id, { listing });
      return json({ favorite: { ...saved, listing } });
    }
    const favorite = await elevatedInsert(COLLECTIONS.favorites, { memberId, listingId, listing, createdAt: new Date() });
    await bumpCounter(COLLECTIONS.listings, listingId, 'favoriteCount', 1);
    return json({ favorite: { ...favorite, listing } }, 201);
  } catch (error) { return handleError(error); }
};

export const DELETE: APIRoute = async ({ request }) => {
  try {
    const memberId = await currentMemberId(), listingId = cleanText((await readJson<{ listingId: string }>(request)).listingId, 100);
    if (!listingId) return apiError(400, 'api.listingRequired');
    const existing = await savedRows(memberId, listingId);
    for (const item of existing) {
      if (item._id) await elevatedRemove(COLLECTIONS.favorites, item._id);
    }
    if (existing.length) await bumpCounter(COLLECTIONS.listings, listingId, 'favoriteCount', -existing.length);
    return json({ ok: true, listingId });
  } catch (error) { return handleError(error); }
};
