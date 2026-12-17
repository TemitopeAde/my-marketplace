import type { APIRoute } from 'astro';
import { assertMemberActive, cleanText, currentMember, handleError, json, readJson, apiError } from '../../../lib/server';
import { ORDER_ACTIONS, orderAction, type OrderActionInput } from '../../../lib/order-actions-server';

/**
 * Moves an order along, as its buyer or one of its sellers. Body: `{ action, ... }`.
 * Sellers: SHIP { carrier, trackingNumber, trackingUrl }, HANDED_OVER (pickup), DELIVERED,
 * REFUND_ISSUE / DECLINE_ISSUE { issueId, note }. Buyers: RECEIVED { sellerId },
 * OPEN_ISSUE { sellerId, reason, details }, ESCALATE_ISSUE / WITHDRAW_ISSUE { sellerId, issueId }.
 * Returns the order as the caller sees it.
 */
export const PATCH: APIRoute = async ({ params, request }) => {
  try {
    const member = await currentMember(); await assertMemberActive(member.id);
    const body = await readJson<OrderActionInput>(request);
    if (!body.action || !ORDER_ACTIONS.includes(body.action)) return apiError(400, 'api.unknownAction');
    return json({ order: await orderAction(member, cleanText(params.id, 100), body as OrderActionInput) });
  } catch (error) { return handleError(error); }
};
