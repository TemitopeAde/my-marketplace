/**
 * The account's order cards, past payment: each seller's shipment (or pickup) and the buyer's
 * refund requests. Buyers see one block per seller; sellers see their own.
 */
import ui from '../marketplace-ui.module.css';
import { confirmDialog } from '../confirm-dialog';
import { api, errorMessage, escapeHtml, formatPrice } from '../site-client';
import { icon } from '../icons';
import { formatDate, t, th } from '../i18n';
import {
  ISSUE_ESCALATE_AFTER_DAYS, ISSUE_REASONS, ISSUE_WINDOW_DAYS, OPEN_ISSUE_STATUSES, refundableTotal, sellerItems,
  type Fulfillment, type OrderIssue, type OrderView,
} from '../commerce';

const DAY_MS = 86_400_000;
const date = (value: string | null | undefined) => (value ? escapeHtml(formatDate(value, { dateStyle: 'medium' })) : '');
const time = (value: string | null | undefined) => (value ? new Date(value).getTime() || 0 : 0);

const ISSUE_PILL: Record<OrderIssue['status'], string> = {
  OPEN: ui.pillPending, DECLINED: ui.pillRejected, ESCALATED: ui.pillPending, REFUNDED: ui.pillActive, CLOSED: ui.pillSold,
};

function shipmentLine(order: OrderView, sellerId: string, fulfillment: Fulfillment | undefined): string {
  const open = sellerItems(order.items, sellerId).filter((item) => !item.refunded);
  const ships = open.some((item) => item.delivery === 'SHIPPING');
  if (!open.length) return '';
  if (!fulfillment) {
    const waiting = ships ? th('fulfillment.notShipped') : th(order.role === 'SELLER' ? 'fulfillment.handOverHint' : 'fulfillment.awaitingPickup');
    return `<span class="${ui.muted}" style="display:flex;align-items:center;gap:6px">${icon(ships ? 'truck' : 'pin')}${waiting}</span>`;
  }
  const tracking = [fulfillment.carrier, fulfillment.trackingNumber].filter(Boolean).join(' ');
  const trackingText = tracking ? `<span class="${ui.muted}">${th('fulfillment.tracking', { tracking })}</span>` : '';
  const link = fulfillment.trackingUrl ? `<a class="${ui.btn} ${ui.small}" href="${escapeHtml(fulfillment.trackingUrl)}" target="_blank" rel="noopener noreferrer">${icon('truck')}${th('fulfillment.track')}</a>` : '';
  const status = fulfillment.status === 'DELIVERED'
    ? `${icon('check')}${fulfillment.shippedAt ? th('fulfillment.delivered', { date: date(fulfillment.deliveredAt) }) : th('fulfillment.pickedUp', { date: date(fulfillment.deliveredAt) })}${fulfillment.confirmedBy === 'BUYER' ? ` · ${th('fulfillment.confirmedByBuyer')}` : ''}`
    : `${icon('truck')}${th('fulfillment.shipped', { date: date(fulfillment.shippedAt) })}`;
  return `<div class="${ui.row}" style="justify-content:space-between"><div class="${ui.stackSm}" style="gap:2px"><strong style="display:flex;align-items:center;gap:6px;font-size:.95em">${status}</strong>${trackingText}</div>${link}</div>`;
}

function shipForm(fulfillment: Fulfillment | undefined): string {
  return `<form class="${ui.stackSm}" data-ship-form hidden>
    <div class="${ui.formGrid}">
      <label class="${ui.field}">${th('fulfillment.carrier')}<input class="${ui.input}" name="carrier" maxlength="60" placeholder="${th('fulfillment.carrierPlaceholder')}" value="${escapeHtml(fulfillment?.carrier ?? '')}"/></label>
      <label class="${ui.field}">${th('fulfillment.trackingNumber')}<input class="${ui.input}" name="trackingNumber" maxlength="100" value="${escapeHtml(fulfillment?.trackingNumber ?? '')}"/></label>
    </div>
    <label class="${ui.field}">${th('fulfillment.trackingUrl')}<input class="${ui.input}" name="trackingUrl" type="url" pattern="https://.*" maxlength="500" placeholder="https://" value="${escapeHtml(fulfillment?.trackingUrl ?? '')}"/></label>
    <div class="${ui.row}"><button type="submit" class="${ui.btn} ${ui.small} ${ui.primary}">${th('fulfillment.save')}</button><button type="button" class="${ui.btn} ${ui.small} ${ui.ghost}" data-cancel-form>${th('common.cancel')}</button></div>
  </form>`;
}

function issueBlock(order: OrderView, issue: OrderIssue): string {
  const amount = formatPrice(issue.refundAmount || refundableTotal(order.items, issue.sellerId, order.currency), order.currency);
  const notes = [
    issue.sellerNote ? `<span class="${ui.muted}">${th('issue.sellerNote', { note: issue.sellerNote })}</span>` : '',
    issue.adminNote ? `<span class="${ui.muted}">${th('issue.adminNote', { note: issue.adminNote })}</span>` : '',
    issue.status === 'REFUNDED' ? `<span>${th('issue.refunded', { amount })}</span>` : '',
    issue.error === 'REFUND_FAILED' && order.role === 'SELLER' && issue.status !== 'REFUNDED' ? `<span style="color:var(--mp-danger)">${th('issue.refundFailed')}</span>` : '',
  ].join('');
  const id = escapeHtml(issue.id), sellerId = escapeHtml(issue.sellerId);
  const canEscalateAt = time(issue.createdAt) + ISSUE_ESCALATE_AFTER_DAYS * DAY_MS;
  let actions = '';
  if (order.role === 'SELLER' && OPEN_ISSUE_STATUSES.includes(issue.status)) {
    // A seller can still refund after declining, even once the marketplace is involved.
    actions = `<button type="button" class="${ui.btn} ${ui.small} ${ui.primary}" data-order-action="REFUND_ISSUE" data-issue="${id}" data-amount="${escapeHtml(amount)}">${th('issue.refund', { amount })}</button>
      ${issue.status === 'OPEN' ? `<button type="button" class="${ui.btn} ${ui.small}" data-open-form="decline-${id}">${th('issue.decline')}</button>` : ''}`;
  } else if (order.role === 'BUYER' && OPEN_ISSUE_STATUSES.includes(issue.status)) {
    const escalate = issue.status === 'DECLINED' || (issue.status === 'OPEN' && Date.now() >= canEscalateAt);
    actions = `${escalate ? `<button type="button" class="${ui.btn} ${ui.small} ${ui.primary}" data-order-action="ESCALATE_ISSUE" data-issue="${id}" data-seller="${sellerId}">${th('issue.escalate')}</button>` : ''}
      <button type="button" class="${ui.btn} ${ui.small} ${ui.ghost}" data-order-action="WITHDRAW_ISSUE" data-issue="${id}" data-seller="${sellerId}">${th('issue.withdraw')}</button>`;
  }
  const hint = order.role === 'BUYER' && issue.status === 'OPEN' && Date.now() < canEscalateAt
    ? `<span class="${ui.hint}">${th('issue.canEscalateOn', { date: date(new Date(canEscalateAt).toISOString()) })}</span>`
    : order.role === 'BUYER' && issue.status === 'DECLINED' ? `<span class="${ui.hint}">${th('issue.escalateHint')}</span>`
      : issue.status === 'ESCALATED' ? `<span class="${ui.hint}">${th('issue.reviewing')}</span>` : '';
  return `<div class="${ui.dialog}" data-issue-block>
    <div class="${ui.spread}"><strong style="display:flex;align-items:center;gap:6px">${icon('flag')}${th('issue.title')}</strong><span class="${ui.pill} ${ISSUE_PILL[issue.status]}">${th(`issue.status.${issue.status}`)}</span></div>
    <span><strong>${th(`issue.reason.${issue.reason}`)}</strong> · <span class="${ui.muted}">${date(issue.createdAt)}</span></span>
    <span style="white-space:pre-line">${escapeHtml(issue.details)}</span>
    ${notes}${hint}
    ${actions ? `<div class="${ui.row}">${actions}</div>` : ''}
    ${order.role === 'SELLER' && issue.status === 'OPEN' ? `<form class="${ui.stackSm}" data-form="decline-${id}" data-decline-form="${id}" hidden>
      <label class="${ui.field}">${th('issue.declineNote')}<textarea class="${ui.textarea}" name="note" required maxlength="500" rows="3" placeholder="${th('issue.declinePlaceholder')}"></textarea></label>
      <div class="${ui.row}"><button type="submit" class="${ui.btn} ${ui.small} ${ui.danger}">${th('issue.sendDecline')}</button><button type="button" class="${ui.btn} ${ui.small} ${ui.ghost}" data-cancel-form>${th('common.cancel')}</button></div>
    </form>` : ''}
  </div>`;
}

function reportForm(sellerId: string): string {
  return `<form class="${ui.stackSm}" data-form="report-${escapeHtml(sellerId)}" data-report-form="${escapeHtml(sellerId)}" hidden>
    <label class="${ui.field}">${th('issue.reasonLabel')}<select class="${ui.select}" name="reason" required>${ISSUE_REASONS.map((reason) => `<option value="${reason}">${th(`issue.reason.${reason}`)}</option>`).join('')}</select></label>
    <label class="${ui.field}">${th('issue.details')}<textarea class="${ui.textarea}" name="details" required maxlength="1000" rows="3" placeholder="${th('issue.detailsPlaceholder')}"></textarea></label>
    <div class="${ui.row}"><button type="submit" class="${ui.btn} ${ui.small} ${ui.primary}">${th('issue.submit')}</button><button type="button" class="${ui.btn} ${ui.small} ${ui.ghost}" data-cancel-form>${th('common.cancel')}</button></div>
  </form>`;
}

/** One seller's part of the order: shipment, its actions, and any request about it. */
function sellerBlock(order: OrderView, sellerId: string): string {
  const items = sellerItems(order.items, sellerId), open = items.filter((item) => !item.refunded);
  const fulfillment = order.fulfillments.find((entry) => entry.sellerId === sellerId);
  const ships = open.some((item) => item.delivery === 'SHIPPING'), delivered = fulfillment?.status === 'DELIVERED';
  const issues = order.issues.filter((issue) => issue.sellerId === sellerId);
  const openIssue = issues.some((issue) => issue.status !== 'CLOSED');
  const settled = order.status === 'PAID' || order.status === 'REFUNDED';
  const actions: string[] = [];
  if (settled && open.length && !delivered) {
    if (order.role === 'SELLER') {
      if (ships) actions.push(`<button type="button" class="${ui.btn} ${ui.small} ${fulfillment ? '' : ui.primary}" data-show-ship>${icon('truck')}${th(fulfillment ? 'fulfillment.updateTracking' : 'fulfillment.markShipped')}</button>`);
      if (ships && fulfillment) actions.push(`<button type="button" class="${ui.btn} ${ui.small} ${ui.primary}" data-order-action="DELIVERED">${icon('check')}${th('fulfillment.markDelivered')}</button>`);
      if (!ships) actions.push(`<button type="button" class="${ui.btn} ${ui.small} ${ui.primary}" data-order-action="HANDED_OVER">${icon('check')}${th('fulfillment.handedOver')}</button>`);
    } else actions.push(`<button type="button" class="${ui.btn} ${ui.small} ${fulfillment ? ui.primary : ''}" data-order-action="RECEIVED" data-seller="${escapeHtml(sellerId)}">${icon('check')}${th('fulfillment.received')}</button>`);
  }
  const canReport = order.role === 'BUYER' && settled && open.length > 0 && !openIssue && Date.now() - time(order.paidAt) <= ISSUE_WINDOW_DAYS * DAY_MS;
  if (canReport) actions.push(`<button type="button" class="${ui.btn} ${ui.small} ${ui.ghost}" data-open-form="report-${escapeHtml(sellerId)}">${icon('flag')}${th('issue.report')}</button>`);
  const heading = order.role === 'BUYER' && new Set(order.items.map((item) => item.sellerId)).size > 1
    ? `<strong style="font-size:.9em">${th('fulfillment.from', { name: items[0]?.sellerName || t('common.seller') })}</strong>` : '';
  const body = [shipmentLine(order, sellerId, fulfillment), ...issues.map((issue) => issueBlock(order, issue))].filter(Boolean).join('');
  if (!body && !actions.length) return '';
  return `<div class="${ui.stackSm}" data-seller-block="${escapeHtml(sellerId)}">
    ${heading}${body}
    ${actions.length ? `<div class="${ui.row}">${actions.join('')}</div>` : ''}
    ${order.role === 'SELLER' && ships && !delivered ? shipForm(fulfillment) : ''}
    ${canReport ? reportForm(sellerId) : ''}
  </div>`;
}

/** The shipment and request part of an order card. */
export function orderProgress(order: OrderView): string {
  const sellers = [...new Set(order.items.map((item) => item.sellerId))];
  const blocks = sellers.map((sellerId) => sellerBlock(order, sellerId)).filter(Boolean);
  return blocks.length ? `<hr class="${ui.divider}"/><div class="${ui.stack}" data-order-progress>${blocks.join(`<hr class="${ui.divider}"/>`)}</div>` : '';
}

/**
 * Wires an order card's buttons and forms. Each change saves through the API and hands the
 * updated order to `replace`, which renders the card again.
 */
export function bindOrderProgress(card: HTMLElement, order: OrderView, replace: (order: OrderView) => void, setStatus: (message: string, tone?: 'error' | 'success') => void): void {
  const send = async (control: HTMLButtonElement, body: Record<string, unknown>, done: string) => {
    control.disabled = true;
    try {
      const saved = await api<{ order: OrderView }>(`/api/orders/${encodeURIComponent(order._id)}`, { method: 'PATCH', body });
      replace(saved.order);
      setStatus(done, 'success');
    } catch (error) { setStatus(errorMessage(error), 'error'); control.disabled = false; }
  };
  card.querySelectorAll<HTMLButtonElement>('[data-open-form]').forEach((button) => button.addEventListener('click', () => {
    const form = card.querySelector<HTMLFormElement>(`[data-form="${CSS.escape(button.dataset.openForm ?? '')}"]`);
    if (form) { form.hidden = false; form.querySelector<HTMLElement>('select, textarea, input')?.focus(); }
  }));
  card.querySelectorAll<HTMLButtonElement>('[data-cancel-form]').forEach((button) => button.addEventListener('click', () => {
    const form = button.closest('form');
    if (form) form.hidden = true;
  }));
  card.querySelector<HTMLButtonElement>('[data-show-ship]')?.addEventListener('click', () => {
    const form = card.querySelector<HTMLFormElement>('[data-ship-form]');
    if (form) { form.hidden = false; form.querySelector('input')?.focus(); }
  });
  card.querySelector<HTMLFormElement>('[data-ship-form]')?.addEventListener('submit', (event) => {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement, data = new FormData(form);
    void send(form.querySelector('button[type="submit"]') as HTMLButtonElement, {
      action: 'SHIP', carrier: String(data.get('carrier') ?? ''), trackingNumber: String(data.get('trackingNumber') ?? ''), trackingUrl: String(data.get('trackingUrl') ?? ''),
    }, t('fulfillment.saved'));
  });
  card.querySelectorAll<HTMLFormElement>('[data-report-form]').forEach((form) => form.addEventListener('submit', (event) => {
    event.preventDefault();
    const data = new FormData(form);
    void send(form.querySelector('button[type="submit"]') as HTMLButtonElement, {
      action: 'OPEN_ISSUE', sellerId: form.dataset.reportForm, reason: String(data.get('reason') ?? ''), details: String(data.get('details') ?? ''),
    }, t('issue.sent'));
  }));
  card.querySelectorAll<HTMLFormElement>('[data-decline-form]').forEach((form) => form.addEventListener('submit', (event) => {
    event.preventDefault();
    void send(form.querySelector('button[type="submit"]') as HTMLButtonElement, { action: 'DECLINE_ISSUE', issueId: form.dataset.declineForm, note: String(new FormData(form).get('note') ?? '') }, t('fulfillment.saved'));
  }));
  card.querySelectorAll<HTMLButtonElement>('[data-order-action]').forEach((button) => button.addEventListener('click', async () => {
    const action = button.dataset.orderAction ?? '';
    if (action === 'REFUND_ISSUE') {
      const confirmed = await confirmDialog(card.closest('[data-widget-root]') ?? card, {
        title: t('issue.refundTitle'), message: t('issue.refundMessage', { amount: button.dataset.amount ?? '' }), confirmLabel: t('issue.refund', { amount: button.dataset.amount ?? '' }),
      });
      if (!confirmed) return;
    }
    const done = action === 'ESCALATE_ISSUE' ? t('issue.escalated') : action === 'WITHDRAW_ISSUE' ? t('issue.withdrawn') : t('fulfillment.saved');
    void send(button, { action, issueId: button.dataset.issue, sellerId: button.dataset.seller }, done);
  }));
}
