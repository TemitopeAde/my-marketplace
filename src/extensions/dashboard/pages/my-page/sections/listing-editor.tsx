import { useState } from 'react';
import { dashboard } from '@wix/dashboard';
import { Button } from '@/components/ui/button';
import type { DeliveryMethod, ListingCondition, ListingStatus } from '@/lib/types';
import { listingInputSchema } from '@/lib/validation';
import { categoryTitle } from '@/lib/categories';
import { formatNumber, t, translateKey, type DashboardKey } from '@/lib/i18n';
import { richTextForEditor } from '@/lib/rich-text';
import { LISTING_STATUSES, conditionOptions, deliveryOptions, errorMessage, type AdminCategory, type AdminListing } from '../data';
import { LocationFields } from '../location-fields';
import { ConfirmButton, Field, Panel, RichTextEditor, Section, Select, TextArea, TextInput, Toggle } from '../ui';

/** Mirrors listingInputSchema's image limit without pulling the upload client into this bundle. */
const maxListingImages = 12;

type FormState = {
  title: string; description: string; price: string; categoryId: string; subcategoryId: string; condition: ListingCondition;
  deliveryMethod: DeliveryMethod | ''; location: string; city: string; state: string; country: string; images: string[]; coverImage: string;
  status: ListingStatus; sellerName?: string; salePending: boolean; rejectionReason: string;
};

type Props = {
  listing: AdminListing | null;
  categories: AdminCategory[];
  defaultCurrency: string;
  onCancel: () => void;
  onSave: (values: Partial<AdminListing>) => Promise<void>;
};

/** The saved location without the city, state and country it ends with, which have their own fields. */
function listingArea(listing: AdminListing | null): string {
  const places = [listing?.city, listing?.state, listing?.country].map((place) => place?.trim().toLocaleLowerCase() ?? '').filter(Boolean);
  let area = (listing?.location ?? '').trim();
  for (;;) {
    const text = area.toLocaleLowerCase();
    // Matched as a whole, because a typed city can itself contain a comma ("Harlem, NY").
    const place = places.find((name) => text === name || (text.endsWith(name) && /,\s*$/.test(text.slice(0, -name.length))));
    if (!place) return area;
    area = area.slice(0, -place.length).replace(/[,\s]+$/, '');
  }
}

/** The location buyers see: the area with its city and state, or "City, Country" without one. */
function fullLocation(form: FormState, listing: AdminListing | null): string {
  const area = form.location.trim();
  const unchanged = area === listingArea(listing) && (['city', 'state', 'country'] as const).every((key) => form[key] === (listing?.[key] ?? ''));
  if (unchanged && listing?.location) return listing.location;
  return (area ? [area, form.city, form.state] : [form.city, form.country]).filter(Boolean).join(', ');
}

function initialState(listing: AdminListing | null, categories: AdminCategory[]): FormState {
  const images = listing?.images?.length ? listing.images : listing?.image ? [listing.image] : [];
  return {
    title: listing?.title ?? '', description: richTextForEditor(listing?.description),
    price: listing?.price !== undefined ? String(listing.price) : '',
    categoryId: listing?.categoryId ?? categories.find((category) => !category.parentSlug)?.slug ?? '', subcategoryId: listing?.subcategoryId ?? '', condition: listing?.condition ?? 'GOOD',
    deliveryMethod: listing?.deliveryMethod ?? '', location: listingArea(listing), city: listing?.city ?? '', state: listing?.state ?? '', country: listing?.country ?? '',
    images, coverImage: listing?.coverImage ?? images[0] ?? '',
    status: listing?.status ?? 'ACTIVE', sellerName: listing?.sellerName,
    salePending: listing?.salePending ?? false, rejectionReason: listing?.rejectionReason ?? '',
  };
}

/** Enabled categories from the collection, or the built-in ones while the collection has none. */
function selectableCategories(stored: AdminCategory[]): AdminCategory[] {
  const enabled = stored.filter((category) => category.enabled !== false && category.slug);
  return enabled;
}

export function ListingEditor({ listing, categories: storedCategories, defaultCurrency, onCancel, onSave }: Props) {
  const categories = selectableCategories(storedCategories);
  const [form, setForm] = useState<FormState>(() => initialState(listing, categories));
  const [errorKeys, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<{ reason: unknown; fallback: DashboardKey } | null>(null);
  const errors = Object.fromEntries(Object.entries(errorKeys).map(([field, key]) => [field, translateKey(key)]));

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((current) => ({ ...current, [key]: value }));

  async function pickImages() {
    try {
      const result = await dashboard.openMediaManager({ category: 'IMAGE', multiSelect: true });
      const urls = (result?.items ?? []).map((file) => file.url).filter((url): url is string => Boolean(url));
      if (!urls.length) return;
      setForm((current) => {
        const images = [...current.images, ...urls.filter((url) => !current.images.includes(url))].slice(0, maxListingImages);
        return { ...current, images, coverImage: current.coverImage || images[0] || '' };
      });
    } catch (error) {
      setSaveError({ reason: error, fallback: 'dash.editor.mediaFailed' });
    }
  }

  function removeImage(url: string) {
    setForm((current) => {
      const images = current.images.filter((image) => image !== url);
      return { ...current, images, coverImage: current.coverImage === url ? images[0] ?? '' : current.coverImage };
    });
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaveError(null);
    const parsed = listingInputSchema.safeParse({
      title: form.title, description: form.description, price: form.price === '' ? Number.NaN : Number(form.price),
      categoryId: form.categoryId, subcategoryId: form.subcategoryId, condition: form.condition,
      deliveryMethod: form.deliveryMethod || undefined, location: fullLocation(form, listing),
      city: form.city, state: form.state, country: form.country, images: form.images, coverImage: form.coverImage || undefined,
    });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        next[key] ??= key === 'price' ? 'validation.price' : issue.message;
      }
      setErrors(next);
      return;
    }
    if (form.status === 'REJECTED' && !form.rejectionReason.trim()) {
      setErrors({ rejectionReason: 'dash.editor.rejectionRequired' });
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      await onSave({
        ...parsed.data,
        // Every listing is priced in the marketplace currency (the site currency unless changed in Settings).
        ...(defaultCurrency ? { currency: defaultCurrency } : {}),
        status: form.status,
        sellerName: form.sellerName?.trim() || t('common.marketplaceTeam'),
        salePending: form.salePending,
        rejectionReason: form.status === 'REJECTED' ? form.rejectionReason.trim() : '',
      });
    } catch (error) {
      setSaveError({ reason: error, fallback: 'dash.editor.saveFailed' });
      setSaving(false);
    }
  }

  const subcategoryOptions = categories.filter((category) => category.parentSlug && category.parentSlug === form.categoryId).map((category) => ({ value: category.slug ?? '', label: categoryTitle({ slug: category.slug ?? '', title: category.title }) || category.slug || '' }));
  if (form.subcategoryId && !subcategoryOptions.some((option) => option.value === form.subcategoryId)) subcategoryOptions.unshift({ value: form.subcategoryId, label: form.subcategoryId });
  const categoryOptions = categories.filter((category) => !category.parentSlug).map((category) => ({ value: category.slug ?? '', label: categoryTitle({ slug: category.slug ?? '', title: category.title }) || category.slug || '' }));
  if (form.categoryId && !categoryOptions.some((option) => option.value === form.categoryId)) categoryOptions.unshift({ value: form.categoryId, label: form.categoryId });

  return (
    <Section
      actions={<Button onClick={onCancel} type="button" variant="outline">{t('dash.editor.back')}</Button>}
      description={listing ? t('dash.editor.editDescription') : t('dash.editor.newDescription')}
      title={listing ? t('dash.editor.editTitle', { title: listing.title || t('dash.untitled') }) : t('dash.newListing')}
    >
      <form className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_300px]" noValidate onSubmit={(event) => void submit(event)}>
        <div className="space-y-6">
          <Panel title={t('dash.editor.details')}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field className="sm:col-span-2" error={errors.title} label={t('sell.itemName')}>
                <TextInput maxLength={120} onChange={(event) => set('title', event.target.value)} value={form.title} />
              </Field>
              <RichTextEditor
                className="sm:col-span-2" error={errors.description} label={t('sell.description')} onChange={(html) => set('description', html)}
                placeholder={t('dash.editor.descriptionPlaceholder')} value={form.description}
              />
              <Field error={errors.price} label={defaultCurrency ? t('dash.editor.priceIn', { currency: defaultCurrency }) : t('dash.field.price')}>
                <TextInput inputMode="decimal" min={0} onChange={(event) => set('price', event.target.value)} step="0.01" type="number" value={form.price} />
              </Field>
              <Field error={errors.categoryId} label={t('dash.field.category')}>
                <Select onValueChange={(value) => setForm((current) => ({ ...current, categoryId: value, subcategoryId: '' }))} options={categoryOptions} value={form.categoryId} />
              </Field>
              {subcategoryOptions.length > 0 && (
                <Field label={t('dash.editor.subcategory')}>
                  <Select onValueChange={(value) => set('subcategoryId', value)} options={[{ value: '', label: t('dash.editor.none') }, ...subcategoryOptions]} value={form.subcategoryId} />
                </Field>
              )}
              <Field error={errors.condition} label={t('dash.editor.condition')}>
                <Select onValueChange={(value) => set('condition', value as ListingCondition)} options={conditionOptions()} value={form.condition} />
              </Field>
              <Field label={t('dash.editor.delivery')}>
                <Select onValueChange={(value) => set('deliveryMethod', value as DeliveryMethod | '')} options={[{ value: '', label: t('dash.editor.notSpecified') }, ...deliveryOptions()]} value={form.deliveryMethod} />
              </Field>
            </div>
          </Panel>

          <Panel title={t('dash.field.location')}>
            <div className="grid gap-4 sm:grid-cols-2">
              <LocationFields errors={errors} onChange={(place) => setForm((current) => ({ ...current, ...place }))} value={{ country: form.country, state: form.state, city: form.city }} />
              <Field className="sm:col-span-2" error={errors.location} hint={t('dash.editor.areaHint')} label={t('dash.editor.area')}>
                <TextInput maxLength={200} onChange={(event) => set('location', event.target.value)} value={form.location} />
              </Field>
            </div>
          </Panel>

          <Panel actions={<Button disabled={form.images.length >= maxListingImages} onClick={() => void pickImages()} size="sm" type="button" variant="outline">{t('dash.editor.addImages')}</Button>} title={t('dash.editor.images')}>
            {form.images.length === 0 ? (
              <p className={errors.images ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'}>
                {errors.images ?? t('dash.editor.imagesHint', { min: formatNumber(1), max: formatNumber(maxListingImages) })}
              </p>
            ) : (
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {form.images.map((url) => (
                  <li className="space-y-1.5" key={url}>
                    <img alt="" className={`aspect-square w-full rounded-lg object-cover ${form.coverImage === url ? 'ring-2 ring-primary' : ''}`} src={url} />
                    <div className="flex gap-1">
                      <Button disabled={form.coverImage === url} onClick={() => set('coverImage', url)} size="xs" type="button" variant="ghost">{form.coverImage === url ? t('sell.cover') : t('dash.editor.makeCover')}</Button>
                      <ConfirmButton
                        confirmLabel={t('sell.removePhoto')}
                        description={form.coverImage === url ? t('dash.editor.removeCoverMessage') : t('dash.editor.removePhotoMessage')}
                        label={t('dash.editor.remove')} onConfirm={() => removeImage(url)} title={t('sell.removePhotoTitle')} variant="ghost"
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <div className="space-y-6 xl:sticky xl:top-6">
          <Panel title={t('dash.editor.publishing')}>
            <div className="space-y-4">
              <Field label={t('dash.field.status')}>
                <Select onValueChange={(value) => set('status', value as ListingStatus)} options={LISTING_STATUSES.map((status) => ({ value: status, label: t(`status.${status}`) }))} value={form.status} />
              </Field>
              {form.status === 'REJECTED' ? (
                <Field error={errors.rejectionReason} label={t('dash.editor.rejectionReason')}>
                  <TextArea className="min-h-20" maxLength={500} onChange={(event) => set('rejectionReason', event.target.value)} value={form.rejectionReason} />
                </Field>
              ) : null}
              <div className="flex items-center justify-between text-sm font-medium">
                {t('dash.listings.salePending')}
                <Toggle checked={form.salePending} label={t('dash.listings.salePending')} onChange={(checked) => set('salePending', checked)} />
              </div>
              <Field label={t('dash.editor.sellerName')}>
                <TextInput maxLength={100} onChange={(event) => set('sellerName', event.target.value)} value={form.sellerName ?? t('common.marketplaceTeam')} />
              </Field>
            </div>
          </Panel>
          {saveError ? <p className="text-sm text-destructive" role="alert">{errorMessage(saveError.reason, t(saveError.fallback))}</p> : null}
          <div className="flex gap-2">
            <Button className="flex-1" disabled={saving} type="submit">{saving ? t('dash.saving') : listing ? t('dash.saveChanges') : t('dash.editor.create')}</Button>
            <Button disabled={saving} onClick={onCancel} type="button" variant="outline">{t('common.cancel')}</Button>
          </div>
        </div>
      </form>
    </Section>
  );
}
