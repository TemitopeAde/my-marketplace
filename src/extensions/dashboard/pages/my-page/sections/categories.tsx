import { useState } from 'react';
import { GripVerticalIcon } from 'lucide-react';
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Button } from '@/components/ui/button';
import { COLLECTIONS, TOP_LEVEL, type AdminCategory, type AdminListing } from '../data';
import { categoryTitle } from '@/lib/categories';
import { formatNumber, t } from '@/lib/i18n';
import { ConfirmButton, Select, SortOrderButton, TableSkeleton, DataTable, Empty, Panel, Section, TablePager, TextInput, Toggle, cellClass, rowClass, useServerTable } from '../ui';
import { CategoryDialog } from './category-dialog';

function SortableRow({ category, enabled, children }: { category: AdminCategory; enabled: boolean; children: React.ReactNode }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: category._id, disabled: !enabled });
  const label = t('dash.categories.order') + ' · ' + category.title;
  return (
    <tr ref={setNodeRef} className={rowClass}
      style={{ transform: CSS.Translate.toString(transform), transition, position: 'relative', zIndex: isDragging ? 1 : undefined,
        background: isDragging ? 'var(--card)' : undefined, boxShadow: isDragging ? '0 4px 16px #0002' : undefined }}>
      <td className="w-12 px-2 text-muted-foreground">
        {enabled && (
          <button ref={setActivatorNodeRef} type="button" {...attributes} {...listeners} aria-label={label} title={label}
            className="grid size-8 cursor-grab touch-none place-items-center rounded-md hover:bg-muted hover:text-foreground active:cursor-grabbing">
            <GripVerticalIcon className="size-4" aria-hidden="true" />
          </button>
        )}
      </td>
      {children}
    </tr>
  );
}

type Props = {
  categories: AdminCategory[];
  listings: AdminListing[];
  busyId: string | null;
  onCreate: (values: Partial<AdminCategory>) => Promise<boolean>;
  onUpdate: (category: AdminCategory, changes: Partial<AdminCategory>) => Promise<boolean>;
  onReorder: (categories: AdminCategory[]) => Promise<void>;
  onDelete: (category: AdminCategory) => Promise<void>;
};

export function CategoriesSection({ categories, listings, busyId, onCreate, onUpdate, onReorder, onDelete }: Props) {
  const [editor, setEditor] = useState<{ category?: AdminCategory } | null>(null);
  const editing = editor?.category;
  const [editingChild, setEditingChild] = useState<AdminCategory | null>(null);
  const subcategories = editing?.slug ? categories.filter((item) => item.parentSlug === editing.slug) : [];
  const busy = busyId !== null;
  const [search, setSearch] = useState('');
  const [enabledFilter, setEnabledFilter] = useState('ALL');
  const [parentFilter, setParentFilter] = useState('');
  const [sortOrder, setSortOrder] = useState<'ASC' | 'DESC'>('ASC');
  const [page, setPage] = useState(0);
  const { items: visibleCategories, loading, hasMore, refresh } = useServerTable<AdminCategory>(COLLECTIONS.categories, { search, searchField: 'title', sortBy: 'sortOrder', sortOrder, page, pageSize: 25, filters: { ...(enabledFilter === 'ALL' ? {} : { enabled: enabledFilter === 'ENABLED' }), parentSlug: parentFilter } });

  const parents = categories.filter((category) => !category.parentSlug && category.slug);
  const titleOf = (category: AdminCategory) => categoryTitle({ slug: category.slug ?? '', title: category.title }) || t('dash.untitled');
  const parentTitle = (slug?: string) => parents.find((item) => item.slug === slug)?.title || '—';
  const childCount = (slug?: string) => categories.filter((category) => category.parentSlug === slug).length;
  const usage = (slug?: string) => listings.filter((listing) => listing.categoryId === slug || listing.subcategoryId === slug).length;
  const parentOptions = parents.map((category) => ({ value: category.slug ?? '', label: parentTitle(category.slug) ?? '' }));
  // The default table uses the already-loaded full category list, so DnD works
  // across every row even when there are more than 25 categories.
  const canReorder = !search && enabledFilter === 'ALL' && parentFilter === '' && sortOrder === 'ASC' && page === 0;
  const allCategories = [...categories].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  const tableCategories = canReorder ? allCategories : visibleCategories;

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  function finishDrag(event: DragEndEvent) {
    if (busy || !canReorder || !event.over || event.active.id === event.over.id) return;
    const from = tableCategories.findIndex((category) => category._id === event.active.id);
    const to = tableCategories.findIndex((category) => category._id === event.over?.id);
    if (from < 0 || to < 0) return;
    void onReorder(arrayMove(tableCategories, from, to)).then(refresh);
  }

  async function save(values: Partial<AdminCategory>, target = editing) {
    const saved = target ? await onUpdate(target, values) : await onCreate(values);
    if (saved) refresh();
    return saved;
  }

  return (
    <Section title={t('dash.nav.categories')} description={t('dash.categories.description')}
      actions={<Button disabled={busy} onClick={() => setEditor({})}>{t('dash.categories.addTitle')}</Button>}>
      {editor && (
        <CategoryDialog category={editing} categories={categories} parents={parentOptions} busy={busy && !editingChild}
          lockParent={!!editing && (childCount(editing.slug) > 0 || usage(editing.slug) > 0)}
          onClose={() => { setEditingChild(null); setEditor(null); }} onSave={save}>
          {subcategories.length > 0 && (
            <section className="grid gap-2">
              <h3 className="font-medium">{t('dash.categories.subcategoryCount', { count: subcategories.length })}</h3>
              <ul className="max-h-52 divide-y overflow-y-auto rounded-lg border">
                {subcategories.map((child) => (
                  <li key={child._id} className="flex items-center justify-between gap-3 px-3 py-1.5">
                    <span className="break-words">{titleOf(child)}</span>
                    <Button type="button" size="sm" variant="ghost" disabled={busy}
                      aria-label={t('common.edit') + ' · ' + titleOf(child)}
                      onClick={() => setEditingChild(child)}>{t('common.edit')}</Button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {editingChild && (
            <CategoryDialog category={editingChild} categories={categories} parents={parentOptions} busy={busy}
              lockParent={usage(editingChild.slug) > 0 || childCount(editingChild.slug) > 0}
              onClose={() => setEditingChild(null)} onSave={(values) => save(values, editingChild)} />
          )}
        </CategoryDialog>
      )}
      <Panel padded={false}>
        <div className="flex flex-wrap items-center gap-2 border-b p-3">
          <TextInput aria-label={t('dash.categories.search')} className="min-w-40 flex-1" onChange={(event) => { setSearch(event.target.value); setPage(0); }} placeholder={t('dash.categories.search')} type="search" value={search} />
          <Select aria-label={t('dash.categories.filterEnabled')} className="w-auto" onValueChange={(value) => { setEnabledFilter(value); setPage(0); }} options={[{ value: 'ALL', label: t('dash.allCategories') }, { value: 'ENABLED', label: t('dash.categories.enabled') }, { value: 'DISABLED', label: t('dash.categories.disabled') }]} value={enabledFilter} />
          <Select aria-label={t('dash.categories.filterParent')} className="w-auto" onValueChange={(value) => { setParentFilter(value); setPage(0); }} options={[{ value: '', label: t('dash.categories.allLevels') }, { value: TOP_LEVEL, label: t('dash.categories.topLevelOnly') }, ...parentOptions.map((option) => ({ ...option, label: t('dash.categories.inParent', { parent: option.label }) }))]} value={parentFilter} />
          <SortOrderButton ascLabel={t('dash.categories.orderAscending')} descLabel={t('dash.categories.orderDescending')} onToggle={() => { setPage(0); setSortOrder(sortOrder === 'ASC' ? 'DESC' : 'ASC'); }} order={sortOrder} />
        </div>
        {!canReorder && loading ? <TableSkeleton /> : tableCategories.length === 0 ? (
          <Empty>{canReorder ? t('dash.categories.empty') : (
            <Button variant="outline" onClick={() => { setSearch(''); setEnabledFilter('ALL'); setParentFilter(''); setSortOrder('ASC'); setPage(0); }}>
              {t('dash.action.reset')}
            </Button>
          )}</Empty>
        ) : (
          <DndContext collisionDetection={closestCenter} onDragEnd={finishDrag} sensors={sensors}>
            <SortableContext items={tableCategories.map((category) => category._id)} strategy={verticalListSortingStrategy}>
              <DataTable headings={[<span className="sr-only">{t('dash.categories.order')}</span>, t('dash.field.category'), t('dash.categories.parent'), t('dash.nav.listings'), t('dash.categories.enabled'), t('dash.actions')]}>
                {tableCategories.map((category) => {
                  const used = usage(category.slug);
                  const children = category.parentSlug ? 0 : childCount(category.slug);
                  const name = titleOf(category);
                  return (
                    <SortableRow enabled={canReorder && !busy} category={category} key={category._id}>
                      <td className={cellClass}>
                        <button className="block cursor-pointer text-start font-medium hover:underline" disabled={busy}
                          onClick={() => setEditor({ category })}>{name}</button>
                        {children > 0 && (
                          <button type="button" className="cursor-pointer text-xs text-primary underline-offset-2 hover:underline"
                            disabled={busy} onClick={() => setEditor({ category })}>
                            {t('dash.categories.subcategoryCount', { count: children })}
                          </button>
                        )}
                      </td>
                      <td className={cellClass}>{category.parentSlug ? parentTitle(category.parentSlug) : '—'}</td>
                      <td className={cellClass}>{formatNumber(used)}</td>
                      <td className={cellClass}>
                        <Toggle checked={category.enabled !== false} disabled={busy} label={t('dash.categories.enable', { name })}
                          onChange={(enabled) => void onUpdate(category, { enabled }).then(refresh)} />
                      </td>
                      <td className={cellClass}>
                        <div className="flex items-center gap-2 whitespace-nowrap">
                          <Button disabled={busy} onClick={() => setEditor({ category })} size="sm" variant="outline">{t('common.edit')}</Button>
                          {children || used ? (
                            <span className="text-xs text-muted-foreground" title={t(children ? 'dash.categories.hasChildrenHint' : 'dash.categories.inUseHint')}>
                              {t(children ? 'dash.categories.hasChildren' : 'dash.categories.inUse')}
                            </span>
                          ) : (
                            <ConfirmButton confirmLabel={t('dash.categories.delete')} title={t('dash.categories.delete') + ' · ' + name}
                              description={t('dash.categories.deleteDescription')} disabled={busy} label={t('dash.action.delete')}
                              className="text-destructive hover:text-destructive" variant="ghost" onConfirm={() => void onDelete(category).then(refresh)} />
                          )}
                        </div>
                      </td>
                    </SortableRow>
                  );
                })}
              </DataTable>
            </SortableContext>
          </DndContext>
        )}
      </Panel>
      {!canReorder && <TablePager hasMore={hasMore} loading={loading} onPage={setPage} page={page} />}
    </Section>
  );
}
