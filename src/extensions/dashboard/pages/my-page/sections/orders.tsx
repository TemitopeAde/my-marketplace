import { Fragment, useState } from 'react';
import { Button } from '@/components/ui/button';
import { sumMoney, toMinorUnits, type OrderStatus } from '@/lib/commerce';
import { formatNumber, getLocale, t } from '@/lib/i18n';
import { COLLECTIONS, formatDate, formatPrice, type AdminOrder } from '../data';
import { DataTable, Empty, FilterTabs, Panel, Section, SortOrderButton, StatusBadge, TablePager, TableSkeleton, TextInput, Toolbar, cellClass, rowClass, useServerTable } from '../ui';

type Filter = OrderStatus | 'ALL';
const FILTERS: Filter[] = ['PAID', 'REFUNDED', 'PENDING', 'EXPIRED', 'FAILED', 'ALL'];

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
  const orders = useServerTable<AdminOrder>(COLLECTIONS.orders, {
    search, searchField: 'number', sortBy: '_createdDate', sortOrder, page, pageSize: 25,
    filters: { status: filter === 'ALL' ? undefined : filter },
  });

  const detail = (order: AdminOrder) => {
    const address = order.shippingAddress;
    const lines = address ? [address.name, address.line1, address.line2, [address.postalCode, address.city].filter(Boolean).join(' '), address.state, address.country ? countryName(address.country) : '', address.phone].filter(Boolean) : [];
    return (
      <div className="grid gap-5 bg-muted/30 p-4 text-sm lg:grid-cols-3">
        <div className="space-y-2">
          <p className="font-medium">{t('dash.orders.items')}</p>
          {(order.items ?? []).map((item) => (
            <div className="flex items-center justify-between gap-3" key={item.listingId}>
              <span className="min-w-0 truncate">{item.title || t('listing.untitled')} <span className="text-muted-foreground">· {item.sellerName || t('common.seller')}</span></span>
              <span className="shrink-0 tabular-nums">{item.refunded ? <span className="me-2 text-rose-700">{t('dash.orders.refunded')}</span> : null}{money(order, item.price)}{item.shippingFee > 0 ? ` + ${money(order, item.shippingFee)}` : ''}</span>
            </div>
          ))}
        </div>
        <div className="space-y-2">
          <p className="font-medium">{t('dash.orders.payouts')}</p>
          {(order.payouts ?? []).length === 0 ? <p className="text-muted-foreground">—</p> : (order.payouts ?? []).map((payout) => (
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
    );
  };

  return (
    <Section description={t(stripeConnected ? 'dash.orders.description' : 'dash.orders.notConnected')} title={t('dash.nav.orders')}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <FilterTabs onChange={(next) => { setFilter(next); setPage(0); }} options={FILTERS.map((value) => ({ value, label: value === 'ALL' ? t('dash.filter.all') : t(`dash.orders.status.${value}`) }))} value={filter} />
        <Toolbar>
          <TextInput aria-label={t('common.search')} className="sm:w-56" onChange={(event) => { setSearch(event.target.value.toUpperCase()); setPage(0); }} placeholder={t('dash.orders.search')} type="search" value={search} />
          <SortOrderButton onToggle={() => { setSortOrder(sortOrder === 'ASC' ? 'DESC' : 'ASC'); setPage(0); }} order={sortOrder} />
        </Toolbar>
      </div>
      <Panel padded={false}>
        {orders.loading ? <TableSkeleton /> : orders.items.length === 0 ? <Empty>{t('dash.orders.empty')}</Empty> : (
          <DataTable headings={[t('dash.orders.order'), t('dash.field.date'), t('dash.orders.buyer'), t('dash.orders.items'), t('dash.orders.total'), t('dash.orders.commission'), t('dash.field.status'), <span className="sr-only" key="actions">{t('dash.actions')}</span>]} minWidth={900}>
            {orders.items.map((order) => {
              const failed = (order.payouts ?? []).filter((payout) => payout.status === 'FAILED').length;
              return (
                <Fragment key={order._id}>
                  <tr className={rowClass}>
                    <td className={`${cellClass} font-mono font-medium`}>{order.number || '—'}{order.livemode === false ? <span className="ms-2 rounded bg-amber-50 px-1.5 py-0.5 font-sans text-[11px] text-amber-700">{t('dash.payments.test')}</span> : null}</td>
                    <td className={`${cellClass} text-muted-foreground`}>{formatDate(order.paidAt ?? order.createdAt ?? order._createdDate)}</td>
                    <td className={cellClass}>{order.buyerName || t('common.member')}</td>
                    <td className={cellClass}>{formatNumber(order.items?.length ?? 0)}</td>
                    <td className={`${cellClass} tabular-nums`}>{money(order, order.total)}{(order.refundedTotal ?? 0) > 0 ? <span className="block text-xs text-rose-700">{t('dash.orders.refundedAmount', { amount: money(order, order.refundedTotal) })}</span> : null}</td>
                    <td className={`${cellClass} tabular-nums`}>{money(order, order.commissionTotal)}</td>
                    <td className={cellClass}>
                      <StatusBadge label={t(`dash.orders.status.${order.status ?? 'PENDING'}`)} status={order.status ?? 'PENDING'} />
                      {failed ? <span className="mt-1 block text-xs text-destructive">{t('dash.orders.payoutsFailed')}</span> : null}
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
