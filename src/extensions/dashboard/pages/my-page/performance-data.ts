import { items } from '@wix/data';
import { COLLECTIONS } from '@/lib/collections';

/**
 * Impression and click reporting for the site owner. Reads run as the signed-in Wix user, whom
 * the PRIVILEGED stats collections admit. Visitors' events are recorded by /api/track.
 */

export type PerformancePeriod = 7 | 30 | 90;
export type DailyPoint = { date: string; impressions: number; clicks: number };
export type ListingPerformance = { _id: string; title?: string; sellerName?: string; status?: string; impressions: number; clicks: number; views: number };
export type SellerPerformance = { sellerId: string; name: string; impressions: number; clicks: number };
export type PerformanceReport = {
  daily: DailyPoint[];
  allTime: { impressions: number; clicks: number } | null;
  topListings: ListingPerformance[];
  topSellers: SellerPerformance[];
};

const utcDay = (date: Date) => date.toISOString().slice(0, 10);

/** Dates of the period, oldest first, ending today (UTC). */
function periodDates(days: number): string[] {
  return Array.from({ length: days }, (_, index) => utcDay(new Date(Date.now() - (days - 1 - index) * 86_400_000)));
}

type Row = Record<string, unknown>;
const groupKey = (row: Row, field: string) =>
  String(row[field] ?? (typeof row._id === 'object' && row._id ? (row._id as Row)[field] : '') ?? '');

export async function loadPerformance(days: PerformancePeriod, sortBy: 'impressions' | 'clicks'): Promise<PerformanceReport> {
  const dates = periodDates(days), since = dates[0];
  const [siteRows, allTime, topListings, sellerRows] = await Promise.all([
    items.query(COLLECTIONS.listingStatsDaily).eq('scope', 'SITE').ge('date', since).limit(days).find(),
    items.aggregate(COLLECTIONS.listings).sum('impressions', 'impressions').sum('clicks', 'clicks').run()
      .then((result: { items: unknown[] }) => {
        const row = (result.items[0] ?? {}) as Row;
        return { impressions: Number(row.impressions ?? 0), clicks: Number(row.clicks ?? 0) };
      })
      .catch(() => null),
    items.query(COLLECTIONS.listings).gt(sortBy, 0).descending(sortBy).limit(10).find(),
    items.aggregate(COLLECTIONS.listingStatsDaily)
      .filter(items.filter().eq('scope', 'SELLER').ge('date', since))
      .group('sellerId').sum('impressions', 'impressions').sum('clicks', 'clicks')
      .descending(sortBy).limit(10).run()
      .then((result: { items: unknown[] }) => result.items as Row[])
      .catch(() => [] as Row[]),
  ]);

  const byDate = new Map((siteRows.items as Row[]).map((row) => [String(row.date), row]));
  const sellerIds = (sellerRows as Row[]).map((row) => groupKey(row, 'sellerId')).filter(Boolean);
  const profiles = sellerIds.length ? (await items.query(COLLECTIONS.profiles).hasSome('memberId', sellerIds).limit(sellerIds.length).find()).items as Row[] : [];
  const profileName = new Map(profiles.map((profile) => [String(profile.memberId), String(profile.displayName ?? '')]));

  return {
    daily: dates.map((date) => ({ date, impressions: Number(byDate.get(date)?.impressions ?? 0), clicks: Number(byDate.get(date)?.clicks ?? 0) })),
    allTime,
    topListings: (topListings.items as Row[]).map((listing) => ({
      _id: String(listing._id), title: listing.title as string | undefined, sellerName: listing.sellerName as string | undefined,
      status: listing.status as string | undefined, impressions: Number(listing.impressions ?? 0), clicks: Number(listing.clicks ?? 0), views: Number(listing.views ?? 0),
    })),
    topSellers: (sellerRows as Row[]).map((row) => {
      const sellerId = groupKey(row, 'sellerId');
      return { sellerId, name: profileName.get(sellerId) || 'Member', impressions: Number(row.impressions ?? 0), clicks: Number(row.clicks ?? 0) };
    }),
  };
}

export const clickRate = (clicks: number, impressions: number) => (impressions ? `${((clicks / impressions) * 100).toFixed(1)}%` : '—');
