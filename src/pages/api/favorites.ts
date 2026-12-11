import type { APIRoute } from 'astro';
import { COLLECTIONS, PUBLIC_STATUSES, bumpCounter, cleanText, currentMemberId, elevatedGet, elevatedInsert, elevatedQuery, elevatedRemove, handleError, json, publicListing, readJson, apiError } from '../../lib/server';

/** ?expand=1 also returns the saved listings that are still visible. */
export const GET: APIRoute = async ({ url }) => {
  try {
    const memberId = await currentMemberId();
    const result = await elevatedQuery(COLLECTIONS.favorites, { filter: { memberId }, sort: [{ fieldName: '_createdDate', order: 'DESC' }], paging: { limit: 100 } });
    if (url.searchParams.get('expand') !== '1') return json({ favorites: result.items });
    const ids = result.items.map((item) => String(item.listingId)).filter(Boolean);
    const listings = ids.length ? (await elevatedQuery(COLLECTIONS.listings, { filter: { _id: { $in: ids }, status: { $in: PUBLIC_STATUSES } }, paging: { limit: 100 } })).items : [];
    const order = new Map(ids.map((id, index) => [id, index]));
    listings.sort((a, b) => (order.get(a._id) ?? 0) - (order.get(b._id) ?? 0));
    return json({ favorites: result.items, listings: listings.map(publicListing) });
  } catch (error) { return handleError(error); }
};

export const POST: APIRoute = async ({ request }) => {
  try {
    const memberId = await currentMemberId(), listingId = cleanText((await readJson<{ listingId: string }>(request)).listingId, 100);
    if (!listingId) return apiError(400, 'api.listingRequired');
    const existing = await elevatedQuery(COLLECTIONS.favorites, { filter: { memberId, listingId }, paging: { limit: 1 } });
    if (existing.items.length) return json({ favorite: existing.items[0] });
    if (!(await elevatedGet(COLLECTIONS.listings, listingId))) return apiError(404, 'api.listingNotFound');
    const favorite = await elevatedInsert(COLLECTIONS.favorites, { memberId, listingId, createdAt: new Date() });
    await bumpCounter(COLLECTIONS.listings, listingId, 'favoriteCount', 1);
    return json({ favorite }, 201);
  } catch (error) { return handleError(error); }
};

export const DELETE: APIRoute = async ({ request }) => {
  try {
    const memberId = await currentMemberId(), listingId = cleanText((await readJson<{ listingId: string }>(request)).listingId, 100);
    if (!listingId) return apiError(400, 'api.listingRequired');
    const existing = await elevatedQuery(COLLECTIONS.favorites, { filter: { memberId, listingId }, paging: { limit: 1 } });
    const item = existing.items[0];
    if (item?._id) { await elevatedRemove(COLLECTIONS.favorites, item._id); await bumpCounter(COLLECTIONS.listings, listingId, 'favoriteCount', -1); }
    return json({ ok: true });
  } catch (error) { return handleError(error); }
};
