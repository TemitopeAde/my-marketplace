import type { APIRoute } from 'astro';
import { currentMemberId, handleError, json } from '../../../lib/server';
import { sellerListingStats } from '../../../lib/listing-counts';
import { loadDailyStats } from '../../../lib/listing-tracking-server';

const TREND_DAYS = 30;

/**
 * The signed-in member's selling totals across all of their listings, however many there are,
 * plus impressions and clicks for each of the last 30 days.
 */
export const GET: APIRoute = async () => {
  try {
    const sellerId = await currentMemberId();
    const [stats, daily] = await Promise.all([
      sellerListingStats(sellerId),
      loadDailyStats({ sellerId }, TREND_DAYS).catch(() => []),
    ]);
    return json({ stats, daily });
  } catch (error) { return handleError(error); }
};
