import { useMemo, useState } from 'react';
import { Menu } from '@base-ui/react/menu';
import { ArchiveIcon, CheckIcon, EllipsisVerticalIcon, EyeIcon, HeartIcon, ImageIcon, Loader2Icon, PackageIcon, PlusIcon, SearchIcon, XIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import type { ListingStatus } from '@/lib/types';
import { COLLECTIONS, LISTING_STATUSES, formatDate, formatPrice, type AdminCategory, type AdminListing } from '../data';
import { DataTable, Empty, Field, FilterTabs, Panel, Section, Select, SortButton, StatusBadge, TablePager, TableSkeleton, TextArea, TextInput, Toolbar, cellClass, rowClass, useServerTable } from '../ui';
import { ListingFiltersDialog, defaultListingFilters, type ListingFilters } from './listing-filters-dialog';
import { categoryTitle } from '@/lib/categories';
import { formatNumber, t } from '@/lib/i18n';

/** "Created after …", "Created before …" or "Created between … and …" for a date-range filter. */
export function createdRangeLabel(fromDate: string, toDate: string): string {
  const day = (value: string) => formatDate(`${value}T00:00:00`);
  if (fromDate && toDate) return t('dash.range.between', { from: day(fromDate), to: day(toDate) });
  return fromDate ? t('dash.range.after', { from: day(fromDate) }) : t('dash.range.before', { to: day(toDate) });
}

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
  const [bulkStatus, setBulkStatus] = useState<ListingStatus | null>(null);
  const [categoryId, setCategoryId] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [searchField, setSearchField] = useState('title');
  const [sortBy, setSortBy] = useState('_createdDate');
  const [sortOrder, setSortOrder] = useState<'ASC' | 'DESC'>('DESC');
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<string[]>([]);
  const [rejecting, setRejecting] = useState<{ listing: AdminListing; reason: string } | null>(null);
  const [deleting, setDeleting] = useState<AdminListing | null>(null);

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

  const categoryName = (id?: string) => {
    const category = categories.find((item) => item.slug === id);
    return category ? categoryTitle({ slug: category.slug ?? '', title: category.title }) : id ?? '—';
  };
  const topCategories = categories.filter((category) => !category.parentSlug);
  const sort = (field: string) => { setSortOrder(sortBy === field && sortOrder === 'ASC' ? 'DESC' : 'ASC'); setSortBy(field); setPage(0); };
  const selectedListings = visible.filter((item) => selected.includes(item._id));
  const allSelected = visible.length > 0 && visible.every((item) => selected.includes(item._id));
  const someSelected = !allSelected && visible.some((item) => selected.includes(item._id));
  const bulkBusy = busyId === 'bulk-listings';
  const bulk = (status: ListingStatus) => {
    setBulkStatus(status);
    void onBulkStatus(selectedListings, status).then(() => { setSelected([]); refresh(); }).finally(() => setBulkStatus(null));
  };
  const filtersDirty = categoryId || fromDate || toDate || sortBy !== defaultListingFilters.sortBy || sortOrder !== defaultListingFilters.sortOrder;

  return (
    <Section
      actions={<Button onClick={onCreate} size="lg" type="button"><PlusIcon />{t('dash.newListing')}</Button>}
      description={t('dash.listings.description')}
      title={t('dash.nav.listings')}
    >
      <FilterTabs
        onChange={(next) => { setPage(0); onFilterChange(next); }}
        options={[{ value: 'ALL' as ListingFilter, label: t('dash.filter.all'), count: counts.ALL }, ...LISTING_STATUSES.map((status) => ({ value: status as ListingFilter, label: t(`status.${status}`), count: counts[status] ?? 0 }))]}
        value={filter}
      />

      <Toolbar>
        <div className="relative min-w-56 flex-1">
          <SearchIcon className="pointer-events-none absolute top-1/2 start-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <TextInput aria-label={t('dash.listings.search')} className="ps-8" onChange={(event) => { setPage(0); onSearchChange(event.target.value); }} placeholder={t('dash.listings.searchPlaceholder')} type="search" value={search} />
        </div>
        <Select aria-label={t('dash.searchField')} className="w-auto" onValueChange={(value) => { setSearchField(value); setPage(0); }} options={[{ value: 'title', label: t('dash.field.title') }, { value: 'sellerName', label: t('common.seller') }, { value: 'city', label: t('dash.field.city') }, { value: 'location', label: t('dash.field.location') }]} value={searchField} />
        <Select aria-label={t('dash.filterByCategory')} className="w-auto" onValueChange={(value) => { setCategoryId(value); setPage(0); }} options={[{ value: '', label: t('dash.allCategories') }, ...topCategories.map((category) => ({ value: category.slug ?? category._id, label: categoryTitle({ slug: category.slug ?? '', title: category.title }) || t('dash.untitled') }))]} value={categoryId} />
        <ListingFiltersDialog categories={topCategories} onApply={applyFilters} value={filters} />
        {filtersDirty ? <Button className="h-9" onClick={() => applyFilters({ ...defaultListingFilters, status: filter })} type="button" variant="ghost"><XIcon />{t('dash.action.reset')}</Button> : null}
      </Toolbar>
      {fromDate || toDate ? <p className="-mt-2 text-xs text-muted-foreground">{createdRangeLabel(fromDate, toDate)}</p> : null}

      {selected.length ? (
        <div className="sticky top-3 z-10 flex flex-wrap items-center gap-2 rounded-xl bg-foreground px-4 py-2.5 text-sm text-background shadow-lg animate-in fade-in-0 slide-in-from-top-1">
          <span className="me-2 font-medium tabular-nums">{t('dash.selectedCount', { count: selected.length })}</span>
          <Button aria-busy={bulkBusy && bulkStatus === 'ACTIVE'} disabled={bulkBusy} onClick={() => bulk('ACTIVE')} size="sm" type="button" variant="secondary">{bulkBusy && bulkStatus === 'ACTIVE' ? <Loader2Icon className="animate-spin" /> : <CheckIcon />}{t('dash.listings.approvePublish')}</Button>
          <Button aria-busy={bulkBusy && bulkStatus === 'ARCHIVED'} disabled={bulkBusy} onClick={() => bulk('ARCHIVED')} size="sm" type="button" variant="secondary">{bulkBusy && bulkStatus === 'ARCHIVED' ? <Loader2Icon className="animate-spin" /> : <ArchiveIcon />}{t('dash.action.archive')}</Button>
          <Button className="ms-auto text-background hover:bg-background/10 hover:text-background" onClick={() => setSelected([])} size="sm" type="button" variant="ghost">{t('dash.action.clear')}</Button>
        </div>
      ) : null}

      <Panel padded={false}>
        {queryLoading ? <TableSkeleton /> : visible.length === 0 ? (
          <Empty icon={PackageIcon}>{listings.length === 0 ? t('dash.listings.empty', { action: t('dash.newListing') }) : t('dash.listings.noMatch')}</Empty>
        ) : (
          <DataTable
            headings={[
              <Checkbox aria-label={t('dash.listings.selectAll')} checked={allSelected} indeterminate={someSelected} onCheckedChange={(checked) => setSelected(checked ? [...new Set([...selected, ...visible.map((item) => item._id)])] : selected.filter((id) => !visible.some((item) => item._id === id)))} />,
              <SortButton field="title" label={t('common.listing')} onSort={sort} sortBy={sortBy} sortOrder={sortOrder} />,
              <SortButton field="price" label={t('dash.field.price')} onSort={sort} sortBy={sortBy} sortOrder={sortOrder} />,
              t('dash.field.status'), t('common.seller'), t('dash.field.category'), t('dash.field.engagement'),
              <SortButton field="_createdDate" label={t('dash.field.created')} onSort={sort} sortBy={sortBy} sortOrder={sortOrder} />,
              <span className="sr-only">{t('dash.actions')}</span>,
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
                  <td className={`${cellClass} w-10`}><Checkbox aria-label={t('dash.selectItem', { name: listing.title || t('common.listing') })} checked={isSelected} onCheckedChange={(checked) => setSelected(checked ? [...selected, listing._id] : selected.filter((id) => id !== listing._id))} /></td>
                  <td className={cellClass}>
                    <div className="flex items-center gap-3">
                      {cover ? <img alt="" className="size-11 rounded-lg object-cover ring-1 ring-foreground/10" src={cover} /> : <div className="grid size-11 place-items-center rounded-lg bg-muted text-muted-foreground"><ImageIcon className="size-4" /></div>}
                      <div className="min-w-0">
                        <button className="block max-w-56 cursor-pointer truncate text-start font-medium hover:text-primary" onClick={() => onEdit(listing)} type="button">{listing.title || t('dash.untitled')}</button>
                        <span className="block text-xs text-muted-foreground">{[listing.city, listing.country].filter(Boolean).join(', ') || '—'}</span>
                      </div>
                    </div>
                  </td>
                  <td className={`${cellClass} font-medium tabular-nums`}>{formatPrice(listing)}</td>
                  <td className={cellClass}>
                    <StatusBadge status={status} />
                    {listing.salePending ? <span className="mt-1 block text-xs text-muted-foreground">{t('dash.listings.salePending')}</span> : null}
                    {status === 'REJECTED' && listing.rejectionReason ? <span className="mt-1 block max-w-40 truncate text-xs text-muted-foreground" title={listing.rejectionReason}>{listing.rejectionReason}</span> : null}
                  </td>
                  <td className={cellClass}>{listing.sellerName || '—'}</td>
                  <td className={`${cellClass} text-muted-foreground`}>{categoryName(listing.categoryId)}{listing.subcategoryId ? ` › ${categoryName(listing.subcategoryId)}` : ''}</td>
                  <td className={`${cellClass} text-xs text-muted-foreground`}>
                    <div className="flex items-center gap-3 tabular-nums">
                      <span className="inline-flex items-center gap-1" title={t('dash.metric.views')}><EyeIcon className="size-3.5" />{formatNumber(listing.views ?? 0)}</span>
                      <span className="inline-flex items-center gap-1" title={t('stats.savesLabel')}><HeartIcon className="size-3.5" />{formatNumber(listing.favoriteCount ?? 0)}</span>
                    </div>
                  </td>
                  <td className={`${cellClass} whitespace-nowrap text-muted-foreground`}>{formatDate(listing.createdAt ?? listing._createdDate)}</td>
                  <td className={`${cellClass} w-14`}>
                    <Menu.Root>
                      <Menu.Trigger
                        aria-label={t('dash.actionsFor', { name: listing.title || t('common.listing') })}
                        aria-busy={busy}
                        disabled={busy}
                        render={<Button size="icon" type="button" variant="ghost" />}
                      >
                        {busy ? <Loader2Icon className="size-4 animate-spin" /> : <EllipsisVerticalIcon className="size-4" />}
                      </Menu.Trigger>
                      <Menu.Portal>
                        <Menu.Positioner align="end" className="isolate z-50" sideOffset={4}>
                          <Menu.Popup className="relative isolate z-50 min-w-40 rounded-lg border bg-popover p-1 text-popover-foreground shadow-md outline-none">
                            {status === 'PENDING' ? <>
                              <Menu.Item className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-sm outline-none data-highlighted:bg-muted data-disabled:pointer-events-none data-disabled:opacity-50" disabled={busy} onClick={() => void onStatus(listing, 'ACTIVE').then(refresh)}><CheckIcon className="size-4" />{t('dash.approve')}</Menu.Item>
                              <Menu.Item className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-sm outline-none data-highlighted:bg-muted data-disabled:pointer-events-none data-disabled:opacity-50" disabled={busy} onClick={() => setRejecting({ listing, reason: '' })}>{t('dash.action.reject')}</Menu.Item>
                            </> : null}
                            {status === 'ACTIVE' ? <Menu.Item className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-sm outline-none data-highlighted:bg-muted data-disabled:pointer-events-none data-disabled:opacity-50" disabled={busy} onClick={() => void onStatus(listing, 'SOLD').then(refresh)}>{t('dash.action.markSold')}</Menu.Item> : null}
                            {status === 'ACTIVE' || status === 'SOLD' ? <Menu.Item className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-sm outline-none data-highlighted:bg-muted data-disabled:pointer-events-none data-disabled:opacity-50" disabled={busy} onClick={() => void onStatus(listing, 'ARCHIVED').then(refresh)}><ArchiveIcon className="size-4" />{t('dash.action.archive')}</Menu.Item> : null}
                            {status === 'ARCHIVED' || status === 'REJECTED' || status === 'DRAFT' || status === 'SOLD' ? <Menu.Item className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-sm outline-none data-highlighted:bg-muted data-disabled:pointer-events-none data-disabled:opacity-50" disabled={busy} onClick={() => void onStatus(listing, 'ACTIVE').then(refresh)}><CheckIcon className="size-4" />{t('dash.action.publish')}</Menu.Item> : null}
                            <Menu.Item className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-sm outline-none data-highlighted:bg-muted data-disabled:pointer-events-none data-disabled:opacity-50" disabled={busy} onClick={() => onEdit(listing)}>{t('common.edit')}</Menu.Item>
                            <Menu.Separator className="my-1 h-px bg-border" />
                            <Menu.Item className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-sm text-destructive outline-none data-highlighted:bg-destructive/10 data-disabled:pointer-events-none data-disabled:opacity-50" disabled={busy} onClick={() => setDeleting(listing)}>{t('dash.action.delete')}</Menu.Item>
                          </Menu.Popup>
                        </Menu.Positioner>
                      </Menu.Portal>
                    </Menu.Root>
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
            <DialogTitle className="text-lg">{t('dash.listings.rejectTitle')}</DialogTitle>
            <DialogDescription>{t('dash.listings.rejectDescription', { title: rejecting?.listing.title || t('dash.untitled') })}</DialogDescription>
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
            <Field hint={t('dash.listings.rejectHint')} label={t('dash.field.reason')}>
              <TextArea autoFocus className="min-h-24" onChange={(event) => setRejecting((current) => current && { ...current, reason: event.target.value })} placeholder={t('dash.listings.rejectPlaceholder')} value={rejecting?.reason ?? ''} />
            </Field>
          </form>
          <DialogFooter>
            <Button onClick={() => setRejecting(null)} type="button" variant="outline">{t('common.cancel')}</Button>
            <Button disabled={!rejecting || busyId === rejecting.listing._id} form="reject-listing" type="submit" variant="destructive">{t('dash.listings.rejectTitle')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog onOpenChange={(open) => { if (!open) setDeleting(null); }} open={deleting !== null}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('dash.listings.deleteTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('dash.listings.deleteDescription', { title: deleting?.title || t('dash.untitled') })}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction disabled={!deleting || busyId === deleting._id} onClick={() => {
              if (!deleting) return;
              void onDelete(deleting).then(() => { setDeleting(null); refresh(); });
            }} variant="destructive">{t('dash.listings.delete')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Section>
  );
}
