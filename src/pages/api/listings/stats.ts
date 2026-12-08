import type { APIRoute } from 'astro';
import { currentMemberId, handleError, json } from '../../../lib/server';
import { sellerListingStats } from '../../../lib/listing-counts';

/** The signed-in member's selling totals across all of their listings, however many there are. */
export const GET: APIRoute = async () => {
  try {
    return json({ stats: await sellerListingStats(await currentMemberId()) });
  } catch (error) { return handleError(error); }
};
