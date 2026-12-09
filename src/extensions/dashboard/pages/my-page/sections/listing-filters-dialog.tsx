import { useEffect, useState } from 'react';
import { SlidersHorizontalIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { LISTING_STATUSES, type AdminCategory } from '../data';
import { Field, Select, TextInput } from '../ui';
import { categoryTitle } from '@/lib/categories';
import { formatNumber, t } from '@/lib/i18n';

export type ListingFilters = {
  status: string;
  categoryId: string;
  fromDate: string;
  toDate: string;
  sortBy: string;
  sortOrder: 'ASC' | 'DESC';
};

export const defaultListingFilters: ListingFilters = { status: 'ALL', categoryId: '', fromDate: '', toDate: '', sortBy: '_createdDate', sortOrder: 'DESC' };

/** Number of filters that differ from the defaults, shown as a badge on the trigger. */
export function activeFilterCount(filters: ListingFilters) {
  return (Object.keys(defaultListingFilters) as (keyof ListingFilters)[]).filter((key) => filters[key] !== defaultListingFilters[key]).length;
}

type Props = { value: ListingFilters; categories: AdminCategory[]; onApply: (filters: ListingFilters) => void };

/** Advanced listing filters in a shadcn dialog: status, category, created-date range and sort order. */
export function ListingFiltersDialog({ value, categories, onApply }: Props) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<ListingFilters>(value);
  const active = activeFilterCount(value);

  // Start from the current filters each time the dialog opens.
  useEffect(() => { if (open) setDraft(value); }, [open, value]);

  const set = <K extends keyof ListingFilters>(key: K, next: ListingFilters[K]) => setDraft((current) => ({ ...current, [key]: next }));
  const invalidRange = Boolean(draft.fromDate && draft.toDate && draft.fromDate > draft.toDate);

  return (
    <Dialog onOpenChange={setOpen} open={open}>
      <DialogTrigger render={<Button className="h-9 bg-background shadow-xs" type="button" variant="outline" />}>
        <SlidersHorizontalIcon />
        {t('dash.filters.button')}
        {active ? <span className="ms-0.5 grid size-5 place-items-center rounded-full bg-primary text-[11px] text-primary-foreground tabular-nums">{formatNumber(active)}</span> : null}
      </DialogTrigger>
      <DialogContent className="gap-5 p-6 sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-lg">{t('dash.filters.title')}</DialogTitle>
          <DialogDescription>{t('dash.filters.description')}</DialogDescription>
        </DialogHeader>

        <form
          className="grid gap-4 sm:grid-cols-2"
          id="listing-filters"
          onSubmit={(event) => { event.preventDefault(); if (invalidRange) return; onApply(draft); setOpen(false); }}
        >
          <Field label={t('dash.field.status')}>
            <Select
              aria-label={t('dash.field.status')} onValueChange={(next) => set('status', next)} value={draft.status}
              options={[{ value: 'ALL', label: t('dash.filters.allStatuses') }, ...LISTING_STATUSES.map((status) => ({ value: status, label: t(`status.${status}`) }))]}
            />
          </Field>
          <Field label={t('dash.field.category')}>
            <Select
              aria-label={t('dash.field.category')} onValueChange={(next) => set('categoryId', next)} value={draft.categoryId}
              options={[{ value: '', label: t('dash.allCategories') }, ...categories.map((category) => ({ value: category.slug ?? category._id, label: categoryTitle({ slug: category.slug ?? '', title: category.title }) || t('dash.untitled') }))]}
            />
          </Field>
          <Field label={t('dash.filters.createdAfter')}>
            <TextInput max={draft.toDate || undefined} onChange={(event) => set('fromDate', event.target.value)} type="date" value={draft.fromDate} />
          </Field>
          <Field error={invalidRange ? t('dash.filters.invalidRange') : undefined} label={t('dash.filters.createdBefore')}>
            <TextInput aria-invalid={invalidRange || undefined} min={draft.fromDate || undefined} onChange={(event) => set('toDate', event.target.value)} type="date" value={draft.toDate} />
          </Field>
          <Field label={t('dash.filters.sortBy')}>
            <Select
              aria-label={t('dash.filters.sortBy')} onValueChange={(next) => set('sortBy', next)} value={draft.sortBy}
              options={[{ value: '_createdDate', label: t('dash.filters.createdDate') }, { value: 'title', label: t('dash.field.title') }, { value: 'price', label: t('dash.field.price') }, { value: 'views', label: t('dash.metric.views') }]}
            />
          </Field>
          <Field label={t('dash.filters.direction')}>
            <Select
              aria-label={t('dash.filters.direction')} onValueChange={(next) => set('sortOrder', next as 'ASC' | 'DESC')} value={draft.sortOrder}
              options={[{ value: 'DESC', label: t('dash.filters.descending') }, { value: 'ASC', label: t('dash.filters.ascending') }]}
            />
          </Field>
        </form>

        <DialogFooter className="-mx-6 -mb-6 mt-1 flex-row justify-between rounded-b-xl border-t bg-muted/50 px-6 py-4 sm:justify-between">
          <Button onClick={() => { onApply(defaultListingFilters); setOpen(false); }} type="button" variant="ghost">{t('dash.filters.clearAll')}</Button>
          <div className="flex gap-2">
            <Button onClick={() => setOpen(false)} type="button" variant="outline">{t('common.cancel')}</Button>
            <Button disabled={invalidRange} form="listing-filters" type="submit">{t('dash.filters.apply')}</Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
