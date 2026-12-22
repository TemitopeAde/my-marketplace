import { Fragment, useState, type ChangeEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { DISPUTE_NEEDS_RESPONSE, MARKETPLACE_SELLER_ID, OPEN_ISSUE_STATUSES, refundableTotal, sumMoney, toMinorUnits, type Fulfillment, type OrderIssue, type OrderStatus } from '@/lib/commerce';
import { formatNumber, getLocale, t } from '@/lib/i18n';
import { orderQuantity } from '@/lib/inventory';
import { COLLECTIONS, errorMessage, formatDate, formatPrice, sendTeamItems, settleOrderRequest, type AdminOrder, type TeamFulfillmentAction } from '../data';
import { DataTable, Empty, Field, FilterTabs, Panel, Section, SortOrderButton, StatusBadge, TablePager, TableSkeleton, TextArea, TextInput, Toolbar, cellClass, rowClass, useServerTable } from '../ui';

/** ATTENTION: a buyer asked the marketplace to step in, or a chargeback needs a response. */
type Filter = OrderStatus | 'ALL' | 'ATTENTION';
const FILTERS: Filter[] = ['PAID', 'ATTENTION', 'REFUNDED', 'PENDING', 'EXPIRED', 'FAILED', 'ALL'];

const sellerName = (order: AdminOrder, sellerId: string) => order.items?.find((item) => item.sellerId === sellerId)?.sellerName || t('common.seller');
const stripeDisputeUrl = (order: AdminOrder, id: string) => `https://dashboard.stripe.com/${order.livemode === false ? 'test/' : ''}disputes/${encodeURIComponent(id)}`;

/** A buyer's request about one seller's items, with the owner's refund or close when it's still open. */
function RequestRow({ order, issue, onSaved }: { order: AdminOrder; issue: OrderIssue; onSaved: (order: AdminOrder) => void }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<'REFUND' | 'CLOSE' | null>(null);
  const amount = money(order, issue.refundAmount || refundableTotal(order.items ?? [], issue.sellerId, order.currency ?? ''));
  const settle = async (action: 'REFUND' | 'CLOSE') => {
    if (action === 'REFUND' && !window.confirm(t('dash.orders.refundConfirm', { amount, name: sellerName(order, issue.sellerId) }))) return;
    setBusy(action);
    try {
      onSaved(await settleOrderRequest(order._id, issue.id, action, note));
      toast.success(t(action === 'REFUND' ? 'dash.orders.refundDone' : 'dash.orders.closeDone'));
    } catch (error) { toast.error(errorMessage(error, t('dash.orders.requestFailed')), { duration: 8000 }); }
    finally { setBusy(null); }
  };
  const open = OPEN_ISSUE_STATUSES.includes(issue.status);
  return (
    <div className="space-y-1.5 rounded-md border bg-background p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium">{t(`issue.reason.${issue.reason}`)} <span className="font-normal text-muted-foreground">· {sellerName(order, issue.sellerId)} · {formatDate(issue.createdAt)}</span></span>
        <StatusBadge label={t(`issue.status.${issue.status}`)} status={issue.status === 'ESCALATED' ? 'PENDING' : issue.status === 'REFUNDED' ? 'ACTIVE' : issue.status === 'DECLINED' ? 'REJECTED' : issue.status === 'OPEN' ? 'PENDING' : 'ARCHIVED'} />
      </div>
      <p className="whitespace-pre-line">{issue.details}</p>
      {issue.sellerNote ? <p className="text-muted-foreground">{t('issue.sellerNote', { note: issue.sellerNote })}</p> : null}
      {issue.adminNote ? <p className="text-muted-foreground">{t('issue.adminNote', { note: issue.adminNote })}</p> : null}
      {issue.status === 'REFUNDED' ? <p>{t('issue.refunded', { amount })}</p> : null}
      {issue.error && issue.error !== 'REFUND_FAILED' ? <p className="rounded-md bg-amber-50 p-2 text-xs text-amber-900">{t('dash.orders.reversalFailed')}</p> : null}
      {open ? (
        <div className="space-y-2 pt-1">
          <TextArea aria-label={t('dash.orders.decisionNote')} className="min-h-16" maxLength={500} onChange={(event) => setNote(event.target.value)} placeholder={t('dash.orders.decisionNote')} value={note} />
          <div className="flex flex-wrap gap-2">
            <Button disabled={busy !== null} onClick={() => void settle('REFUND')} size="sm" type="button">{busy === 'REFUND' ? t('dash.saving') : t('issue.refund', { amount })}</Button>
            <Button disabled={busy !== null || !note.trim()} onClick={() => void settle('CLOSE')} size="sm" type="button" variant="outline">{t('dash.orders.closeRequest')}</Button>
          </div>
          <p className="text-xs text-muted-foreground">{t('dash.orders.requestHint')}</p>
        </div>
      ) : null}
    </div>
  );
}

/**
 * The Marketplace team's own items in an order: the owner sends them as a seller would, marking
 * them shipped (with tracking, which can be updated) and then delivered, or handed over at pickup.
 */
function TeamShipping({ order, entry, onSaved }: { order: AdminOrder; entry?: Fulfillment; onSaved: (order: AdminOrder) => void }) {
  const [tracking, setTracking] = useState({ carrier: entry?.carrier ?? '', trackingNumber: entry?.trackingNumber ?? '', trackingUrl: entry?.trackingUrl ?? '' });
  const [busy, setBusy] = useState<TeamFulfillmentAction | null>(null);
  const open = (order.items ?? []).filter((item) => item.sellerId === MARKETPLACE_SELLER_ID && !item.refunded);
  if (!open.length || entry?.status === 'DELIVERED') return null;
  const send = async (action: TeamFulfillmentAction) => {
    setBusy(action);
    try {
      onSaved(await sendTeamItems(order._id, action, action === 'SHIP' ? tracking : {}));
      toast.success(t('fulfillment.saved'));
    } catch (error) { toast.error(errorMessage(error, t('dash.orders.updateFailed')), { duration: 8000 }); }
    finally { setBusy(null); }
  };
  const label = (action: TeamFulfillmentAction, key: Parameters<typeof t>[0]) => (busy === action ? t('dash.saving') : t(key));
  if (!open.some((item) => item.delivery === 'SHIPPING')) {
    return (
      <div className="space-y-2 pt-1">
        <p className="text-xs text-muted-foreground">{t('fulfillment.handOverHint')}</p>
        <Button disabled={busy !== null} onClick={() => void send('HANDED_OVER')} size="sm" type="button">{label('HANDED_OVER', 'fulfillment.handedOver')}</Button>
      </div>
    );
  }
  const field = (key: keyof typeof tracking) => ({ value: tracking[key], onChange: (event: ChangeEvent<HTMLInputElement>) => setTracking((current) => ({ ...current, [key]: event.target.value })) });
  return (
    <form className="space-y-2 pt-1" onSubmit={(event) => { event.preventDefault(); void send('SHIP'); }}>
      <Field label={t('fulfillment.carrier')}><TextInput maxLength={60} placeholder={t('fulfillment.carrierPlaceholder')} {...field('carrier')} /></Field>
      <Field label={t('fulfillment.trackingNumber')}><TextInput maxLength={100} {...field('trackingNumber')} /></Field>
      <Field label={t('fulfillment.trackingUrl')}><TextInput maxLength={500} placeholder="https://" type="url" {...field('trackingUrl')} /></Field>
      <div className="flex flex-wrap gap-2">
        <Button disabled={busy !== null} size="sm" type="submit">{label('SHIP', entry ? 'fulfillment.updateTracking' : 'fulfillment.markShipped')}</Button>
        {entry?.status === 'SHIPPED' ? <Button disabled={busy !== null} onClick={() => void send('DELIVERED')} size="sm" type="button" variant="outline">{label('DELIVERED', 'fulfillment.markDelivered')}</Button> : null}
      </div>
    </form>
  );
}

/** After payment: shipments, buyer requests and any chargeback. */
function Aftercare({ order, onSaved }: { order: AdminOrder; onSaved: (order: AdminOrder) => void }) {
  const fulfillments = order.fulfillments ?? [], issues = order.issues ?? [], dispute = order.dispute;
  const sellers = [...new Set((order.items ?? []).map((item) => item.sellerId))];
  if (order.status !== 'PAID' && order.status !== 'REFUNDED') return null;
  return (
    <div className="grid gap-5 border-t bg-muted/30 p-4 text-sm lg:grid-cols-3">
      <div className="space-y-2">
        <p className="font-medium">{t('dash.orders.shipments')}</p>
        {sellers.map((sellerId) => {
          const entry = fulfillments.find((fulfillment) => fulfillment.sellerId === sellerId);
          const tracking = [entry?.carrier, entry?.trackingNumber].filter(Boolean).join(' ');
          return (
            <div className="space-y-0.5" key={sellerId}>
              <p>{sellerName(order, sellerId)}: <span className="text-muted-foreground">{!entry ? t('dash.orders.notSent') : entry.status === 'DELIVERED' ? t('fulfillment.delivered', { date: formatDate(entry.deliveredAt) }) : t('fulfillment.shipped', { date: formatDate(entry.shippedAt) })}</span></p>
              {tracking ? <p className="text-xs text-muted-foreground">{entry?.trackingUrl ? <a className="underline" href={entry.trackingUrl} rel="noopener noreferrer" target="_blank">{tracking}</a> : tracking}</p> : null}
              {sellerId === MARKETPLACE_SELLER_ID ? <TeamShipping entry={entry} onSaved={onSaved} order={order} /> : null}
            </div>
          );
        })}
      </div>
      <div className="space-y-2 lg:col-span-2">
        <p className="font-medium">{t('dash.orders.requests')}</p>
        {issues.length ? issues.map((issue) => <RequestRow issue={issue} key={issue.id} onSaved={onSaved} order={order} />) : <p className="text-muted-foreground">{t('dash.orders.noRequests')}</p>}
        {dispute ? (
          <div className={`space-y-1 rounded-md p-3 ${DISPUTE_NEEDS_RESPONSE.includes(dispute.status) ? 'bg-rose-50 text-rose-900' : 'border bg-background'}`}>
            <p className="font-medium">{t('dash.orders.dispute', { amount: money(order, dispute.amount) })}</p>
            <p>{t('dash.orders.disputeStatus', { status: dispute.status.replace(/_/g, ' '), reason: dispute.reason.replace(/_/g, ' ') })}</p>
            {dispute.evidenceDueBy && DISPUTE_NEEDS_RESPONSE.includes(dispute.status) ? <p>{t('dash.orders.disputeDue', { date: formatDate(dispute.evidenceDueBy) })}</p> : null}
            <a className="text-sm font-medium underline" href={stripeDisputeUrl(order, dispute.id)} rel="noopener noreferrer" target="_blank">{t('dash.orders.openInStripe')}</a>
          </div>
        ) : null}
      </div>
    </div>
  );
}

const money = (order: AdminOrder, amount?: number) => formatPrice({ price: amount ?? 0, currency: order.currency });
/**
 * Refunded in Stripe beyond the items the app refunded itself (those were never paid out), while a
 * seller still has their payout: the owner may want to reverse those transfers.
 */
function sellersKeepRefund(order: AdminOrder): boolean {
  const currency = order.currency ?? '';
  const items = order.items ?? [];
  const appRefunds = sumMoney(items.filter((item) => item.refunded).map((item) => item.price + item.shippingFee), currency);
  const refundedInStripe = order.status === 'REFUNDED' || toMinorUnits(order.refundedTotal ?? 0, currency) > toMinorUnits(appRefunds, currency);
  return refundedInStripe && (order.payouts ?? []).some((payout) => payout.status === 'PAID' && payout.transferId && (payout.reversed ?? 0) < payout.amount);
}

const countryName = (code: string) => {
  try { return new Intl.DisplayNames([getLocale()], { type: 'region' }).of(code) ?? code; } catch { return code; }
};

/** Payments buyers made through checkout, what the marketplace kept and what each seller was sent. */
export function OrdersSection({ stripeConnected }: { stripeConnected: boolean }) {
  const [filter, setFilter] = useState<Filter>('PAID');
  const [search, setSearch] = useState('');
  const [sortOrder, setSortOrder] = useState<'ASC' | 'DESC'>('DESC');
  const [page, setPage] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  /** Orders changed here since the table loaded, shown until it reloads. */
  const [changed, setChanged] = useState<Record<string, AdminOrder>>({});
  const orders = useServerTable<AdminOrder>(COLLECTIONS.orders, {
    search, searchField: 'number', sortBy: '_createdDate', sortOrder, page, pageSize: 25,
    filters: filter === 'ATTENTION' ? { needsAttention: true } : { status: filter === 'ALL' ? undefined : filter },
  });
  const rows = orders.items.map((order) => changed[order._id] ?? order);
  const saved = (order: AdminOrder) => setChanged((current) => ({ ...current, [order._id]: order }));

  const detail = (order: AdminOrder) => {
    const address = order.shippingAddress;
    // The Marketplace team's own sales have no payout: they stay in the owner's Stripe account.
    const teamKept = sumMoney((order.items ?? []).filter((item) => item.sellerId === MARKETPLACE_SELLER_ID && !item.refunded).map((item) => item.price + item.shippingFee), order.currency ?? '');
    const lines = address ? [address.name, address.line1, address.line2, [address.postalCode, address.city].filter(Boolean).join(' '), address.state, address.country ? countryName(address.country) : '', address.phone].filter(Boolean) : [];
    return (
      <>
      <div className="grid gap-5 bg-muted/30 p-4 text-sm lg:grid-cols-3">
        <div className="space-y-2">
          <p className="font-medium">{t('dash.orders.items')}</p>
          {(order.items ?? []).map((item) => (
            <div className="flex items-center justify-between gap-3" key={item.listingId}>
              <span className="min-w-0 truncate">{item.discountCode && item.discount ? <span className="block text-emerald-700">{t('cart.discountLine', { amount: money(order, item.discount), code: item.discountCode })}</span> : null}{item.title || t('listing.untitled')}{item.option ? ` (${item.option})` : ''} <span className="text-muted-foreground">· {item.sellerName || t('common.seller')}{orderQuantity(item.quantity) > 1 ? ` · ${t('inventory.orderQuantity', { count: orderQuantity(item.quantity) })}` : ''}</span></span>
              <span className="shrink-0 tabular-nums">{item.refunded ? <span className="me-2 text-rose-700">{t('dash.orders.refunded')}</span> : null}{money(order, item.price)}{item.shippingFee > 0 ? ` + ${money(order, item.shippingFee)}` : ''}</span>
            </div>
          ))}
        </div>
        <div className="space-y-2">
          <p className="font-medium">{t('dash.orders.payouts')}</p>
          {teamKept > 0 ? (
            <div className="space-y-0.5">
              <div className="flex items-center justify-between gap-3">
                <span className="min-w-0 truncate">{t('common.marketplaceTeam')}</span>
                <span className="shrink-0 tabular-nums">{money(order, teamKept)}</span>
              </div>
              <p className="text-xs text-muted-foreground">{t('dash.orders.teamKept')}</p>
            </div>
          ) : null}
          {(order.payouts ?? []).length === 0 ? (teamKept > 0 ? null : <p className="text-muted-foreground">—</p>) : (order.payouts ?? []).map((payout) => (
            <div className="space-y-0.5" key={payout.sellerId}>
              <div className="flex items-center justify-between gap-3">
                <span className="min-w-0 truncate">{order.items?.find((item) => item.sellerId === payout.sellerId)?.sellerName || t('common.seller')}</span>
                <span className="shrink-0 tabular-nums">{money(order, payout.amount)}</span>
              </div>
              {payout.status === 'FAILED'
                ? <p className="text-xs text-destructive" title={payout.error}>{t('dash.orders.payoutFailed')}</p>
                : <p className="font-mono text-xs text-muted-foreground">{payout.transferId}</p>}
              {(payout.reversed ?? 0) > 0 ? <p className="text-xs text-rose-700">{t('dash.orders.payoutReversed', { amount: money(order, payout.reversed) })}</p> : null}
            </div>
          ))}
          {sellersKeepRefund(order) ? <p className="rounded-md bg-amber-50 p-2 text-xs text-amber-900">{t('dash.orders.refundNote')}</p> : null}
        </div>
        <div className="space-y-2">
          <p className="font-medium">{t('dash.orders.buyer')}</p>
          <p>{order.buyerName || t('common.member')}{order.buyerEmail ? <span className="block text-muted-foreground">{order.buyerEmail}</span> : null}</p>
          {lines.length ? <><p className="pt-2 font-medium">{t('dash.orders.shipTo')}</p><p className="whitespace-pre-line text-muted-foreground">{lines.join('\n')}</p></> : null}
          {order.paymentIntentId ? <p className="pt-2 font-mono text-xs text-muted-foreground">{order.paymentIntentId}</p> : null}
        </div>
      </div>
      <Aftercare onSaved={saved} order={order} />
      </>
    );
  };

  return (
    <Section description={t(stripeConnected ? 'dash.orders.description' : 'dash.orders.notConnected')} title={t('dash.nav.orders')}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <FilterTabs onChange={(next) => { setFilter(next); setPage(0); setChanged({}); }} options={FILTERS.map((value) => ({ value, label: value === 'ALL' ? t('dash.filter.all') : value === 'ATTENTION' ? t('dash.orders.attention') : t(`dash.orders.status.${value}`) }))} value={filter} />
        <Toolbar>
          <TextInput aria-label={t('common.search')} className="sm:w-56" onChange={(event) => { setSearch(event.target.value.toUpperCase()); setPage(0); }} placeholder={t('dash.orders.search')} type="search" value={search} />
          <SortOrderButton onToggle={() => { setSortOrder(sortOrder === 'ASC' ? 'DESC' : 'ASC'); setPage(0); }} order={sortOrder} />
        </Toolbar>
      </div>
      <Panel padded={false}>
        {orders.loading ? <TableSkeleton /> : rows.length === 0 ? <Empty>{t('dash.orders.empty')}</Empty> : (
          <DataTable headings={[t('dash.orders.order'), t('dash.field.date'), t('dash.orders.buyer'), t('dash.orders.items'), t('dash.orders.total'), t('dash.orders.commission'), t('dash.field.status'), <span className="sr-only" key="actions">{t('dash.actions')}</span>]} minWidth={900}>
            {rows.map((order) => {
              const failed = (order.payouts ?? []).filter((payout) => payout.status === 'FAILED').length;
              return (
                <Fragment key={order._id}>
                  <tr className={rowClass}>
                    <td className={`${cellClass} font-mono font-medium`}>{order.number || '—'}{order.livemode === false ? <span className="ms-2 rounded bg-amber-50 px-1.5 py-0.5 font-sans text-[11px] text-amber-700">{t('dash.payments.test')}</span> : null}</td>
                    <td className={`${cellClass} text-muted-foreground`}>{formatDate(order.paidAt ?? order.createdAt ?? order._createdDate)}</td>
                    <td className={cellClass}>{order.buyerName || t('common.member')}</td>
                    <td className={cellClass}>{formatNumber((order.items ?? []).reduce((count, item) => count + orderQuantity(item.quantity), 0))}</td>
                    <td className={`${cellClass} tabular-nums`}>{money(order, order.total)}{(order.refundedTotal ?? 0) > 0 ? <span className="block text-xs text-rose-700">{t('dash.orders.refundedAmount', { amount: money(order, order.refundedTotal) })}</span> : null}</td>
                    <td className={`${cellClass} tabular-nums`}>{money(order, order.commissionTotal)}</td>
                    <td className={cellClass}>
                      <StatusBadge label={t(`dash.orders.status.${order.status ?? 'PENDING'}`)} status={order.status ?? 'PENDING'} />
                      {failed ? <span className="mt-1 block text-xs text-destructive">{t('dash.orders.payoutsFailed')}</span> : null}
                      {order.needsAttention ? <span className="mt-1 block text-xs font-medium text-rose-700">{t('dash.orders.needsAttention')}</span> : null}
                    </td>
                    <td className={cellClass}><Button aria-expanded={open === order._id} onClick={() => setOpen(open === order._id ? null : order._id)} size="sm" type="button" variant="ghost">{t(open === order._id ? 'dash.orders.hide' : 'dash.orders.details')}</Button></td>
                  </tr>
                  {open === order._id ? <tr className="border-b"><td colSpan={8}>{detail(order)}</td></tr> : null}
                </Fragment>
              );
            })}
          </DataTable>
        )}
      </Panel>
      <TablePager hasMore={orders.hasMore} loading={orders.loading} onPage={setPage} page={page} />
    </Section>
  );
}
