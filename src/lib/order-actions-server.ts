/**
 * What happens to a paid order: each seller ships their items (or hands them over at pickup), the
 * buyer confirms they arrived, and the buyer can ask a seller for a refund. The seller refunds or
 * declines; the buyer can then ask the marketplace to step in, and the site owner refunds or
 * closes the request from the dashboard.
 *
 * A refund goes back to the buyer from the site owner's Stripe account. When a seller approves it,
 * their share is first taken back from their payout (a transfer reversal), so the owner only gives
 * up the commission. If that reversal fails, nothing is refunded and the seller is told why; the
 * owner can still refund from the dashboard, which reports the failed reversal.
 */
import { COLLECTIONS, HttpError, cleanText, serverTranslator, type CurrentMember } from './server';
import { contextDb, contextOps, requirePlatform } from './stripe-server';
import { toView } from './commerce-server';
import { notifyMember } from './member-updates-server';
import { emailSiteOwner } from './owner-email-server';
import { runInBackground } from '../backend/run-in-background';
import { inventoryFieldMatch } from './inventory';
import {
  ISSUE_ESCALATE_AFTER_DAYS, ISSUE_REASONS, ISSUE_WINDOW_DAYS, MARKETPLACE_SELLER_ID, OPEN_ISSUE_STATUSES, fromMinorUnits, orderNeedsAttention, sellerItems, toMinorUnits,
  type Fulfillment, type IssueReason, type OrderIssue, type OrderItem, type OrderPayout, type OrderStatus, type OrderView,
} from './commerce';

/* eslint-disable @typescript-eslint/no-explicit-any -- Wix Data items are schemaless records */
type DataItem = Record<string, any> & { _id: string };

export type OrderAction = 'SHIP' | 'HANDED_OVER' | 'DELIVERED' | 'RECEIVED' | 'OPEN_ISSUE' | 'REFUND_ISSUE' | 'DECLINE_ISSUE' | 'ESCALATE_ISSUE' | 'WITHDRAW_ISSUE';
export const ORDER_ACTIONS: OrderAction[] = ['SHIP', 'HANDED_OVER', 'DELIVERED', 'RECEIVED', 'OPEN_ISSUE', 'REFUND_ISSUE', 'DECLINE_ISSUE', 'ESCALATE_ISSUE', 'WITHDRAW_ISSUE'];
export interface OrderActionInput {
  action: OrderAction; sellerId?: string; issueId?: string;
  carrier?: string; trackingNumber?: string; trackingUrl?: string;
  reason?: string; details?: string; note?: string;
}

const DAY_MS = 86_400_000;
const nowIso = () => new Date().toISOString();
const time = (value: unknown) => (value ? new Date(value as string).getTime() || 0 : 0);
const fulfillmentsOf = (order: DataItem): Fulfillment[] => (order.fulfillments as Fulfillment[] | undefined) ?? [];
const issuesOf = (order: DataItem): OrderIssue[] => (order.issues as OrderIssue[] | undefined) ?? [];
const itemsOf = (order: DataItem): OrderItem[] => (order.items as OrderItem[] | undefined) ?? [];
const isSettled = (order: DataItem) => order.status === 'PAID' || order.status === 'REFUNDED';
const titlesOf = (items: OrderItem[]) => items.map((item) => item.title).filter(Boolean).join(', ');

async function readOrder(orderId: string): Promise<DataItem> {
  const order = orderId ? (await contextDb.find(COLLECTIONS.orders, { _id: orderId }, 1, true))[0] : undefined;
  if (!order) throw new HttpError(404, 'api.orderNotFound');
  return order;
}

/**
 * Reads the order, lets `decide` compute the changed fields (or throw), and saves them only if no
 * one else changed the order meanwhile; otherwise it reads again and retries.
 */
async function mutateOrder(orderId: string, decide: (order: DataItem) => Record<string, unknown>): Promise<DataItem> {
  for (let attempt = 0; attempt < 6; attempt++) {
    const order = await readOrder(orderId);
    const fields = decide(order), revision = crypto.randomUUID();
    try {
      const saved = await contextDb.set(COLLECTIONS.orders, order._id, { ...fields, revision }, { revision: inventoryFieldMatch(order.revision) });
      if (saved?.revision === revision) return saved;
    } catch (error) {
      const current = await readOrder(orderId);
      if (current.revision === revision) return current;
      if ((current.revision ?? null) === (order.revision ?? null)) throw error;
    }
  }
  throw new HttpError(409, 'api.orderChanged');
}

const unavailable = () => new HttpError(409, 'api.orderActionUnavailable');

function findIssue(order: DataItem, issueId: unknown): OrderIssue {
  const issue = issuesOf(order).find((entry) => entry.id === issueId);
  if (!issue) throw new HttpError(404, 'api.orderActionUnavailable');
  return issue;
}

const withIssue = (order: DataItem, issue: OrderIssue, changes: Partial<OrderIssue>) => {
  const issues = issuesOf(order).map((entry) => (entry.id === issue.id ? { ...entry, ...changes, updatedAt: nowIso() } : entry));
  return { issues, needsAttention: orderNeedsAttention({ ...order, issues }) };
};

const withFulfillment = (order: DataItem, sellerId: string, next: Fulfillment) => {
  const fulfillments = [...fulfillmentsOf(order).filter((entry) => entry.sellerId !== sellerId), next];
  return { fulfillments, needsAttention: orderNeedsAttention({ ...order, fulfillments }) };
};

type FulfillmentAction = 'SHIP' | 'HANDED_OVER' | 'DELIVERED';

/**
 * A seller's items shipped (with tracking, which can be updated), handed over at pickup, or
 * delivered: the order's new fields, and the buyer's notice when it is first shipped.
 */
function fulfillmentChange(order: DataItem, sellerId: string, input: OrderActionInput & { action: FulfillmentAction }, now: string): { fields: Record<string, unknown>; notify: (() => Promise<void>) | null } {
  const items = sellerItems(itemsOf(order), sellerId), open = items.filter((item) => !item.refunded);
  if (!items.length) throw unavailable();
  const current = fulfillmentsOf(order).find((entry) => entry.sellerId === sellerId);
  switch (input.action) {
    case 'SHIP': {
      if (!open.some((item) => item.delivery === 'SHIPPING') || current?.status === 'DELIVERED') throw unavailable();
      const next: Fulfillment = {
        sellerId, status: 'SHIPPED', carrier: cleanText(input.carrier, 60), trackingNumber: cleanText(input.trackingNumber, 100), trackingUrl: cleanTrackingUrl(input.trackingUrl),
        shippedAt: current?.shippedAt ?? now, deliveredAt: null, confirmedBy: '',
      };
      const notify = current ? null : () => notifyMember(contextOps, order.buyerId, { kind: 'ORDER_SHIPPED', listingTitle: titlesOf(open), reason: [next.carrier, next.trackingNumber].filter(Boolean).join(' ') }, { email: true });
      return { fields: withFulfillment(order, sellerId, next), notify };
    }
    case 'HANDED_OVER':
      if (!open.length || open.some((item) => item.delivery === 'SHIPPING') || current?.status === 'DELIVERED') throw unavailable();
      return { fields: withFulfillment(order, sellerId, { sellerId, status: 'DELIVERED', carrier: '', trackingNumber: '', trackingUrl: '', shippedAt: null, deliveredAt: now, confirmedBy: 'SELLER' }), notify: null };
    case 'DELIVERED':
      if (current?.status !== 'SHIPPED') throw unavailable();
      return { fields: withFulfillment(order, sellerId, { ...current, status: 'DELIVERED', deliveredAt: now, confirmedBy: 'SELLER' }), notify: null };
  }
}

function cleanTrackingUrl(value: unknown): string {
  const url = cleanText(value, 500);
  if (!url) return '';
  try { if (new URL(url).protocol === 'https:') return url; } catch { /* reported below */ }
  throw new HttpError(400, 'api.trackingUrl');
}

/** Applies a buyer's or seller's action to their order and returns the order as they see it. */
export async function orderAction(member: CurrentMember, orderId: string, input: OrderActionInput): Promise<OrderView> {
  const before = await readOrder(orderId);
  const isBuyer = before.buyerId === member.id, isSeller = ((before.sellerIds as string[] | undefined) ?? []).includes(member.id);
  if (!isBuyer && !isSeller) throw new HttpError(404, 'api.orderNotFound');
  if (!isSettled(before)) throw unavailable();
  const role = ['SHIP', 'HANDED_OVER', 'DELIVERED', 'REFUND_ISSUE', 'DECLINE_ISSUE'].includes(input.action) ? 'SELLER' : 'BUYER';
  if ((role === 'SELLER' && !isSeller) || (role === 'BUYER' && !isBuyer)) throw unavailable();
  const sellerId = role === 'SELLER' ? member.id : cleanText(input.sellerId, 100);

  if (input.action === 'REFUND_ISSUE') {
    const issue = findIssue(before, input.issueId);
    if (issue.sellerId !== member.id || !OPEN_ISSUE_STATUSES.includes(issue.status)) throw unavailable();
    return toView(await refundIssue(before, issue, 'SELLER'), member.id, 'SELLER');
  }

  const now = nowIso();
  let notify: (() => Promise<void>) | null = null;
  const saved = await mutateOrder(before._id, (order) => {
    const items = sellerItems(itemsOf(order), sellerId), open = items.filter((item) => !item.refunded);
    if (!items.length) throw unavailable();
    const current = fulfillmentsOf(order).find((entry) => entry.sellerId === sellerId);
    switch (input.action) {
      case 'SHIP':
      case 'HANDED_OVER':
      case 'DELIVERED': {
        const change = fulfillmentChange(order, sellerId, { ...input, action: input.action }, now);
        notify = change.notify;
        return change.fields;
      }
      case 'RECEIVED':
        if (!open.length || current?.status === 'DELIVERED') throw unavailable();
        notify = () => notifyMember(contextOps, sellerId, { kind: 'ORDER_RECEIVED', listingTitle: titlesOf(open) });
        return withFulfillment(order, sellerId, {
          sellerId, status: 'DELIVERED', carrier: current?.carrier ?? '', trackingNumber: current?.trackingNumber ?? '', trackingUrl: current?.trackingUrl ?? '',
          shippedAt: current?.shippedAt ?? null, deliveredAt: now, confirmedBy: 'BUYER',
        });
      case 'OPEN_ISSUE': {
        const reason = input.reason as IssueReason, details = cleanText(input.details, 1000);
        if (!ISSUE_REASONS.includes(reason)) throw new HttpError(400, 'api.issueReason');
        if (!details) throw new HttpError(400, 'api.issueDetails');
        if (!open.length || Date.now() - time(order.paidAt) > ISSUE_WINDOW_DAYS * DAY_MS) throw unavailable();
        if (issuesOf(order).some((issue) => issue.sellerId === sellerId && issue.status !== 'CLOSED')) throw new HttpError(409, 'api.issueOpen');
        const issue: OrderIssue = { id: crypto.randomUUID(), sellerId, reason, details, status: 'OPEN', sellerNote: '', adminNote: '', refundAmount: 0, createdAt: now, updatedAt: now, error: '' };
        notify = () => notifyMember(contextOps, sellerId, { kind: 'ISSUE_OPENED', listingTitle: titlesOf(open) }, { email: true });
        const issues = [...issuesOf(order), issue];
        return { issues, needsAttention: orderNeedsAttention({ ...order, issues }) };
      }
      case 'DECLINE_ISSUE': {
        const issue = findIssue(order, input.issueId), note = cleanText(input.note, 500);
        if (issue.sellerId !== sellerId || issue.status !== 'OPEN') throw unavailable();
        if (!note) throw new HttpError(400, 'api.declineNote');
        notify = () => notifyMember(contextOps, order.buyerId, { kind: 'ISSUE_DECLINED', listingTitle: titlesOf(items) }, { email: true });
        return withIssue(order, issue, { status: 'DECLINED', sellerNote: note });
      }
      case 'ESCALATE_ISSUE': {
        const issue = findIssue(order, input.issueId);
        const waited = issue.status === 'OPEN' && Date.now() - time(issue.createdAt) >= ISSUE_ESCALATE_AFTER_DAYS * DAY_MS;
        if (issue.sellerId !== sellerId || (issue.status !== 'DECLINED' && !waited)) throw unavailable();
        notify = async () => {
          await notifyMember(contextOps, sellerId, { kind: 'ISSUE_ESCALATED', listingTitle: titlesOf(items) });
          await emailOwnerAboutEscalation(order, issue, items);
        };
        return withIssue(order, issue, { status: 'ESCALATED' });
      }
      case 'WITHDRAW_ISSUE': {
        const issue = findIssue(order, input.issueId);
        if (issue.sellerId !== sellerId || !OPEN_ISSUE_STATUSES.includes(issue.status)) throw unavailable();
        notify = () => notifyMember(contextOps, sellerId, { kind: 'ISSUE_CLOSED', listingTitle: titlesOf(items) });
        return withIssue(order, issue, { status: 'CLOSED' });
      }
      default:
        throw new HttpError(400, 'api.unknownAction');
    }
  });
  const send = notify as (() => Promise<void>) | null;
  if (send) runInBackground('Notify about an order update', send);
  return toView(saved, member.id, role);
}

async function emailOwnerAboutEscalation(order: DataItem, issue: OrderIssue, items: OrderItem[]): Promise<void> {
  const { t } = await serverTranslator();
  await emailSiteOwner({
    kind: 'ISSUE_ESCALATED',
    tone: 'warning',
    subject: t('ownerEmail.escalatedSubject', { number: String(order.number ?? '') }),
    heading: t('ownerEmail.escalatedHeading'),
    rows: [
      [t('ownerEmail.order'), String(order.number ?? '')],
      [t('ownerEmail.buyer'), String(order.buyerName ?? '')],
      [t('ownerEmail.seller'), items[0]?.sellerName ?? ''],
      [t('ownerEmail.items'), titlesOf(items)],
      [t('ownerEmail.problem'), t(`issue.reason.${issue.reason}`)],
      [t('ownerEmail.details'), issue.details],
      [t('ownerEmail.sellerNote'), issue.sellerNote],
      [t('ownerEmail.nextStep'), t('ownerEmail.nextStepIssue')],
    ],
  });
}

/**
 * Refunds the seller's items in a request (what's left of them on the payment). `SELLER`: their
 * payout share is taken back first and must succeed. `ADMIN`: the refund goes ahead even if the
 * reversal fails, and the failure is recorded on the request.
 */
async function refundIssue(order: DataItem, issue: OrderIssue, by: 'SELLER' | 'ADMIN'): Promise<DataItem> {
  const platform = await requirePlatform();
  const currency = String(order.currency ?? '');
  const items = sellerItems(itemsOf(order), issue.sellerId).filter((item) => !item.refunded);
  const grossMinor = items.reduce((total, item) => total + toMinorUnits(item.price, currency) + toMinorUnits(item.shippingFee, currency), 0);
  if (!order.chargeId || grossMinor <= 0) throw new HttpError(409, 'api.nothingToRefund');
  const charge = await platform.stripe.charges.retrieve(String(order.chargeId));
  if (charge.disputed) throw new HttpError(409, 'api.orderDisputed');
  // A request already refunded (say the order failed to save afterwards) is found, not refunded twice.
  const madeFor = (metadata: Record<string, string> | null | undefined) => metadata?.issueId === issue.id;
  let existing: { amount: number } | undefined;
  for await (const refund of platform.stripe.refunds.list({ charge: charge.id, limit: 100 })) {
    if (madeFor(refund.metadata) && refund.status !== 'failed' && refund.status !== 'canceled') { existing = refund; break; }
  }
  const refundMinor = existing?.amount ?? Math.min(grossMinor, charge.amount - charge.amount_refunded);
  if (refundMinor <= 0) throw new HttpError(409, 'api.nothingToRefund');

  let reversalError = '';
  const payout = ((order.payouts as OrderPayout[] | undefined) ?? []).find((entry) => entry.sellerId === issue.sellerId && entry.status === 'PAID' && entry.transferId);
  if (payout && !existing) {
    const netMinor = items.reduce((total, item) => total + toMinorUnits(item.price, currency) + toMinorUnits(item.shippingFee, currency) - toMinorUnits(item.commission, currency), 0);
    const reverseMinor = Math.max(0, Math.min(toMinorUnits(payout.amount, currency), Math.round(netMinor * refundMinor / grossMinor)));
    try {
      let reversed = false;
      for await (const reversal of platform.stripe.transfers.listReversals(payout.transferId, { limit: 100 })) if (madeFor(reversal.metadata)) { reversed = true; break; }
      if (!reversed && reverseMinor > 0) {
        await platform.stripe.transfers.createReversal(payout.transferId, { amount: reverseMinor, metadata: { orderId: order._id, issueId: issue.id } }, { idempotencyKey: `wix-mkt-issue-reversal-${order._id}-${issue.id}` });
      }
    } catch (error) {
      console.error('[orders] Unable to take back the seller payout', order._id, issue.id, error);
      if (by === 'SELLER') throw new HttpError(409, 'api.reversalFailed');
      reversalError = (error instanceof Error ? error.message : String(error)).slice(0, 300);
    }
  }
  if (!existing) {
    try {
      await platform.stripe.refunds.create({ charge: charge.id, amount: refundMinor, metadata: { orderId: order._id, issueId: issue.id, reason: 'buyer_request' } }, { idempotencyKey: `wix-mkt-issue-refund-${order._id}-${issue.id}` });
    } catch (error) {
      console.error('[orders] Unable to refund the buyer', order._id, issue.id, error);
      await mutateOrder(order._id, (current) => withIssue(current, findIssue(current, issue.id), { error: 'REFUND_FAILED' })).catch(() => undefined);
      throw new HttpError(502, 'api.refundFailed');
    }
  }

  const refundedMinor = existing ? charge.amount_refunded : charge.amount_refunded + refundMinor;
  const refunded = fromMinorUnits(refundMinor, currency), refundedTotal = fromMinorUnits(refundedMinor, currency);
  const saved = await mutateOrder(order._id, (current) => {
    const nextItems = itemsOf(current).map((item) => (item.sellerId === issue.sellerId ? { ...item, refunded: true } : item));
    return {
      items: nextItems, ...withIssue({ ...current, items: nextItems }, findIssue(current, issue.id), { status: 'REFUNDED', refundAmount: refunded, error: reversalError }),
      refundedTotal: Math.max(Number(current.refundedTotal) || 0, refundedTotal),
      status: (refundedMinor >= charge.amount ? 'REFUNDED' : 'PAID') satisfies OrderStatus,
    };
  });
  const titles = titlesOf(sellerItems(itemsOf(order), issue.sellerId));
  runInBackground('Notify about a refund', async () => {
    await notifyMember(contextOps, String(order.buyerId), { kind: 'ISSUE_REFUNDED', listingTitle: titles }, { email: true, money: { amount: refunded, currency } });
    if (by === 'ADMIN') await notifyMember(contextOps, issue.sellerId, { kind: 'ISSUE_CLOSED', listingTitle: titles });
  });
  return saved;
}

/** The site owner refunds or closes a buyer's request from the dashboard. */
export async function adminIssueAction(orderId: string, issueId: string, action: 'REFUND' | 'CLOSE', note: unknown): Promise<DataItem> {
  const order = await readOrder(orderId), issue = findIssue(order, issueId);
  if (!OPEN_ISSUE_STATUSES.includes(issue.status)) throw unavailable();
  if (action === 'REFUND') return refundIssue(order, issue, 'ADMIN');
  const saved = await mutateOrder(order._id, (current) => withIssue(current, findIssue(current, issue.id), { status: 'CLOSED', adminNote: cleanText(note, 500) }));
  const titles = titlesOf(sellerItems(itemsOf(order), issue.sellerId));
  runInBackground('Notify about a closed request', async () => {
    await notifyMember(contextOps, String(order.buyerId), { kind: 'ISSUE_CLOSED', listingTitle: titles });
    await notifyMember(contextOps, issue.sellerId, { kind: 'ISSUE_CLOSED', listingTitle: titles });
  });
  return saved;
}

/**
 * The site owner ships, hands over or delivers the Marketplace team's own items from the
 * dashboard, as a seller does from their account. Returns the order.
 */
export async function adminFulfillmentAction(orderId: string, input: OrderActionInput): Promise<DataItem> {
  const action = input.action;
  if (action !== 'SHIP' && action !== 'HANDED_OVER' && action !== 'DELIVERED') throw new HttpError(400, 'api.unknownAction');
  if (!isSettled(await readOrder(orderId))) throw unavailable();
  const now = nowIso();
  let notify: (() => Promise<void>) | null = null;
  const saved = await mutateOrder(orderId, (order) => {
    const change = fulfillmentChange(order, MARKETPLACE_SELLER_ID, { ...input, action }, now);
    notify = change.notify;
    return change.fields;
  });
  const send = notify as (() => Promise<void>) | null;
  if (send) runInBackground('Notify about an order update', send);
  return saved;
}
