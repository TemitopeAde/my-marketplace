import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { COLLECTIONS, TOP_LEVEL, slugify, type AdminCategory, type AdminListing } from '../data';
import { defaultCategories } from '@/lib/categories';
import { ConfirmButton, Select, SortOrderButton, TableSkeleton, Toolbar, DataTable, Empty, Field, Panel, Section, TablePager, TextInput, Toggle, cellClass, rowClass, useServerTable } from '../ui';

type Draft = { title: string; icon: string; sortOrder: string; parentSlug: string };

type Props = {
  categories: AdminCategory[];
  listings: AdminListing[];
  busyId: string | null;
  onCreate: (values: Partial<AdminCategory>) => Promise<void>;
  onUpdate: (category: AdminCategory, changes: Partial<AdminCategory>) => Promise<void>;
  onDelete: (category: AdminCategory) => Promise<void>;
  onImportDefaults: () => Promise<void>;
};

export function CategoriesSection({ categories, listings, busyId, onCreate, onUpdate, onDelete, onImportDefaults }: Props) {
  const [draft, setDraft] = useState<Draft>({ title: '', icon: '', sortOrder: '', parentSlug: '' });
  const [editing, setEditing] = useState<{ id: string } & Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [enabledFilter, setEnabledFilter] = useState('ALL');
  const [parentFilter, setParentFilter] = useState('');
  const [sortOrder, setSortOrder] = useState<'ASC' | 'DESC'>('ASC');
  const [page, setPage] = useState(0);
  const { items: visibleCategories, loading, hasMore, refresh } = useServerTable<AdminCategory>(COLLECTIONS.categories, { search, searchField: 'title', sortBy: 'sortOrder', sortOrder, page, pageSize: 25, filters: { ...(enabledFilter === 'ALL' ? {} : { enabled: enabledFilter === 'ENABLED' }), parentSlug: parentFilter } });

  const parents = categories.filter((category) => !category.parentSlug && category.slug);
  const parentTitle = (slug?: string) => { const parent = parents.find((category) => category.slug === slug); return parent ? `${parent.icon ?? ''} ${parent.title ?? slug}`.trim() : slug; };
  const childCount = (slug?: string) => categories.filter((category) => category.parentSlug === slug).length;
  const usage = (slug?: string) => listings.filter((listing) => listing.categoryId === slug || listing.subcategoryId === slug).length;
  const missingDefaults = defaultCategories.filter((category) => !categories.some((existing) => existing.slug === category.slug)).length;
  const parentOptions = parents.map((category) => ({ value: category.slug ?? '', label: parentTitle(category.slug) ?? '' }));

  async function add(event: React.FormEvent) {
    event.preventDefault();
    const title = draft.title.trim();
    const base = slugify(title);
    const slug = draft.parentSlug && base ? `${draft.parentSlug}-${base}` : base;
    if (!title || !base) return setError('Enter a category name');
    if (categories.some((category) => category.slug === slug)) return setError('A category with this name already exists');
    setError(null);
    const siblings = categories.filter((c) => (c.parentSlug ?? '') === draft.parentSlug && (c.sortOrder ?? 0) < 99);
    const nextOrder = draft.sortOrder ? Number(draft.sortOrder) : Math.max(0, ...siblings.map((c) => c.sortOrder ?? 0)) + 1;
    await onCreate({ title, slug, icon: draft.icon.trim(), sortOrder: nextOrder, enabled: true, ...(draft.parentSlug ? { parentSlug: draft.parentSlug } : {}) });
    refresh();
    setDraft({ title: '', icon: '', sortOrder: '', parentSlug: draft.parentSlug });
  }

  async function saveEdit(category: AdminCategory) {
    if (!editing?.title.trim()) return;
    await onUpdate(category, { title: editing.title.trim(), icon: editing.icon.trim(), sortOrder: Number(editing.sortOrder) || 0, parentSlug: editing.parentSlug || undefined });
    setEditing(null);
  }

  return (
    <Section
      actions={missingDefaults > 0 ? <Button disabled={busyId === 'import-categories'} onClick={() => void onImportDefaults().then(refresh)} type="button" variant="outline">Add built-in categories ({missingDefaults})</Button> : undefined}
      description="Categories sellers can choose and buyers can browse. Subcategories appear once their parent category is chosen. Disabled categories are hidden from the site."
      title="Categories"
    >
      <Panel title="Add category">
        <form className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_200px_100px_100px_auto]" onSubmit={(event) => void add(event)}>
          <Field error={error ?? undefined} hint={draft.title ? `Slug: ${(draft.parentSlug ? `${draft.parentSlug}-` : '') + (slugify(draft.title) || '—')}` : undefined} label="Name">
            <TextInput maxLength={60} onChange={(event) => setDraft({ ...draft, title: event.target.value })} placeholder="e.g. Books" value={draft.title} />
          </Field>
          <Field label="Parent"><Select aria-label="Parent category" onValueChange={(value) => setDraft({ ...draft, parentSlug: value })} options={[{ value: '', label: 'None (top level)' }, ...parentOptions]} value={draft.parentSlug} /></Field>
          <Field label="Icon"><TextInput maxLength={4} onChange={(event) => setDraft({ ...draft, icon: event.target.value })} placeholder="📚" value={draft.icon} /></Field>
          <Field label="Order"><TextInput onChange={(event) => setDraft({ ...draft, sortOrder: event.target.value })} placeholder="Auto" type="number" value={draft.sortOrder} /></Field>
          <Button type="submit">Add</Button>
        </form>
      </Panel>

      <Toolbar><TextInput aria-label="Search categories" className="sm:w-72" onChange={(event) => { setSearch(event.target.value); setPage(0); }} placeholder="Search categories" type="search" value={search} /><Select aria-label="Filter categories by enabled state" className="w-auto" onValueChange={(value) => { setEnabledFilter(value); setPage(0); }} options={[{ value: 'ALL', label: 'All categories' }, { value: 'ENABLED', label: 'Enabled' }, { value: 'DISABLED', label: 'Disabled' }]} value={enabledFilter} /><Select aria-label="Filter categories by parent" className="w-auto" onValueChange={(value) => { setParentFilter(value); setPage(0); }} options={[{ value: '', label: 'All levels' }, { value: TOP_LEVEL, label: 'Top-level only' }, ...parentOptions.map((option) => ({ ...option, label: `In ${option.label}` }))]} value={parentFilter} /><SortOrderButton ascLabel="Order ascending" descLabel="Order descending" onToggle={() => setSortOrder(sortOrder === 'ASC' ? 'DESC' : 'ASC')} order={sortOrder} /></Toolbar>
      <Panel padded={false}>
        {loading ? <TableSkeleton /> : visibleCategories.length === 0 ? (
          <Empty>No categories yet.</Empty>
        ) : (
          <DataTable headings={['Order', 'Category', 'Parent', 'Slug', 'Listings', 'Enabled', 'Actions']}>
            {visibleCategories.map((category) => {
              const busy = busyId === category._id;
              const isEditing = editing?.id === category._id;
              const used = usage(category.slug);
              const children = category.parentSlug ? 0 : childCount(category.slug);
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
                      <span className="font-medium">{category.icon} {category.title}{children > 0 && <span className="ml-2 text-xs font-normal text-muted-foreground">{children} subcategories</span>}</span>
                    )}
                  </td>
                  <td className={`${cellClass} text-muted-foreground`}>
                    {isEditing && children === 0 && used === 0 ? (
                      <Select aria-label="Parent category" onValueChange={(value) => setEditing({ ...editing, parentSlug: value })} options={[{ value: '', label: 'None (top level)' }, ...parentOptions.filter((option) => option.value !== category.slug)]} value={editing.parentSlug} />
                    ) : category.parentSlug ? parentTitle(category.parentSlug) : '—'}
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
                          <Button disabled={busy} onClick={() => setEditing({ id: category._id, title: category.title ?? '', icon: category.icon ?? '', sortOrder: String(category.sortOrder ?? ''), parentSlug: category.parentSlug ?? '' })} size="sm" type="button" variant="ghost">Edit</Button>
                          {children > 0 ? (
                            <span className="self-center px-2 text-xs text-muted-foreground" title="Delete or move its subcategories first, or disable it instead">Has subcategories</span>
                          ) : used === 0 ? (
                            <ConfirmButton confirmLabel="Delete category" description="Listings in this category will keep their category reference but it will no longer be shown to buyers." disabled={busy} label="Delete" variant="ghost" onConfirm={() => void onDelete(category).then(refresh)} />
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
