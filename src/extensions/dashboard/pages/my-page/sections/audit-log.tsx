import { useState } from 'react';
import { COLLECTIONS, type AdminAuditEntry } from '../data';
import { formatDate } from '../data';
import { DataTable, Empty, Panel, Section, SortButton, TablePager, TextInput, cellClass, rowClass, useServerTable } from '../ui';

export function AuditLogSection({ entries }: { entries: AdminAuditEntry[] }) {
  const [search, setSearch] = useState('');
  const [searchField, setSearchField] = useState('label');
  const [sortOrder, setSortOrder] = useState<'ASC' | 'DESC'>('DESC');
  const [page, setPage] = useState(0);
  const { items: visible, loading, hasMore } = useServerTable<AdminAuditEntry>(COLLECTIONS.auditLog, { search, searchField, sortBy: '_createdDate', sortOrder, page, pageSize: 25 });
  return <Section description="A record of changes made from the marketplace dashboard." title="Audit log">
    <div className="flex flex-wrap gap-2"><TextInput aria-label="Search activity" className="sm:w-72" onChange={(event) => { setSearch(event.target.value); setPage(0); }} placeholder="Search activity" type="search" value={search} /><select aria-label="Search field" className="rounded-lg border border-input bg-background px-3 py-2 text-sm" onChange={(event) => { setSearchField(event.target.value); setPage(0); }} value={searchField}><option value="label">Action</option><option value="entityType">Entity</option><option value="entityId">Reference</option><option value="actorName">Actor</option></select><button className="cursor-pointer rounded-lg border px-3 text-sm" onClick={() => setSortOrder(sortOrder === 'ASC' ? 'DESC' : 'ASC')} type="button">{sortOrder === 'ASC' ? 'Oldest first' : 'Newest first'}</button></div>
    <Panel padded={false}>
      {loading ? <p className="p-6 text-center text-sm text-muted-foreground">Searching activity…</p> : visible.length ? <DataTable headings={[<SortButton field="_createdDate" label="When" onSort={() => setSortOrder(sortOrder === 'ASC' ? 'DESC' : 'ASC')} sortBy="_createdDate" sortOrder={sortOrder} />, 'Action', 'Entity', 'Reference', 'By']}>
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
