import { COLLECTIONS } from './collections';
import { elevatedInsert, elevatedQuery, incrementField, patchItem } from './server';

/** Server-only: records listing impressions and clicks reported by site widgets. */

export type TrackingCounts = { impressions: number; clicks: number };
export const MAX_TRACKED_IDS = 100;

export const utcDay = (date = new Date()) => date.toISOString().slice(0, 10);

function increments(counts: TrackingCounts) {
  return [
    ...(counts.impressions ? [incrementField('impressions', counts.impressions)] : []),
    ...(counts.clicks ? [incrementField('clicks', counts.clicks)] : []),
  ];
}

/**
 * Adds to a counter row, creating it on first use. Increments are atomic, so concurrent visitors
 * never overwrite each other; if two requests race to create the row, the loser increments it.
 */
async function incrementOrCreate(collectionId: string, id: string, base: Record<string, unknown>, counts: TrackingCounts) {
  const modifications = increments(counts);
  if (!modifications.length) return;
  try {
    await patchItem(collectionId, id, modifications);
  } catch {
    try {
      await elevatedInsert(collectionId, { _id: id, ...base, impressions: counts.impressions, clicks: counts.clicks });
    } catch {
      await patchItem(collectionId, id, modifications);
    }
  }
}

/**
 * Applies one batch from a visitor. Only active listings count, and a seller browsing their own
 * listings is ignored. Updates each listing's totals plus that day's per-seller and site rows.
 */
export async function recordListingEvents(impressionIds: string[], clickIds: string[], viewerId: string | null): Promise<void> {
  const tally = new Map<string, TrackingCounts>();
  const add = (id: string, key: keyof TrackingCounts) => {
    const entry = tally.get(id) ?? { impressions: 0, clicks: 0 };
    entry[key] += 1;
    tally.set(id, entry);
  };
  impressionIds.forEach((id) => add(id, 'impressions'));
  clickIds.forEach((id) => add(id, 'clicks'));
  if (!tally.size) return;

  const listings = await elevatedQuery(COLLECTIONS.listings, {
    filter: { _id: { $in: [...tally.keys()] }, status: 'ACTIVE' },
    paging: { limit: MAX_TRACKED_IDS },
  });
  const date = utcDay(), bySeller = new Map<string, TrackingCounts>(), site: TrackingCounts = { impressions: 0, clicks: 0 };
  const writes: Promise<unknown>[] = [];
  for (const listing of listings.items) {
    const sellerId = String(listing.sellerId ?? '');
    const counts = tally.get(String(listing._id));
    if (!counts || (viewerId && sellerId === viewerId)) continue;
    writes.push(patchItem(COLLECTIONS.listings, String(listing._id), increments(counts)).catch((error) => console.warn('Unable to count listing stats', error)));
    site.impressions += counts.impressions; site.clicks += counts.clicks;
    if (sellerId) {
      const seller = bySeller.get(sellerId) ?? { impressions: 0, clicks: 0 };
      seller.impressions += counts.impressions; seller.clicks += counts.clicks;
      bySeller.set(sellerId, seller);
    }
  }
  for (const [sellerId, counts] of bySeller) {
    writes.push(incrementOrCreate(COLLECTIONS.listingStatsDaily, `seller-${sellerId}-${date}`, { scope: 'SELLER', sellerId, date }, counts));
  }
  writes.push(incrementOrCreate(COLLECTIONS.listingStatsDaily, `site-${date}`, { scope: 'SITE', date }, site));
  await Promise.all(writes.map((write) => write.catch((error) => console.warn('Unable to record daily listing stats', error))));
}

export type DailyStat = { date: string } & TrackingCounts;

/** The last `days` days of totals for the site or one seller, oldest first, with empty days filled in. */
export async function loadDailyStats(scope: { sellerId: string } | 'SITE', days: number): Promise<DailyStat[]> {
  const dates = Array.from({ length: days }, (_, index) => utcDay(new Date(Date.now() - (days - 1 - index) * 86_400_000)));
  const filter = scope === 'SITE' ? { scope: 'SITE' } : { scope: 'SELLER', sellerId: scope.sellerId };
  const result = await elevatedQuery(COLLECTIONS.listingStatsDaily, { filter: { ...filter, date: { $gte: dates[0] } }, paging: { limit: days } });
  const byDate = new Map(result.items.map((row) => [String(row.date), row]));
  return dates.map((date) => ({ date, impressions: Number(byDate.get(date)?.impressions ?? 0), clicks: Number(byDate.get(date)?.clicks ?? 0) }));
}
