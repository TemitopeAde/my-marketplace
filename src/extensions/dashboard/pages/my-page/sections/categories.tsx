import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { COLLECTIONS, TOP_LEVEL, slugify, type AdminCategory, type AdminListing } from '../data';
import { categoryTitle, defaultCategories } from '@/lib/categories';
import { formatNumber, t, type DashboardKey } from '@/lib/i18n';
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
  const [error, setError] = useState<DashboardKey | null>(null);
  const [search, setSearch] = useState('');
  const [enabledFilter, setEnabledFilter] = useState('ALL');
  const [parentFilter, setParentFilter] = useState('');
  const [sortOrder, setSortOrder] = useState<'ASC' | 'DESC'>('ASC');
  const [page, setPage] = useState(0);
  const { items: visibleCategories, loading, hasMore, refresh } = useServerTable<AdminCategory>(COLLECTIONS.categories, { search, searchField: 'title', sortBy: 'sortOrder', sortOrder, page, pageSize: 25, filters: { ...(enabledFilter === 'ALL' ? {} : { enabled: enabledFilter === 'ENABLED' }), parentSlug: parentFilter } });

  const parents = categories.filter((category) => !category.parentSlug && category.slug);
  const titleOf = (category: AdminCategory) => categoryTitle({ slug: category.slug ?? '', title: category.title }) || category.slug || '';
  const parentTitle = (slug?: string) => { const parent = parents.find((category) => category.slug === slug); return parent ? `${parent.icon ?? ''} ${titleOf(parent)}`.trim() : slug; };
  const childCount = (slug?: string) => categories.filter((category) => category.parentSlug === slug).length;
  const usage = (slug?: string) => listings.filter((listing) => listing.categoryId === slug || listing.subcategoryId === slug).length;
  const missingDefaults = defaultCategories.filter((category) => !categories.some((existing) => existing.slug === category.slug)).length;
  const parentOptions = parents.map((category) => ({ value: category.slug ?? '', label: parentTitle(category.slug) ?? '' }));

  async function add(event: React.FormEvent) {
    event.preventDefault();
    const title = draft.title.trim();
    const base = slugify(title);
    const slug = draft.parentSlug && base ? `${draft.parentSlug}-${base}` : base;
    if (!title || !base) return setError('dash.categories.nameRequired');
    if (categories.some((category) => category.slug === slug)) return setError('dash.categories.duplicate');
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
      actions={missingDefaults > 0 ? <Button disabled={busyId === 'import-categories'} onClick={() => void onImportDefaults().then(refresh)} type="button" variant="outline">{t('dash.categories.addBuiltIn', { count: missingDefaults })}</Button> : undefined}
      description={t('dash.categories.description')}
      title={t('dash.nav.categories')}
    >
      <Panel title={t('dash.categories.addTitle')}>
        <form className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_200px_100px_100px_auto]" onSubmit={(event) => void add(event)}>
          <Field error={error ? t(error) : undefined} hint={draft.title ? t('dash.categories.slugHint', { slug: (draft.parentSlug ? `${draft.parentSlug}-` : '') + (slugify(draft.title) || '—') }) : undefined} label={t('dash.categories.name')}>
            <TextInput maxLength={60} onChange={(event) => setDraft({ ...draft, title: event.target.value })} placeholder={t('dash.categories.namePlaceholder')} value={draft.title} />
          </Field>
          <Field label={t('dash.categories.parent')}><Select aria-label={t('dash.categories.parentCategory')} onValueChange={(value) => setDraft({ ...draft, parentSlug: value })} options={[{ value: '', label: t('dash.categories.topLevel') }, ...parentOptions]} value={draft.parentSlug} /></Field>
          <Field label={t('dash.categories.icon')}><TextInput maxLength={4} onChange={(event) => setDraft({ ...draft, icon: event.target.value })} placeholder="📚" value={draft.icon} /></Field>
          <Field label={t('dash.categories.order')}><TextInput onChange={(event) => setDraft({ ...draft, sortOrder: event.target.value })} placeholder={t('dash.categories.auto')} type="number" value={draft.sortOrder} /></Field>
          <Button type="submit">{t('dash.categories.add')}</Button>
        </form>
      </Panel>

      <Toolbar><TextInput aria-label={t('dash.categories.search')} className="sm:w-72" onChange={(event) => { setSearch(event.target.value); setPage(0); }} placeholder={t('dash.categories.search')} type="search" value={search} /><Select aria-label={t('dash.categories.filterEnabled')} className="w-auto" onValueChange={(value) => { setEnabledFilter(value); setPage(0); }} options={[{ value: 'ALL', label: t('dash.allCategories') }, { value: 'ENABLED', label: t('dash.categories.enabled') }, { value: 'DISABLED', label: t('dash.categories.disabled') }]} value={enabledFilter} /><Select aria-label={t('dash.categories.filterParent')} className="w-auto" onValueChange={(value) => { setParentFilter(value); setPage(0); }} options={[{ value: '', label: t('dash.categories.allLevels') }, { value: TOP_LEVEL, label: t('dash.categories.topLevelOnly') }, ...parentOptions.map((option) => ({ ...option, label: t('dash.categories.inParent', { parent: option.label }) }))]} value={parentFilter} /><SortOrderButton ascLabel={t('dash.categories.orderAscending')} descLabel={t('dash.categories.orderDescending')} onToggle={() => setSortOrder(sortOrder === 'ASC' ? 'DESC' : 'ASC')} order={sortOrder} /></Toolbar>
      <Panel padded={false}>
        {loading ? <TableSkeleton /> : visibleCategories.length === 0 ? (
          <Empty>{t('dash.categories.empty')}</Empty>
        ) : (
          <DataTable headings={[t('dash.categories.order'), t('dash.field.category'), t('dash.categories.parent'), t('dash.categories.slug'), t('dash.nav.listings'), t('dash.categories.enabled'), t('dash.actions')]}>
            {visibleCategories.map((category) => {
              const busy = busyId === category._id;
              const isEditing = editing?.id === category._id;
              const used = usage(category.slug);
              const children = category.parentSlug ? 0 : childCount(category.slug);
              return (
                <tr className={rowClass} key={category._id}>
                  <td className={cellClass}>
                    {isEditing ? <TextInput className="w-20 py-1" onChange={(event) => setEditing({ ...editing, sortOrder: event.target.value })} type="number" value={editing.sortOrder} /> : category.sortOrder === undefined ? '—' : formatNumber(category.sortOrder)}
                  </td>
                  <td className={cellClass}>
                    {isEditing ? (
                      <div className="flex gap-2">
                        <TextInput className="w-16 py-1" maxLength={4} onChange={(event) => setEditing({ ...editing, icon: event.target.value })} value={editing.icon} />
                        <TextInput className="py-1" maxLength={60} onChange={(event) => setEditing({ ...editing, title: event.target.value })} value={editing.title} />
                      </div>
                    ) : (
                      <span className="font-medium">{category.icon} {titleOf(category)}{children > 0 && <span className="ms-2 text-xs font-normal text-muted-foreground">{t('dash.categories.subcategoryCount', { count: children })}</span>}</span>
                    )}
                  </td>
                  <td className={`${cellClass} text-muted-foreground`}>
                    {isEditing && children === 0 && used === 0 ? (
                      <Select aria-label={t('dash.categories.parentCategory')} onValueChange={(value) => setEditing({ ...editing, parentSlug: value })} options={[{ value: '', label: t('dash.categories.topLevel') }, ...parentOptions.filter((option) => option.value !== category.slug)]} value={editing.parentSlug} />
                    ) : category.parentSlug ? parentTitle(category.parentSlug) : '—'}
                  </td>
                  <td className={`${cellClass} font-mono text-xs text-muted-foreground`}>{category.slug}</td>
                  <td className={cellClass}>{formatNumber(used)}</td>
                  <td className={cellClass}>
                    <Toggle checked={category.enabled !== false} disabled={busy} label={t('dash.categories.enable', { name: titleOf(category) })} onChange={(enabled) => void onUpdate(category, { enabled }).then(refresh)} />
                  </td>
                  <td className={cellClass}>
                    <div className="flex gap-1">
                      {isEditing ? (
                        <>
                          <Button disabled={busy} onClick={() => void saveEdit(category).then(refresh)} size="sm" type="button">{t('common.save')}</Button>
                          <Button onClick={() => setEditing(null)} size="sm" type="button" variant="ghost">{t('common.cancel')}</Button>
                        </>
                      ) : (
                        <>
                          <Button disabled={busy} onClick={() => setEditing({ id: category._id, title: category.title ?? '', icon: category.icon ?? '', sortOrder: String(category.sortOrder ?? ''), parentSlug: category.parentSlug ?? '' })} size="sm" type="button" variant="ghost">{t('common.edit')}</Button>
                          {children > 0 ? (
                            <span className="self-center px-2 text-xs text-muted-foreground" title={t('dash.categories.hasChildrenHint')}>{t('dash.categories.hasChildren')}</span>
                          ) : used === 0 ? (
                            <ConfirmButton confirmLabel={t('dash.categories.delete')} description={t('dash.categories.deleteDescription')} disabled={busy} label={t('dash.action.delete')} variant="ghost" onConfirm={() => void onDelete(category).then(refresh)} />
                          ) : (
                            <span className="self-center px-2 text-xs text-muted-foreground" title={t('dash.categories.inUseHint')}>{t('dash.categories.inUse')}</span>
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
