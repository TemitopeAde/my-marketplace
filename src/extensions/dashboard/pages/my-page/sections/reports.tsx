import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { COLLECTIONS, formatDate, type AdminListing, type AdminReport, type ReportStatus } from '../data';
import { Empty, FilterTabs, Panel, Section, StatusBadge, TablePager, TextInput, useServerTable } from '../ui';

type Filter = 'OPEN' | 'RESOLVED' | 'DISMISSED' | 'ALL';

type Props = {
  reports: AdminReport[];
  listings: AdminListing[];
  busyId: string | null;
  onResolve: (report: AdminReport, status: ReportStatus, resolution: string) => Promise<void>;
  onArchiveListing: (listing: AdminListing, report: AdminReport) => Promise<void>;
  onOpenListing: (listing: AdminListing) => void;
  onSaveNotes: (report: AdminReport, notes: string) => Promise<void>;
};

const reasonLabel = (reason?: string) => (reason ? reason.charAt(0) + reason.slice(1).toLowerCase().replace(/_/g, ' ') : 'Other');

export function ReportsSection({ reports, listings, busyId, onResolve, onArchiveListing, onOpenListing, onSaveNotes }: Props) {
  const [filter, setFilter] = useState<Filter>('OPEN');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [searchField, setSearchField] = useState('listingTitle');
  const [sortBy, setSortBy] = useState('_createdDate');
  const [sortOrder, setSortOrder] = useState<'ASC' | 'DESC'>('DESC');
  const [page, setPage] = useState(0);
  const count = (status: Filter) => status === 'ALL' ? reports.length : reports.filter((report) => (report.status ?? 'OPEN') === status).length;
  const { items: visible, loading: queryLoading, hasMore, refresh } = useServerTable<AdminReport>(COLLECTIONS.reports, {
    search, searchField, sortBy, sortOrder, page, pageSize: 25, dateField: '_createdDate', fromDate, toDate,
    filters: { status: filter === 'ALL' ? undefined : filter },
  });
  const listingById = useMemo(() => new Map(listings.map((listing) => [listing._id, listing])), [listings]);

  return (
    <Section description="Reports filed by members against listings. Resolve them by taking action or dismissing them." title="Reports">
      <FilterTabs
        onChange={(next) => { setFilter(next); setPage(0); }}
        options={(['OPEN', 'RESOLVED', 'DISMISSED', 'ALL'] as Filter[]).map((value) => ({ value, label: value === 'ALL' ? 'All' : value.charAt(0) + value.slice(1).toLowerCase(), count: count(value) }))}
        value={filter}
      />
      <div className="flex flex-wrap items-end gap-2">
        <TextInput aria-label="Search reports" className="sm:w-64" onChange={(event) => { setSearch(event.target.value); setPage(0); }} placeholder="Search reports" type="search" value={search} />
        <select aria-label="Search field" className="rounded-lg border border-input bg-background px-3 py-2 text-sm" onChange={(event) => { setSearchField(event.target.value); setPage(0); }} value={searchField}><option value="listingTitle">Listing</option><option value="reason">Reason</option><option value="description">Details</option></select>
        <select aria-label="Sort reports by" className="rounded-lg border border-input bg-background px-3 py-2 text-sm" onChange={(event) => { setSortBy(event.target.value); setPage(0); }} value={sortBy}><option value="_createdDate">Date</option><option value="reason">Reason</option><option value="listingTitle">Listing</option></select>
        <Button onClick={() => { setSortOrder(sortOrder === 'ASC' ? 'DESC' : 'ASC'); setPage(0); }} size="sm" type="button" variant="outline">{sortOrder === 'ASC' ? 'Oldest first' : 'Newest first'}</Button>
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">From<input className="rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground" onChange={(event) => { setFromDate(event.target.value); setPage(0); }} type="date" value={fromDate} /></label>
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">To<input className="rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground" onChange={(event) => { setToDate(event.target.value); setPage(0); }} type="date" value={toDate} /></label>
      </div>
      {queryLoading ? <Panel><p className="p-6 text-center text-sm text-muted-foreground">Searching reports…</p></Panel> : visible.length === 0 ? (
        <Panel><Empty>{filter === 'OPEN' ? 'No open reports. Nothing needs your attention.' : 'No reports here.'}</Empty></Panel>
      ) : (
        <div className="space-y-3">
          {visible.map((report) => {
            const listing = report.listingId ? listingById.get(report.listingId) : undefined;
            const status = report.status ?? 'OPEN';
            const busy = busyId === report._id;
            const note = notes[report._id] ?? '';
            return (
              <Panel key={report._id}>
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={status} />
                      <span className="font-medium">{reasonLabel(report.reason)}</span>
                      <span className="text-xs text-muted-foreground">· {formatDate(report.createdAt ?? report._createdDate)}</span>
                    </div>
                    <p className="text-sm">
                      Listing:{' '}
                      {listing ? (
                        <button className="font-medium hover:underline" onClick={() => onOpenListing(listing)} type="button">{listing.title || 'Untitled'}</button>
                      ) : (
                        <span className="text-muted-foreground">{report.listingTitle || 'Deleted listing'}</span>
                      )}
                      {listing ? <> <StatusBadge status={listing.status} /></> : null}
                    </p>
                    {report.description ? <p className="text-sm text-muted-foreground">“{report.description}”</p> : null}
                    {report.moderatorNotes ? <p className="text-sm"><span className="text-muted-foreground">Moderator notes:</span> {report.moderatorNotes}</p> : null}
                    {status !== 'OPEN' && report.resolution ? <p className="text-sm"><span className="text-muted-foreground">Resolution:</span> {report.resolution}</p> : null}
                  </div>
                  {status === 'OPEN' ? (
                    <div className="flex w-full flex-col gap-2 lg:w-80">
                      <TextInput aria-label="Resolution note" onChange={(event) => setNotes({ ...notes, [report._id]: event.target.value })} placeholder="Resolution note (optional)" value={note} />
                        <Button disabled={busy} onClick={() => void onSaveNotes(report, note).then(refresh)} size="sm" type="button" variant="outline">Save moderator note</Button>
                      <div className="flex flex-wrap gap-1">
                        {listing && listing.status !== 'ARCHIVED' ? (
                          <Button disabled={busy} onClick={() => void onArchiveListing(listing, { ...report, resolution: note || 'Listing archived' }).then(refresh)} size="sm" type="button" variant="destructive">Archive listing</Button>
                        ) : null}
                        <Button disabled={busy} onClick={() => void onResolve(report, 'RESOLVED', note || 'Resolved').then(refresh)} size="sm" type="button">Resolve</Button>
                        <Button disabled={busy} onClick={() => void onResolve(report, 'DISMISSED', note || 'No action needed').then(refresh)} size="sm" type="button" variant="outline">Dismiss</Button>
                      </div>
                    </div>
                  ) : (
                    <Button disabled={busy} onClick={() => void onResolve(report, 'OPEN', '').then(refresh)} size="sm" type="button" variant="ghost">Reopen</Button>
                  )}
                </div>
              </Panel>
            );
          })}
        </div>
      )}
      <TablePager hasMore={hasMore} loading={queryLoading} onPage={setPage} page={page} />
    </Section>
  );
}
