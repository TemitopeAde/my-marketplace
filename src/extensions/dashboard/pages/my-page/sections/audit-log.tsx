import { useState } from 'react';
import { COLLECTIONS, type AdminAuditEntry } from '../data';
import { formatDate } from '../data';
import { Select, SortOrderButton, TableSkeleton, Toolbar, DataTable, Empty, Panel, Section, SortButton, TablePager, TextInput, cellClass, rowClass, useServerTable } from '../ui';
import { isMessageKey, t } from '@/lib/i18n';

/** Entity types are stored as stable English codes ("Listing", "Settings"); show them in the dashboard language. */
const entityLabel = (type?: string) => {
  const key = `dash.audit.entity.${type || 'Marketplace'}`;
  return isMessageKey(key) ? t(key) : type ?? '';
};

/** Entries written by the backend (Stripe webhook problems) store a message key as their label. */
const actionLabel = (entry: AdminAuditEntry) => {
  const label = entry.label ?? entry.action;
  if (!label) return t('dash.audit.update');
  return isMessageKey(label) ? t(label) : label;
};

export function AuditLogSection() {
  const [search, setSearch] = useState('');
  const [searchField, setSearchField] = useState('label');
  const [sortOrder, setSortOrder] = useState<'ASC' | 'DESC'>('DESC');
  const [page, setPage] = useState(0);
  const { items: visible, loading, hasMore } = useServerTable<AdminAuditEntry>(COLLECTIONS.auditLog, { search, searchField, sortBy: '_createdDate', sortOrder, page, pageSize: 25 });
  return <Section description={t('dash.audit.description')} title={t('dash.nav.activity')}>
    <Toolbar><TextInput aria-label={t('dash.audit.search')} className="sm:w-72" onChange={(event) => { setSearch(event.target.value); setPage(0); }} placeholder={t('dash.audit.search')} type="search" value={search} /><Select aria-label={t('dash.searchField')} className="w-auto" onValueChange={(value) => { setSearchField(value); setPage(0); }} options={[{ value: 'label', label: t('dash.audit.action') }, { value: 'entityType', label: t('dash.audit.entity') }, { value: 'entityId', label: t('dash.audit.reference') }, { value: 'actorName', label: t('dash.audit.actorLabel') }]} value={searchField} /><SortOrderButton onToggle={() => setSortOrder(sortOrder === 'ASC' ? 'DESC' : 'ASC')} order={sortOrder} /></Toolbar>
    <Panel padded={false}>
      {loading ? <TableSkeleton /> : visible.length ? <DataTable headings={[<SortButton field="_createdDate" label={t('dash.audit.when')} onSort={() => setSortOrder(sortOrder === 'ASC' ? 'DESC' : 'ASC')} sortBy="_createdDate" sortOrder={sortOrder} />, t('dash.audit.action'), t('dash.audit.entity'), t('dash.audit.reference'), t('dash.audit.by')]}>
        {visible.map((entry) => <tr className={rowClass} key={entry._id}>
          <td className={`${cellClass} whitespace-nowrap`}>{formatDate(entry.createdAt ?? entry._createdDate)}</td>
          <td className={cellClass}><div className="font-medium">{actionLabel(entry)}</div>{entry.detail ? <div className="max-w-md break-words text-xs text-muted-foreground">{entry.detail}</div> : null}</td>
          <td className={cellClass}>{entityLabel(entry.entityType)}</td>
          <td className={`${cellClass} max-w-40 truncate text-muted-foreground`}>{entry.entityId ?? '—'}</td>
          <td className={cellClass}>{entry.actorName ?? t('dash.audit.actor')}</td>
        </tr>)}
      </DataTable> : <Empty>{t('dash.audit.empty')}</Empty>}
    </Panel>
    <TablePager hasMore={hasMore} loading={loading} onPage={setPage} page={page} />
  </Section>;
}
