import { useMemo, useState } from 'react';
import { dashboard } from '@wix/dashboard';
import { Button } from '@/components/ui/button';
import type { ListingStatus } from '@/lib/types';
import { COLLECTIONS, LISTING_STATUSES, formatDate, formatPrice, type AdminCategory, type AdminListing } from '../data';
import { ConfirmButton, DataTable, Empty, FilterTabs, Panel, Section, SortButton, StatusBadge, TablePager, TextInput, cellClass, rowClass, useServerTable } from '../ui';

export type ListingFilter = 'ALL' | ListingStatus;

type Props = {
  listings: AdminListing[];
  categories: AdminCategory[];
  filter: ListingFilter;
  onFilterChange: (filter: ListingFilter) => void;
  search: string;
  onSearchChange: (search: string) => void;
  busyId: string | null;
  onCreate: () => void;
  onEdit: (listing: AdminListing) => void;
  onStatus: (listing: AdminListing, status: ListingStatus, rejectionReason?: string) => Promise<void>;
  onDelete: (listing: AdminListing) => Promise<void>;
  onBulkStatus: (listings: AdminListing[], status: ListingStatus) => Promise<void>;
};

export function ListingsSection({ listings, categories, filter, onFilterChange, search, onSearchChange, busyId, onCreate, onEdit, onStatus, onDelete, onBulkStatus }: Props) {
  const [categoryId, setCategoryId] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [searchField, setSearchField] = useState('title');
  const [sortBy, setSortBy] = useState('_createdDate');
  const [sortOrder, setSortOrder] = useState<'ASC' | 'DESC'>('DESC');
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<string[]>([]);
  const [rejecting, setRejecting] = useState<{ id: string; reason: string } | null>(null);

  async function openFilters() {
    const { modalClosed } = dashboard.openModal({ modalId: '574f66d0-6d60-4a1c-b7bd-4f47ca3c0425', params: { filters: { status: filter, categoryId, fromDate, toDate, sortBy, sortOrder } } });
    const result = await modalClosed as ({ clear?: boolean } & { status?: string; categoryId?: string; fromDate?: string; toDate?: string; sortBy?: string; sortOrder?: 'ASC' | 'DESC' }) | undefined;
    if (!result) return;
    onFilterChange((result.clear ? 'ALL' : result.status || 'ALL') as ListingFilter);
    setCategoryId(result.clear ? '' : result.categoryId ?? '');
    setFromDate(result.clear ? '' : result.fromDate ?? '');
    setToDate(result.clear ? '' : result.toDate ?? '');
    setSortBy(result.clear ? '_createdDate' : result.sortBy ?? '_createdDate');
    setSortOrder(result.clear ? 'DESC' : result.sortOrder ?? 'DESC');
    setPage(0);
  }

  const counts = useMemo(() => {
    const result: Record<string, number> = { ALL: listings.length };
    for (const listing of listings) result[listing.status ?? 'DRAFT'] = (result[listing.status ?? 'DRAFT'] ?? 0) + 1;
    return result;
  }, [listings]);

  const { items: visible, loading: queryLoading, hasMore, refresh } = useServerTable<AdminListing>(COLLECTIONS.listings, {
    search, searchField, sortBy, sortOrder, page, pageSize: 25, dateField: '_createdDate', fromDate, toDate,
    filters: { status: filter === 'ALL' ? undefined : filter, categoryId: categoryId || undefined },
  });

  const categoryName = (id?: string) => categories.find((category) => category.slug === id)?.title ?? id ?? '—';

  return (
    <Section
      actions={<Button onClick={onCreate} type="button">New listing</Button>}
      description="Review, approve, edit, and retire every listing on the marketplace."
      title="Listings"
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <FilterTabs
          onChange={(next) => { setPage(0); onFilterChange(next); }}
          options={[{ value: 'ALL' as ListingFilter, label: 'All', count: counts.ALL }, ...LISTING_STATUSES.map((status) => ({ value: status as ListingFilter, label: status.charAt(0) + status.slice(1).toLowerCase(), count: counts[status] ?? 0 }))]}
          value={filter}
        />
        <div className="flex gap-2">
          <TextInput aria-label="Search listings" className="w-56" onChange={(event) => { setPage(0); onSearchChange(event.target.value); }} placeholder="Search listings" type="search" value={search} />
          <select aria-label="Search field" className="rounded-lg border border-input bg-background px-2 text-sm" onChange={(event) => { setSearchField(event.target.value); setPage(0); }} value={searchField}><option value="title">Title</option><option value="sellerName">Seller</option><option value="city">City</option><option value="location">Location</option></select>
          <select aria-label="Filter by category" className="rounded-lg border border-input bg-background px-3 text-sm" onChange={(event) => { setCategoryId(event.target.value); setPage(0); }} value={categoryId}>
            <option value="">All categories</option>
            {categories.map((category) => <option key={category._id} value={category.slug}>{category.title}</option>)}
          </select>
          <Button onClick={() => void openFilters()} size="sm" type="button" variant="outline">More filters</Button>
        </div>
      </div>
      <div className="flex flex-wrap items-end gap-2 text-sm">
        <span className="text-xs text-muted-foreground">{fromDate || toDate ? `Date range: ${fromDate || 'any'} — ${toDate || 'any'}` : 'Use More filters for date ranges and sort options.'}</span>
      </div>
      {selected.length ? <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-card p-3 text-sm"><span>{selected.length} selected</span><Button onClick={() => void onBulkStatus(visible.filter((item) => selected.includes(item._id)), 'ACTIVE').then(() => { setSelected([]); refresh(); })} size="sm" type="button">Approve / publish</Button><Button onClick={() => void onBulkStatus(visible.filter((item) => selected.includes(item._id)), 'ARCHIVED').then(() => { setSelected([]); refresh(); })} size="sm" type="button" variant="outline">Archive</Button><Button onClick={() => setSelected([])} size="sm" type="button" variant="ghost">Clear</Button></div> : null}

      <Panel padded={false}>
        {queryLoading ? <p className="p-6 text-center text-sm text-muted-foreground">Searching listings…</p> : visible.length === 0 ? (
          <Empty>{listings.length === 0 ? 'No listings yet. Create the first one with “New listing”.' : 'No listings match these filters.'}</Empty>
        ) : (
          <DataTable headings={['', <SortButton field="title" label="Listing" onSort={(field) => { setSortOrder(sortBy === field && sortOrder === 'ASC' ? 'DESC' : 'ASC'); setSortBy(field); setPage(0); }} sortBy={sortBy} sortOrder={sortOrder} />, <SortButton field="price" label="Price" onSort={(field) => { setSortOrder(sortBy === field && sortOrder === 'ASC' ? 'DESC' : 'ASC'); setSortBy(field); setPage(0); }} sortBy={sortBy} sortOrder={sortOrder} />, 'Status', 'Seller', 'Category', 'Stats', <SortButton field="_createdDate" label="Created" onSort={(field) => { setSortOrder(sortBy === field && sortOrder === 'ASC' ? 'DESC' : 'ASC'); setSortBy(field); setPage(0); }} sortBy={sortBy} sortOrder={sortOrder} />, 'Actions']} minWidth={1100}>
            <tr className={rowClass}><td className={cellClass}><input aria-label="Select all visible listings" checked={visible.length > 0 && visible.every((item) => selected.includes(item._id))} onChange={(event) => setSelected(event.target.checked ? [...new Set([...selected, ...visible.map((item) => item._id)])] : selected.filter((id) => !visible.some((item) => item._id === id)))} type="checkbox" /></td><td className={cellClass} colSpan={8}>Select listings for bulk actions</td></tr>
            {visible.map((listing) => {
              const busy = busyId === listing._id;
              const status = listing.status ?? 'DRAFT';
              const cover = listing.coverImage || listing.images?.[0] || listing.image;
              return (
                <tr className={rowClass} key={listing._id}>
                  <td className={cellClass}><input aria-label={`Select ${listing.title || 'listing'}`} checked={selected.includes(listing._id)} onChange={(event) => setSelected(event.target.checked ? [...selected, listing._id] : selected.filter((id) => id !== listing._id))} type="checkbox" /></td>
                  <td className={cellClass}>
                    <div className="flex items-center gap-3">
                      {cover ? <img alt="" className="size-10 rounded-md object-cover" src={cover} /> : <div className="size-10 rounded-md bg-muted" />}
                      <div className="min-w-0">
                        <button className="block max-w-56 truncate text-left font-medium hover:underline" onClick={() => onEdit(listing)} type="button">{listing.title || 'Untitled'}</button>
                        <span className="block text-xs text-muted-foreground">{[listing.city, listing.country].filter(Boolean).join(', ') || '—'}</span>
                      </div>
                    </div>
                  </td>
                  <td className={cellClass}>{formatPrice(listing)}</td>
                  <td className={cellClass}>
                    <StatusBadge status={status} />
                    {listing.salePending ? <span className="mt-1 block text-xs text-muted-foreground">Sale pending</span> : null}
                    {status === 'REJECTED' && listing.rejectionReason ? <span className="mt-1 block max-w-40 truncate text-xs text-muted-foreground" title={listing.rejectionReason}>{listing.rejectionReason}</span> : null}
                  </td>
                  <td className={cellClass}>{listing.sellerName || '—'}</td>
                  <td className={cellClass}>{categoryName(listing.categoryId)}</td>
                  <td className={`${cellClass} text-xs text-muted-foreground`}>
                    {listing.views ?? 0} views<br />{listing.favoriteCount ?? 0} saves · {listing.messageCount ?? 0} msgs
                  </td>
                  <td className={`${cellClass} text-muted-foreground`}>{formatDate(listing.createdAt ?? listing._createdDate)}</td>
                  <td className={cellClass}>
                    {rejecting?.id === listing._id ? (
                      <form
                        className="flex items-center gap-2"
                        onSubmit={(event) => { event.preventDefault(); void onStatus(listing, 'REJECTED', rejecting.reason.trim()).then(() => { setRejecting(null); refresh(); }); }}
                      >
                        <TextInput autoFocus className="w-44 py-1" onChange={(event) => setRejecting({ id: listing._id, reason: event.target.value })} placeholder="Reason shown to seller" value={rejecting.reason} />
                        <Button disabled={busy} size="sm" type="submit" variant="destructive">Reject</Button>
                        <Button onClick={() => setRejecting(null)} size="sm" type="button" variant="ghost">Cancel</Button>
                      </form>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {status === 'PENDING' ? (
                          <>
                            <Button disabled={busy} onClick={() => void onStatus(listing, 'ACTIVE').then(refresh)} size="sm" type="button">Approve</Button>
                            <Button disabled={busy} onClick={() => setRejecting({ id: listing._id, reason: '' })} size="sm" type="button" variant="outline">Reject</Button>
                          </>
                        ) : null}
                        {status === 'ACTIVE' ? <Button disabled={busy} onClick={() => void onStatus(listing, 'SOLD').then(refresh)} size="sm" type="button" variant="outline">Mark sold</Button> : null}
                        {status === 'ACTIVE' || status === 'SOLD' ? <Button disabled={busy} onClick={() => void onStatus(listing, 'ARCHIVED').then(refresh)} size="sm" type="button" variant="outline">Archive</Button> : null}
                        {status === 'ARCHIVED' || status === 'REJECTED' || status === 'DRAFT' || status === 'SOLD' ? <Button disabled={busy} onClick={() => void onStatus(listing, 'ACTIVE').then(refresh)} size="sm" type="button" variant="outline">Publish</Button> : null}
                        <Button disabled={busy} onClick={() => onEdit(listing)} size="sm" type="button" variant="ghost">Edit</Button>
                        <ConfirmButton confirmLabel="Delete?" disabled={busy} label="Delete" onConfirm={() => void onDelete(listing).then(refresh)} />
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </DataTable>
        )}
      </Panel>
      <TablePager hasMore={hasMore} loading={queryLoading} onPage={setPage} page={page} />
    </Section>
  );
}
