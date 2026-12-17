import type { APIRoute } from 'astro';
import { assertSiteAdmin, cleanText, handleError, json, readJson, apiError } from '../../../lib/server';
import { adminIssueAction } from '../../../lib/order-actions-server';

/**
 * The site owner settles a buyer's request from the dashboard: `{ orderId, issueId, action, note }`,
 * action REFUND (refund the seller's items, taking their payout back) or CLOSE (with a note).
 * Returns the order. Dashboard (Wix user) callers only.
 */
export const POST: APIRoute = async ({ request }) => {
  try {
    await assertSiteAdmin();
    const body = await readJson<{ orderId: string; issueId: string; action: string; note: string }>(request);
    if (body.action !== 'REFUND' && body.action !== 'CLOSE') return apiError(400, 'api.unknownAction');
    return json({ order: await adminIssueAction(cleanText(body.orderId, 100), cleanText(body.issueId, 100), body.action, body.note) });
  } catch (error) { return handleError(error); }
};
