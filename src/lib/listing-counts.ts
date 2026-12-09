import { items } from '@wix/data';
import { COLLECTIONS } from './collections';
import { elevatedQuery } from './server';

/** Server-only: counts and totals over listings, computed by the database rather than a capped page. */

/** Number of listings matching a filter, without loading them. */
export async function countListings(filter: Record<string, unknown>): Promise<number> {
  const result = await elevatedQuery(COLLECTIONS.listings, { filter, paging: { limit: 1 } }, { returnTotalCount: true });
  return result.pagingMetadata?.total ?? result.items.length;
}

export type SellerListingStats = { total: number; active: number; sold: number; pending: number; views: number; saves: number; chats: number; impressions: number; clicks: number };

/** Every listing of one seller, any status, summarised. Listings are publicly readable, so no elevation is needed. */
export async function sellerListingStats(sellerId: string): Promise<SellerListingStats> {
  const bySeller = () => items.filter().eq('sellerId', sellerId);
  const [groups, sums] = await Promise.all([
    items.aggregate(COLLECTIONS.listings).filter(bySeller()).group('status').count().run(),
    items.aggregate(COLLECTIONS.listings).filter(bySeller()).sum('views', 'views').sum('favoriteCount', 'saves').sum('messageCount', 'chats').sum('impressions', 'impressions').sum('clicks', 'clicks').run(),
  ]);
  const byStatus: Record<string, number> = {};
  for (const row of groups.items as Record<string, unknown>[]) {
    const key = typeof row._id === 'object' && row._id ? (row._id as Record<string, unknown>).status : undefined;
    const status = String(row.status ?? key ?? 'DRAFT');
    byStatus[status] = (byStatus[status] ?? 0) + Number(row.count ?? 0);
  }
  const totals = (sums.items[0] ?? {}) as Record<string, unknown>;
  return {
    total: Object.values(byStatus).reduce((sum, count) => sum + count, 0),
    active: byStatus.ACTIVE ?? 0, sold: byStatus.SOLD ?? 0, pending: byStatus.PENDING ?? 0,
    views: Number(totals.views ?? 0), saves: Number(totals.saves ?? 0), chats: Number(totals.chats ?? 0),
    impressions: Number(totals.impressions ?? 0), clicks: Number(totals.clicks ?? 0),
  };
}
