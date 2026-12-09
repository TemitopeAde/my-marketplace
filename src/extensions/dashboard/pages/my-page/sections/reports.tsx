import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { COLLECTIONS, formatDate, type AdminListing, type AdminReport, type ReportStatus } from '../data';
import { Select, Toolbar, TableSkeleton, Empty, FilterTabs, Panel, Section, StatusBadge, TablePager, TextInput, useServerTable } from '../ui';
import { t } from '@/lib/i18n';
import { reportReasonLabel } from './overview';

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
    <Section description={t('dash.reports.description')} title={t('dash.nav.reports')}>
      <FilterTabs
        onChange={(next) => { setFilter(next); setPage(0); }}
        options={(['OPEN', 'RESOLVED', 'DISMISSED', 'ALL'] as Filter[]).map((value) => ({ value, label: value === 'ALL' ? t('dash.filter.all') : t(`status.${value}`), count: count(value) }))}
        value={filter}
      />
      <Toolbar>
        <TextInput aria-label={t('dash.reports.search')} className="sm:w-64" onChange={(event) => { setSearch(event.target.value); setPage(0); }} placeholder={t('dash.reports.search')} type="search" value={search} />
        <Select aria-label={t('dash.searchField')} className="w-auto" onValueChange={(value) => { setSearchField(value); setPage(0); }} options={[{ value: 'listingTitle', label: t('common.listing') }, { value: 'reason', label: t('dash.field.reason') }, { value: 'description', label: t('dash.field.details') }]} value={searchField} />
        <Select aria-label={t('dash.reports.sortBy')} className="w-auto" onValueChange={(value) => { setSortBy(value); setPage(0); }} options={[{ value: '_createdDate', label: t('dash.field.date') }, { value: 'reason', label: t('dash.field.reason') }, { value: 'listingTitle', label: t('common.listing') }]} value={sortBy} />
        <Button className="h-9 bg-background shadow-xs" onClick={() => { setSortOrder(sortOrder === 'ASC' ? 'DESC' : 'ASC'); setPage(0); }} type="button" variant="outline">{sortOrder === 'ASC' ? t('dash.sort.oldest') : t('sort.newest')}</Button>
        <div className="ms-auto flex items-center gap-2 text-xs text-muted-foreground">
          <TextInput aria-label={t('dash.reports.from')} className="w-38" onChange={(event) => { setFromDate(event.target.value); setPage(0); }} type="date" value={fromDate} />
          <span>{t('dash.range.to')}</span>
          <TextInput aria-label={t('dash.reports.to')} className="w-38" onChange={(event) => { setToDate(event.target.value); setPage(0); }} type="date" value={toDate} />
        </div>
      </Toolbar>
      {queryLoading ? <Panel padded={false}><TableSkeleton rows={4} /></Panel> : visible.length === 0 ? (
        <Panel><Empty>{filter === 'OPEN' ? t('dash.overview.reportsEmpty') : t('dash.reports.empty')}</Empty></Panel>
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
                      <span className="font-medium">{reportReasonLabel(report.reason)}</span>
                      <span className="text-xs text-muted-foreground">· {formatDate(report.createdAt ?? report._createdDate)}</span>
                    </div>
                    <p className="text-sm">
                      {t('dash.reports.listingLabel')}{' '}
                      {listing ? (
                        <button className="font-medium hover:underline" onClick={() => onOpenListing(listing)} type="button">{listing.title || t('dash.untitled')}</button>
                      ) : (
                        <span className="text-muted-foreground">{report.listingTitle || t('dash.reports.deletedListing')}</span>
                      )}
                      {listing ? <> <StatusBadge status={listing.status} /></> : null}
                    </p>
                    {report.description ? <p className="text-sm text-muted-foreground">{t('dash.quoted', { text: report.description })}</p> : null}
                    {report.moderatorNotes ? <p className="text-sm"><span className="text-muted-foreground">{t('dash.reports.moderatorNotes')}</span> {report.moderatorNotes}</p> : null}
                    {status !== 'OPEN' && report.resolution ? <p className="text-sm"><span className="text-muted-foreground">{t('dash.reports.resolution')}</span> {report.resolution}</p> : null}
                  </div>
                  {status === 'OPEN' ? (
                    <div className="flex w-full flex-col gap-2 lg:w-80">
                      <TextInput aria-label={t('dash.reports.resolutionNote')} onChange={(event) => setNotes({ ...notes, [report._id]: event.target.value })} placeholder={t('dash.reports.resolutionNotePlaceholder')} value={note} />
                        <Button disabled={busy} onClick={() => void onSaveNotes(report, note).then(refresh)} size="sm" type="button" variant="outline">{t('dash.reports.saveNote')}</Button>
                      <div className="flex flex-wrap gap-1">
                        {listing && listing.status !== 'ARCHIVED' ? (
                          <Button disabled={busy} onClick={() => void onArchiveListing(listing, { ...report, resolution: note || t('dash.reports.archivedResolution') }).then(refresh)} size="sm" type="button" variant="destructive">{t('dash.reports.archiveListing')}</Button>
                        ) : null}
                        <Button disabled={busy} onClick={() => void onResolve(report, 'RESOLVED', note || t('dash.reports.resolvedDefault')).then(refresh)} size="sm" type="button">{t('dash.reports.resolve')}</Button>
                        <Button disabled={busy} onClick={() => void onResolve(report, 'DISMISSED', note || t('dash.reports.dismissedDefault')).then(refresh)} size="sm" type="button" variant="outline">{t('dash.reports.dismiss')}</Button>
                      </div>
                    </div>
                  ) : (
                    <Button disabled={busy} onClick={() => void onResolve(report, 'OPEN', '').then(refresh)} size="sm" type="button" variant="ghost">{t('dash.reports.reopen')}</Button>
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
