import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { COLLECTIONS, slugify, type AdminCategory, type AdminListing } from '../data';
import { ConfirmButton, DataTable, Empty, Field, Panel, Section, TablePager, TextInput, Toggle, cellClass, rowClass, useServerTable } from '../ui';

type Draft = { title: string; icon: string; sortOrder: string };

type Props = {
  categories: AdminCategory[];
  listings: AdminListing[];
  busyId: string | null;
  onCreate: (values: Partial<AdminCategory>) => Promise<void>;
  onUpdate: (category: AdminCategory, changes: Partial<AdminCategory>) => Promise<void>;
  onDelete: (category: AdminCategory) => Promise<void>;
};

export function CategoriesSection({ categories, listings, busyId, onCreate, onUpdate, onDelete }: Props) {
  const [draft, setDraft] = useState<Draft>({ title: '', icon: '', sortOrder: '' });
  const [editing, setEditing] = useState<{ id: string } & Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [enabledFilter, setEnabledFilter] = useState('ALL');
  const [sortOrder, setSortOrder] = useState<'ASC' | 'DESC'>('ASC');
  const [page, setPage] = useState(0);
  const { items: visibleCategories, loading, hasMore, refresh } = useServerTable<AdminCategory>(COLLECTIONS.categories, { search, searchField: 'title', sortBy: 'sortOrder', sortOrder, page, pageSize: 25, filters: enabledFilter === 'ALL' ? {} : { enabled: enabledFilter === 'ENABLED' } });

  const usage = (slug?: string) => listings.filter((listing) => listing.categoryId === slug).length;

  async function add(event: React.FormEvent) {
    event.preventDefault();
    const title = draft.title.trim();
    const slug = slugify(title);
    if (!title || !slug) return setError('Enter a category name');
    if (categories.some((category) => category.slug === slug)) return setError('A category with this name already exists');
    setError(null);
    const nextOrder = draft.sortOrder ? Number(draft.sortOrder) : Math.max(0, ...categories.filter((c) => (c.sortOrder ?? 0) < 99).map((c) => c.sortOrder ?? 0)) + 1;
    await onCreate({ title, slug, icon: draft.icon.trim(), sortOrder: nextOrder, enabled: true });
    refresh();
    setDraft({ title: '', icon: '', sortOrder: '' });
  }

  async function saveEdit(category: AdminCategory) {
    if (!editing?.title.trim()) return;
    await onUpdate(category, { title: editing.title.trim(), icon: editing.icon.trim(), sortOrder: Number(editing.sortOrder) || 0 });
    setEditing(null);
  }

  return (
    <Section description="Categories sellers can choose and buyers can browse. Disabled categories are hidden from the site." title="Categories">
      <Panel title="Add category">
        <form className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_100px_100px_auto]" onSubmit={(event) => void add(event)}>
          <Field error={error ?? undefined} hint={draft.title ? `Slug: ${slugify(draft.title) || '—'}` : undefined} label="Name">
            <TextInput maxLength={60} onChange={(event) => setDraft({ ...draft, title: event.target.value })} placeholder="e.g. Books" value={draft.title} />
          </Field>
          <Field label="Icon"><TextInput maxLength={4} onChange={(event) => setDraft({ ...draft, icon: event.target.value })} placeholder="📚" value={draft.icon} /></Field>
          <Field label="Order"><TextInput onChange={(event) => setDraft({ ...draft, sortOrder: event.target.value })} placeholder="Auto" type="number" value={draft.sortOrder} /></Field>
          <Button type="submit">Add</Button>
        </form>
      </Panel>

      <div className="flex flex-wrap gap-2"><TextInput aria-label="Search categories" className="sm:w-72" onChange={(event) => { setSearch(event.target.value); setPage(0); }} placeholder="Search categories" type="search" value={search} /><select aria-label="Filter categories by enabled state" className="rounded-lg border border-input bg-background px-3 py-2 text-sm" onChange={(event) => { setEnabledFilter(event.target.value); setPage(0); }} value={enabledFilter}><option value="ALL">All categories</option><option value="ENABLED">Enabled</option><option value="DISABLED">Disabled</option></select><button className="cursor-pointer rounded-lg border px-3 text-sm" onClick={() => setSortOrder(sortOrder === 'ASC' ? 'DESC' : 'ASC')} type="button">{sortOrder === 'ASC' ? 'Order ↑' : 'Order ↓'}</button></div>
      <Panel padded={false}>
        {loading ? <p className="p-6 text-center text-sm text-muted-foreground">Searching categories…</p> : visibleCategories.length === 0 ? (
          <Empty>No categories yet.</Empty>
        ) : (
          <DataTable headings={['Order', 'Category', 'Slug', 'Listings', 'Enabled', 'Actions']}>
            {visibleCategories.map((category) => {
              const busy = busyId === category._id;
              const isEditing = editing?.id === category._id;
              const used = usage(category.slug);
              return (
                <tr className={rowClass} key={category._id}>
                  <td className={cellClass}>
                    {isEditing ? <TextInput className="w-20 py-1" onChange={(event) => setEditing({ ...editing, sortOrder: event.target.value })} type="number" value={editing.sortOrder} /> : category.sortOrder ?? '—'}
                  </td>
                  <td className={cellClass}>
                    {isEditing ? (
                      <div className="flex gap-2">
                        <TextInput className="w-16 py-1" maxLength={4} onChange={(event) => setEditing({ ...editing, icon: event.target.value })} value={editing.icon} />
                        <TextInput className="py-1" maxLength={60} onChange={(event) => setEditing({ ...editing, title: event.target.value })} value={editing.title} />
                      </div>
                    ) : (
                      <span className="font-medium">{category.icon} {category.title}</span>
                    )}
                  </td>
                  <td className={`${cellClass} font-mono text-xs text-muted-foreground`}>{category.slug}</td>
                  <td className={cellClass}>{used}</td>
                  <td className={cellClass}>
                    <Toggle checked={category.enabled !== false} disabled={busy} label={`Enable ${category.title}`} onChange={(enabled) => void onUpdate(category, { enabled }).then(refresh)} />
                  </td>
                  <td className={cellClass}>
                    <div className="flex gap-1">
                      {isEditing ? (
                        <>
                          <Button disabled={busy} onClick={() => void saveEdit(category).then(refresh)} size="sm" type="button">Save</Button>
                          <Button onClick={() => setEditing(null)} size="sm" type="button" variant="ghost">Cancel</Button>
                        </>
                      ) : (
                        <>
                          <Button disabled={busy} onClick={() => setEditing({ id: category._id, title: category.title ?? '', icon: category.icon ?? '', sortOrder: String(category.sortOrder ?? '') })} size="sm" type="button" variant="ghost">Edit</Button>
                          {used === 0 ? (
                            <ConfirmButton confirmLabel="Delete?" disabled={busy} label="Delete" onConfirm={() => void onDelete(category).then(refresh)} />
                          ) : (
                            <span className="self-center px-2 text-xs text-muted-foreground" title="Move or delete its listings first, or disable it instead">In use</span>
                          )}
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </DataTable>
        )}
      </Panel>
      <TablePager hasMore={hasMore} loading={loading} onPage={setPage} page={page} />
    </Section>
  );
}
