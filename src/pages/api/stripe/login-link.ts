import type { APIRoute } from 'astro';
import { assertMemberActive, currentMemberId, handleError, json } from '../../../lib/server';
import { createDashboardLink } from '../../../lib/stripe-server';

/** A single-use link to the signed-in seller's Stripe Express dashboard (payouts, bank details). */
export const POST: APIRoute = async () => {
  try {
    const memberId = await currentMemberId(); await assertMemberActive(memberId);
    return json({ url: await createDashboardLink(memberId) });
  } catch (error) { return handleError(error); }
};
