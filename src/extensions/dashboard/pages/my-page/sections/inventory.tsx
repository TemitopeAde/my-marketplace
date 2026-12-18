import { useMemo, useState } from 'react';
import { PackageIcon, SearchIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { listingOptions, stockQuantity } from '@/lib/inventory';
import { formatNumber, t } from '@/lib/i18n';
import type { AdminListing } from '../data';
import { DataTable, Empty, Panel, Section, TextInput, cellClass, rowClass } from '../ui';

type Props = { listings: AdminListing[]; busyId: string | null; onEdit: (listing: AdminListing) => void };

export function InventorySection({ listings: suppliedListings = [], busyId, onEdit }: Props) {
  // Keep the dashboard usable if Wix returns a missing collection result during capsule startup.
  const listings = Array.isArray(suppliedListings) ? suppliedListings : [];
  const [search, setSearch] = useState('');
  const rows = useMemo(() => listings.filter((listing) => `${listing.title ?? ''} ${listing.sellerName ?? ''}`.toLowerCase().includes(search.toLowerCase())), [listings, search]);
  const lowStock = listings.filter((listing) => stockQuantity(listing) <= 5).length;
  const units = listings.reduce((sum, listing) => sum + stockQuantity(listing), 0);
  return <Section description={t('dash.inventory.description')} title={t('dash.nav.inventory')}>
    <div className="grid gap-4 sm:grid-cols-3">
      <Panel><p className="text-sm text-muted-foreground">{t('dash.inventory.products')}</p><p className="mt-2 text-2xl font-semibold tabular-nums">{formatNumber(listings.length)}</p></Panel>
      <Panel><p className="text-sm text-muted-foreground">{t('dash.inventory.units')}</p><p className="mt-2 text-2xl font-semibold tabular-nums">{formatNumber(units)}</p></Panel>
      <Panel><p className="text-sm text-muted-foreground">{t('dash.inventory.lowStock')}</p><p className="mt-2 text-2xl font-semibold tabular-nums">{formatNumber(lowStock)}</p></Panel>
    </div>
    <Panel padded={false}>
      <div className="flex gap-3 border-b p-4"><div className="relative min-w-56 flex-1"><SearchIcon className="pointer-events-none absolute top-1/2 start-2.5 size-4 -translate-y-1/2 text-muted-foreground"/><TextInput aria-label={t('dash.inventory.search')} className="ps-8" onChange={(event) => setSearch(event.target.value)} placeholder={t('dash.inventory.search')} type="search" value={search}/></div></div>
      {rows.length ? <DataTable headings={[t('dash.field.title'), t('common.seller'), t('dash.inventory.stock'), t('dash.inventory.options'), '']}>
        {rows.map((listing) => { const options = listingOptions(listing); const quantity = stockQuantity(listing); return <tr className={rowClass} key={listing._id}>
          <td className={`${cellClass} font-medium`}>{listing.title || t('dash.untitled')}</td><td className={cellClass}>{listing.sellerName || '—'}</td>
          <td className={`${cellClass} tabular-nums`}><span className={quantity <= 5 ? 'font-semibold text-amber-700' : ''}>{formatNumber(quantity)}</span></td>
          <td className={`${cellClass} text-sm text-muted-foreground`}>{options ? options.values.map((value) => `${value.label}: ${formatNumber(value.stock)}`).join(' · ') : '—'}</td>
          <td className={`${cellClass} text-end`}><Button disabled={busyId === listing._id} onClick={() => onEdit(listing)} size="sm" type="button" variant="outline">{t('common.edit')}</Button></td>
        </tr>; })}
      </DataTable> : <Empty icon={PackageIcon}>{search ? t('dash.inventory.noMatch') : t('dash.inventory.empty')}</Empty>}
    </Panel>
  </Section>;
}
