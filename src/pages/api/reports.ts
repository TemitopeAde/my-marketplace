import type { APIRoute } from 'astro';
import { COLLECTIONS, cleanText, currentMemberId, elevatedGet, elevatedInsert, elevatedQuery, handleError, json, readJson } from '../../lib/server';
import { reportReasons } from '../../lib/validation';

export const POST: APIRoute = async ({ request }) => {
  try {
    const reporterId = await currentMemberId(), body = await readJson<{ listingId: string; reason: string; description: string }>(request);
    const listingId = cleanText(body.listingId, 100), reason = cleanText(body.reason, 60);
    if (!listingId || !(reportReasons as readonly string[]).includes(reason)) return json({ error: 'Choose a reason for your report' }, 400);
    const listing = await elevatedGet(COLLECTIONS.listings, listingId);
    if (!listing) return json({ error: 'Listing not found' }, 404);
    const duplicate = await elevatedQuery(COLLECTIONS.reports, { filter: { reporterId, listingId, status: 'OPEN' }, paging: { limit: 1 } });
    if (duplicate.items.length) return json({ report: duplicate.items[0] });
    const report = await elevatedInsert(COLLECTIONS.reports, { reporterId, listingId, listingTitle: listing.title ?? '', reason, description: cleanText(body.description, 1000), status: 'OPEN', createdAt: new Date() });
    return json({ report }, 201);
  } catch (error) { return handleError(error); }
};
