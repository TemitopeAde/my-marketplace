import { useState } from 'react';
import { COLLECTIONS, type AdminAuditEntry } from '../data';
import { formatDate } from '../data';
import { Select, SortOrderButton, TableSkeleton, Toolbar, DataTable, Empty, Panel, Section, SortButton, TablePager, TextInput, cellClass, rowClass, useServerTable } from '../ui';

export function AuditLogSection() {
  const [search, setSearch] = useState('');
  const [searchField, setSearchField] = useState('label');
  const [sortOrder, setSortOrder] = useState<'ASC' | 'DESC'>('DESC');
  const [page, setPage] = useState(0);
  const { items: visible, loading, hasMore } = useServerTable<AdminAuditEntry>(COLLECTIONS.auditLog, { search, searchField, sortBy: '_createdDate', sortOrder, page, pageSize: 25 });
  return <Section description="A record of changes made from the marketplace dashboard." title="Audit log">
    <Toolbar><TextInput aria-label="Search activity" className="sm:w-72" onChange={(event) => { setSearch(event.target.value); setPage(0); }} placeholder="Search activity" type="search" value={search} /><Select aria-label="Search field" className="w-auto" onValueChange={(value) => { setSearchField(value); setPage(0); }} options={[{ value: 'label', label: 'Action' }, { value: 'entityType', label: 'Entity' }, { value: 'entityId', label: 'Reference' }, { value: 'actorName', label: 'Actor' }]} value={searchField} /><SortOrderButton onToggle={() => setSortOrder(sortOrder === 'ASC' ? 'DESC' : 'ASC')} order={sortOrder} /></Toolbar>
    <Panel padded={false}>
      {loading ? <TableSkeleton /> : visible.length ? <DataTable headings={[<SortButton field="_createdDate" label="When" onSort={() => setSortOrder(sortOrder === 'ASC' ? 'DESC' : 'ASC')} sortBy="_createdDate" sortOrder={sortOrder} />, 'Action', 'Entity', 'Reference', 'By']}>
        {visible.map((entry) => <tr className={rowClass} key={entry._id}>
          <td className={`${cellClass} whitespace-nowrap`}>{formatDate(entry.createdAt ?? entry._createdDate)}</td>
          <td className={`${cellClass} font-medium`}>{entry.label ?? entry.action ?? 'Update'}</td>
          <td className={cellClass}>{entry.entityType ?? 'Marketplace'}</td>
          <td className={`${cellClass} max-w-40 truncate text-muted-foreground`}>{entry.entityId ?? '—'}</td>
          <td className={cellClass}>{entry.actorName ?? 'Dashboard admin'}</td>
        </tr>)}
      </DataTable> : <Empty>No activity recorded yet.</Empty>}
    </Panel>
    <TablePager hasMore={hasMore} loading={loading} onPage={setPage} page={page} />
  </Section>;
}
