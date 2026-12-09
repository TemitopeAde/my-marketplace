import { useMemo, useState } from 'react';
import { ArchiveIcon, CheckIcon, EyeIcon, HeartIcon, ImageIcon, MessageSquareIcon, PackageIcon, PlusIcon, SearchIcon, XIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { ListingStatus } from '@/lib/types';
import { COLLECTIONS, LISTING_STATUSES, formatDate, formatPrice, type AdminCategory, type AdminListing } from '../data';
import { ConfirmButton, DataTable, Empty, Field, FilterTabs, Panel, Section, Select, SortButton, StatusBadge, TablePager, TableSkeleton, TextArea, TextInput, Toolbar, cellClass, rowClass, useServerTable } from '../ui';
import { ListingFiltersDialog, defaultListingFilters, type ListingFilters } from './listing-filters-dialog';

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
  const [rejecting, setRejecting] = useState<{ listing: AdminListing; reason: string } | null>(null);

  const filters: ListingFilters = { status: filter, categoryId, fromDate, toDate, sortBy, sortOrder };
  function applyFilters(next: ListingFilters) {
    onFilterChange(next.status as ListingFilter);
    setCategoryId(next.categoryId);
    setFromDate(next.fromDate);
    setToDate(next.toDate);
    setSortBy(next.sortBy);
    setSortOrder(next.sortOrder);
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
  const sort = (field: string) => { setSortOrder(sortBy === field && sortOrder === 'ASC' ? 'DESC' : 'ASC'); setSortBy(field); setPage(0); };
  const selectedListings = visible.filter((item) => selected.includes(item._id));
  const allSelected = visible.length > 0 && visible.every((item) => selected.includes(item._id));
  const someSelected = !allSelected && visible.some((item) => selected.includes(item._id));
  const bulk = (status: ListingStatus) => void onBulkStatus(selectedListings, status).then(() => { setSelected([]); refresh(); });
  const filtersDirty = categoryId || fromDate || toDate || sortBy !== defaultListingFilters.sortBy || sortOrder !== defaultListingFilters.sortOrder;

  return (
    <Section
      actions={<Button onClick={onCreate} size="lg" type="button"><PlusIcon />New listing</Button>}
      description="Review, approve, edit, and retire every listing on the marketplace."
      title="Listings"
    >
      <FilterTabs
        onChange={(next) => { setPage(0); onFilterChange(next); }}
        options={[{ value: 'ALL' as ListingFilter, label: 'All', count: counts.ALL }, ...LISTING_STATUSES.map((status) => ({ value: status as ListingFilter, label: status.charAt(0) + status.slice(1).toLowerCase(), count: counts[status] ?? 0 }))]}
        value={filter}
      />

      <Toolbar>
        <div className="relative min-w-56 flex-1">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <TextInput aria-label="Search listings" className="pl-8" onChange={(event) => { setPage(0); onSearchChange(event.target.value); }} placeholder="Search listings…" type="search" value={search} />
        </div>
        <Select aria-label="Search field" className="w-auto" onValueChange={(value) => { setSearchField(value); setPage(0); }} options={[{ value: 'title', label: 'Title' }, { value: 'sellerName', label: 'Seller' }, { value: 'city', label: 'City' }, { value: 'location', label: 'Location' }]} value={searchField} />
        <Select aria-label="Filter by category" className="w-auto" onValueChange={(value) => { setCategoryId(value); setPage(0); }} options={[{ value: '', label: 'All categories' }, ...categories.map((category) => ({ value: category.slug ?? category._id, label: category.title ?? 'Untitled' }))]} value={categoryId} />
        <ListingFiltersDialog categories={categories} onApply={applyFilters} value={filters} />
        {filtersDirty ? <Button className="h-9" onClick={() => applyFilters({ ...defaultListingFilters, status: filter })} type="button" variant="ghost"><XIcon />Reset</Button> : null}
      </Toolbar>
      {fromDate || toDate ? <p className="-mt-2 text-xs text-muted-foreground">Created {fromDate ? `after ${fromDate}` : ''}{fromDate && toDate ? ' and ' : ''}{toDate ? `before ${toDate}` : ''}</p> : null}

      {selected.length ? (
        <div className="sticky top-3 z-10 flex flex-wrap items-center gap-2 rounded-xl bg-foreground px-4 py-2.5 text-sm text-background shadow-lg animate-in fade-in-0 slide-in-from-top-1">
          <span className="mr-2 font-medium tabular-nums">{selected.length} selected</span>
          <Button onClick={() => bulk('ACTIVE')} size="sm" type="button" variant="secondary"><CheckIcon />Approve / publish</Button>
          <Button onClick={() => bulk('ARCHIVED')} size="sm" type="button" variant="secondary"><ArchiveIcon />Archive</Button>
          <Button className="ml-auto text-background hover:bg-background/10 hover:text-background" onClick={() => setSelected([])} size="sm" type="button" variant="ghost">Clear</Button>
        </div>
      ) : null}

      <Panel padded={false}>
        {queryLoading ? <TableSkeleton /> : visible.length === 0 ? (
          <Empty icon={PackageIcon}>{listings.length === 0 ? 'No listings yet. Create the first one with “New listing”.' : 'No listings match these filters.'}</Empty>
        ) : (
          <DataTable
            headings={[
              <Checkbox aria-label="Select all visible listings" checked={allSelected} indeterminate={someSelected} onCheckedChange={(checked) => setSelected(checked ? [...new Set([...selected, ...visible.map((item) => item._id)])] : selected.filter((id) => !visible.some((item) => item._id === id)))} />,
              <SortButton field="title" label="Listing" onSort={sort} sortBy={sortBy} sortOrder={sortOrder} />,
              <SortButton field="price" label="Price" onSort={sort} sortBy={sortBy} sortOrder={sortOrder} />,
              'Status', 'Seller', 'Category', 'Engagement',
              <SortButton field="_createdDate" label="Created" onSort={sort} sortBy={sortBy} sortOrder={sortOrder} />,
              <span className="sr-only">Actions</span>,
            ]}
            minWidth={1100}
          >
            {visible.map((listing) => {
              const busy = busyId === listing._id;
              const status = listing.status ?? 'DRAFT';
              const cover = listing.coverImage || listing.images?.[0] || listing.image;
              const isSelected = selected.includes(listing._id);
              return (
                <tr className={`${rowClass} ${isSelected ? 'bg-primary/[0.04]' : ''}`} key={listing._id}>
                  <td className={`${cellClass} w-10`}><Checkbox aria-label={`Select ${listing.title || 'listing'}`} checked={isSelected} onCheckedChange={(checked) => setSelected(checked ? [...selected, listing._id] : selected.filter((id) => id !== listing._id))} /></td>
                  <td className={cellClass}>
                    <div className="flex items-center gap-3">
                      {cover ? <img alt="" className="size-11 rounded-lg object-cover ring-1 ring-foreground/10" src={cover} /> : <div className="grid size-11 place-items-center rounded-lg bg-muted text-muted-foreground"><ImageIcon className="size-4" /></div>}
                      <div className="min-w-0">
                        <button className="block max-w-56 cursor-pointer truncate text-left font-medium hover:text-primary" onClick={() => onEdit(listing)} type="button">{listing.title || 'Untitled'}</button>
                        <span className="block text-xs text-muted-foreground">{[listing.city, listing.country].filter(Boolean).join(', ') || '—'}</span>
                      </div>
                    </div>
                  </td>
                  <td className={`${cellClass} font-medium tabular-nums`}>{formatPrice(listing)}</td>
                  <td className={cellClass}>
                    <StatusBadge status={status} />
                    {listing.salePending ? <span className="mt-1 block text-xs text-muted-foreground">Sale pending</span> : null}
                    {status === 'REJECTED' && listing.rejectionReason ? <span className="mt-1 block max-w-40 truncate text-xs text-muted-foreground" title={listing.rejectionReason}>{listing.rejectionReason}</span> : null}
                  </td>
                  <td className={cellClass}>{listing.sellerName || '—'}</td>
                  <td className={`${cellClass} text-muted-foreground`}>{categoryName(listing.categoryId)}</td>
                  <td className={`${cellClass} text-xs text-muted-foreground`}>
                    <div className="flex items-center gap-3 tabular-nums">
                      <span className="inline-flex items-center gap-1" title="Views"><EyeIcon className="size-3.5" />{listing.views ?? 0}</span>
                      <span className="inline-flex items-center gap-1" title="Saves"><HeartIcon className="size-3.5" />{listing.favoriteCount ?? 0}</span>
                      <span className="inline-flex items-center gap-1" title="Messages"><MessageSquareIcon className="size-3.5" />{listing.messageCount ?? 0}</span>
                    </div>
                  </td>
                  <td className={`${cellClass} whitespace-nowrap text-muted-foreground`}>{formatDate(listing.createdAt ?? listing._createdDate)}</td>
                  <td className={cellClass}>
                    <div className="flex flex-wrap justify-end gap-1">
                      {status === 'PENDING' ? (
                        <>
                          <Button disabled={busy} onClick={() => void onStatus(listing, 'ACTIVE').then(refresh)} size="sm" type="button"><CheckIcon />Approve</Button>
                          <Button disabled={busy} onClick={() => setRejecting({ listing, reason: '' })} size="sm" type="button" variant="outline">Reject</Button>
                        </>
                      ) : null}
                      {status === 'ACTIVE' ? <Button disabled={busy} onClick={() => void onStatus(listing, 'SOLD').then(refresh)} size="sm" type="button" variant="outline">Mark sold</Button> : null}
                      {status === 'ACTIVE' || status === 'SOLD' ? <Button disabled={busy} onClick={() => void onStatus(listing, 'ARCHIVED').then(refresh)} size="sm" type="button" variant="outline">Archive</Button> : null}
                      {status === 'ARCHIVED' || status === 'REJECTED' || status === 'DRAFT' || status === 'SOLD' ? <Button disabled={busy} onClick={() => void onStatus(listing, 'ACTIVE').then(refresh)} size="sm" type="button" variant="outline">Publish</Button> : null}
                      <Button disabled={busy} onClick={() => onEdit(listing)} size="sm" type="button" variant="ghost">Edit</Button>
                      <ConfirmButton
                        confirmLabel="Delete listing" description={`“${listing.title || 'Untitled'}” will be permanently removed. This cannot be undone.`}
                        disabled={busy} label="Delete" onConfirm={() => void onDelete(listing).then(refresh)} title="Delete this listing?" variant="ghost"
                      />
                    </div>
                  </td>
                </tr>
              );
            })}
          </DataTable>
        )}
      </Panel>
      <TablePager hasMore={hasMore} loading={queryLoading} onPage={setPage} page={page} />

      <Dialog onOpenChange={(open) => { if (!open) setRejecting(null); }} open={rejecting !== null}>
        <DialogContent className="gap-5 p-6 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-lg">Reject listing</DialogTitle>
            <DialogDescription>“{rejecting?.listing.title || 'Untitled'}” will be marked rejected. The seller sees the reason below.</DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            id="reject-listing"
            onSubmit={(event) => {
              event.preventDefault();
              if (!rejecting) return;
              const { listing, reason } = rejecting;
              void onStatus(listing, 'REJECTED', reason.trim()).then(() => { setRejecting(null); refresh(); });
            }}
          >
            <Field hint="Optional, but it helps the seller fix and resubmit." label="Reason">
              <TextArea autoFocus className="min-h-24" onChange={(event) => setRejecting((current) => current && { ...current, reason: event.target.value })} placeholder="e.g. Photos don’t match the description" value={rejecting?.reason ?? ''} />
            </Field>
          </form>
          <DialogFooter>
            <Button onClick={() => setRejecting(null)} type="button" variant="outline">Cancel</Button>
            <Button disabled={!rejecting || busyId === rejecting.listing._id} form="reject-listing" type="submit" variant="destructive">Reject listing</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Section>
  );
}
