import type { APIRoute } from 'astro';
import { assertSiteAdmin, handleError, json } from '../../../lib/server';
import { syncAllSellers } from '../../../lib/stripe-server';

/** Refreshes every seller's payout status from Stripe. Dashboard (Wix user) callers only. */
export const POST: APIRoute = async () => {
  try {
    await assertSiteAdmin();
    return json({ checked: await syncAllSellers() });
  } catch (error) { return handleError(error); }
};
