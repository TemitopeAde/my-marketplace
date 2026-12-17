import type { APIRoute } from 'astro';
import { apiError, assertSiteAdmin, cleanText, handleError, json, readJson } from '../../../lib/server';
import { adminFulfillmentAction, type OrderActionInput } from '../../../lib/order-actions-server';

/**
 * The site owner sends the Marketplace team's own items from the dashboard:
 * `{ orderId, action, carrier, trackingNumber, trackingUrl }`, action SHIP (with tracking, which can
 * be updated), HANDED_OVER (pickup) or DELIVERED. Returns the order. Dashboard (Wix user) callers only.
 */
export const POST: APIRoute = async ({ request }) => {
  try {
    await assertSiteAdmin();
    const body = await readJson<OrderActionInput & { orderId: string }>(request);
    const { action, carrier, trackingNumber, trackingUrl } = body;
    if (action !== 'SHIP' && action !== 'HANDED_OVER' && action !== 'DELIVERED') return apiError(400, 'api.unknownAction');
    return json({ order: await adminFulfillmentAction(cleanText(body.orderId, 100), { action, carrier, trackingNumber, trackingUrl }) });
  } catch (error) { return handleError(error); }
};
