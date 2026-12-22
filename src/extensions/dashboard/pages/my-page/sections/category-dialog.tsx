import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { t, type DashboardKey } from '@/lib/i18n';
import { slugify, type AdminCategory } from '../data';
import { Field, Select, TextInput, Toggle } from '../ui';

type Props = {
  children?: React.ReactNode;
  category?: AdminCategory;
  categories: AdminCategory[];
  parents: { value: string; label: string }[];
  lockParent: boolean;
  busy: boolean;
  onClose: () => void;
  onSave: (values: Partial<AdminCategory>) => Promise<boolean>;
};

export function CategoryDialog({ category, categories, parents, lockParent, busy, onClose, onSave, children }: Props) {
  const formId = useId();
  const [name, setName] = useState(category?.title ?? '');
  const [parent, setParent] = useState(category?.parentSlug ?? '');
  const [enabled, setEnabled] = useState(category?.enabled !== false);
  const [error, setError] = useState<DashboardKey | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    const title = name.trim();
    const base = slugify(title);
    if (!title || (!category && !base)) return setError('dash.categories.nameRequired');
    const slug = parent ? parent + '-' + base : base;
    if (!category && categories.some((item) => item.slug === slug)) return setError('dash.categories.duplicate');

    const saved = await onSave({
      title, enabled, parentSlug: parent || undefined,
      ...(!category && { slug, sortOrder: Math.max(0, ...categories.map((item) => item.sortOrder ?? 0)) + 1 }),
    });
    if (saved) onClose();
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto p-6 sm:max-w-md" showCloseButton={!busy}>
        <DialogHeader>
          <DialogTitle className="text-lg">
            {category ? t('common.edit') + ' · ' + (category.title || t('dash.untitled')) : t('dash.categories.addTitle')}
          </DialogTitle>
        </DialogHeader>
        <form id={formId} className="grid gap-5" onSubmit={submit}>
          <Field label={t('dash.categories.name')} error={error ? t(error) : undefined}>
            <TextInput autoFocus required maxLength={60} value={name} aria-invalid={!!error}
              onChange={(event) => { setName(event.target.value); setError(null); }}
              placeholder={t('dash.categories.namePlaceholder')} />
          </Field>
          <Field label={t('dash.categories.parentCategory')}>
            <Select disabled={lockParent} value={parent} onValueChange={(value) => { setParent(value); setError(null); }}
              aria-label={t('dash.categories.parentCategory')}
              options={[{ value: '', label: t('dash.categories.topLevel') }, ...parents.filter((item) => item.value !== category?.slug)]} />
          </Field>
          <div className="flex items-center justify-between border-y py-3 font-medium">
            {t('dash.categories.enabled')}
            <Toggle checked={enabled} onChange={setEnabled} label={t('dash.categories.enabled')} />
          </div>
        </form>
        {children}
        <DialogFooter>
            <Button type="button" disabled={busy} variant="outline" onClick={onClose}>{t('common.cancel')}</Button>
            <Button type="submit" form={formId} disabled={busy}>{busy ? t('dash.saving') : category ? t('common.save') : t('dash.categories.addTitle')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
