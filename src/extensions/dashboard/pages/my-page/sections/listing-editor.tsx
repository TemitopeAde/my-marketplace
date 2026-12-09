import { useState } from 'react';
import { dashboard } from '@wix/dashboard';
import { Button } from '@/components/ui/button';
import type { DeliveryMethod, ListingCondition, ListingStatus } from '@/lib/types';
import { listingInputSchema } from '@/lib/validation';
import { defaultCategories } from '@/lib/categories';
import { CONDITIONS, DELIVERY_METHODS, LISTING_STATUSES, errorMessage, type AdminCategory, type AdminListing } from '../data';
import { ConfirmButton, Field, Panel, Section, Select, TextArea, TextInput, Toggle } from '../ui';

/** Mirrors listingInputSchema's image limit without pulling the upload client into this bundle. */
const maxListingImages = 12;

type FormState = {
  title: string; description: string; price: string; currency: string; categoryId: string; subcategoryId: string; condition: ListingCondition;
  deliveryMethod: DeliveryMethod | ''; location: string; city: string; country: string; images: string[]; coverImage: string;
  status: ListingStatus; sellerName: string; salePending: boolean; rejectionReason: string;
};

type Props = {
  listing: AdminListing | null;
  categories: AdminCategory[];
  defaultCurrency: string;
  onCancel: () => void;
  onSave: (values: Partial<AdminListing>) => Promise<void>;
};

function initialState(listing: AdminListing | null, defaultCurrency: string, categories: AdminCategory[]): FormState {
  const images = listing?.images?.length ? listing.images : listing?.image ? [listing.image] : [];
  return {
    title: listing?.title ?? '', description: listing?.description ?? '',
    price: listing?.price !== undefined ? String(listing.price) : '', currency: listing?.currency ?? defaultCurrency,
    categoryId: listing?.categoryId ?? categories.find((category) => !category.parentSlug)?.slug ?? '', subcategoryId: listing?.subcategoryId ?? '', condition: listing?.condition ?? 'GOOD',
    deliveryMethod: listing?.deliveryMethod ?? '', location: listing?.location ?? '', city: listing?.city ?? '', country: listing?.country ?? '',
    images, coverImage: listing?.coverImage ?? images[0] ?? '',
    status: listing?.status ?? 'ACTIVE', sellerName: listing?.sellerName ?? 'Marketplace team',
    salePending: listing?.salePending ?? false, rejectionReason: listing?.rejectionReason ?? '',
  };
}

/** Enabled categories from the collection, or the built-in ones while the collection has none. */
function selectableCategories(stored: AdminCategory[]): AdminCategory[] {
  const enabled = stored.filter((category) => category.enabled !== false && category.slug);
  return enabled.length ? enabled : defaultCategories.map((category) => ({ ...category, _id: category.slug }) as AdminCategory);
}

export function ListingEditor({ listing, categories: storedCategories, defaultCurrency, onCancel, onSave }: Props) {
  const categories = selectableCategories(storedCategories);
  const [form, setForm] = useState<FormState>(() => initialState(listing, defaultCurrency, categories));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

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
      setSaveError(errorMessage(error, 'Unable to open the Media Manager'));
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
      currency: form.currency, categoryId: form.categoryId, subcategoryId: form.subcategoryId, condition: form.condition,
      deliveryMethod: form.deliveryMethod || undefined, location: form.location || [form.city, form.country].filter(Boolean).join(', '),
      city: form.city, country: form.country, images: form.images, coverImage: form.coverImage || undefined,
    });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        next[key] ??= key === 'price' ? 'Enter a price of 0 or more' : issue.message;
      }
      setErrors(next);
      return;
    }
    if (form.status === 'REJECTED' && !form.rejectionReason.trim()) {
      setErrors({ rejectionReason: 'Tell the seller why the listing was rejected' });
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      await onSave({
        ...parsed.data,
        status: form.status,
        sellerName: form.sellerName.trim() || 'Marketplace team',
        salePending: form.salePending,
        rejectionReason: form.status === 'REJECTED' ? form.rejectionReason.trim() : '',
      });
    } catch (error) {
      setSaveError(errorMessage(error, 'Unable to save the listing'));
      setSaving(false);
    }
  }

  const subcategoryOptions = categories.filter((category) => category.parentSlug && category.parentSlug === form.categoryId).map((category) => ({ value: category.slug ?? '', label: category.title ?? category.slug ?? '' }));
  if (form.subcategoryId && !subcategoryOptions.some((option) => option.value === form.subcategoryId)) subcategoryOptions.unshift({ value: form.subcategoryId, label: form.subcategoryId });
  const categoryOptions = categories.filter((category) => !category.parentSlug).map((category) => ({ value: category.slug ?? '', label: `${category.icon ?? ''} ${category.title ?? category.slug}`.trim() }));
  if (form.categoryId && !categoryOptions.some((option) => option.value === form.categoryId)) categoryOptions.unshift({ value: form.categoryId, label: form.categoryId });

  return (
    <Section
      actions={<Button onClick={onCancel} type="button" variant="outline">Back to listings</Button>}
      description={listing ? 'Changes are visible on the site as soon as you save.' : 'Listings created here are posted by the marketplace team.'}
      title={listing ? `Edit “${listing.title || 'Untitled'}”` : 'New listing'}
    >
      <form className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_300px]" noValidate onSubmit={(event) => void submit(event)}>
        <div className="space-y-6">
          <Panel title="Details">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field className="sm:col-span-2" error={errors.title} label="Title">
                <TextInput maxLength={120} onChange={(event) => set('title', event.target.value)} value={form.title} />
              </Field>
              <Field className="sm:col-span-2" error={errors.description} label="Description">
                <TextArea maxLength={5000} onChange={(event) => set('description', event.target.value)} value={form.description} />
              </Field>
              <Field error={errors.price} label="Price">
                <TextInput min={0} onChange={(event) => set('price', event.target.value)} step="0.01" type="number" value={form.price} />
              </Field>
              <Field error={errors.currency} hint="3-letter code, e.g. USD or NGN" label="Currency">
                <TextInput maxLength={3} onChange={(event) => set('currency', event.target.value.toUpperCase())} value={form.currency} />
              </Field>
              <Field error={errors.categoryId} label="Category">
                <Select onValueChange={(value) => setForm((current) => ({ ...current, categoryId: value, subcategoryId: '' }))} options={categoryOptions} value={form.categoryId} />
              </Field>
              {subcategoryOptions.length > 0 && (
                <Field label="Subcategory">
                  <Select onValueChange={(value) => set('subcategoryId', value)} options={[{ value: '', label: 'None' }, ...subcategoryOptions]} value={form.subcategoryId} />
                </Field>
              )}
              <Field error={errors.condition} label="Condition">
                <Select onValueChange={(value) => set('condition', value as ListingCondition)} options={CONDITIONS} value={form.condition} />
              </Field>
              <Field label="Delivery">
                <Select onValueChange={(value) => set('deliveryMethod', value as DeliveryMethod | '')} options={[{ value: '', label: 'Not specified' }, ...DELIVERY_METHODS]} value={form.deliveryMethod} />
              </Field>
            </div>
          </Panel>

          <Panel title="Location">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field error={errors.city} label="City">
                <TextInput maxLength={100} onChange={(event) => set('city', event.target.value)} value={form.city} />
              </Field>
              <Field error={errors.country} label="Country">
                <TextInput maxLength={100} onChange={(event) => set('country', event.target.value)} value={form.country} />
              </Field>
              <Field className="sm:col-span-2" error={errors.location} hint="Leave empty to use “City, Country”" label="Area or address">
                <TextInput maxLength={200} onChange={(event) => set('location', event.target.value)} value={form.location} />
              </Field>
            </div>
          </Panel>

          <Panel actions={<Button disabled={form.images.length >= maxListingImages} onClick={() => void pickImages()} size="sm" type="button" variant="outline">Add images</Button>} title="Images">
            {form.images.length === 0 ? (
              <p className={errors.images ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'}>
                {errors.images ?? `Add 1–${maxListingImages} images from your Media Manager.`}
              </p>
            ) : (
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {form.images.map((url) => (
                  <li className="space-y-1.5" key={url}>
                    <img alt="" className={`aspect-square w-full rounded-lg object-cover ${form.coverImage === url ? 'ring-2 ring-primary' : ''}`} src={url} />
                    <div className="flex gap-1">
                      <Button disabled={form.coverImage === url} onClick={() => set('coverImage', url)} size="xs" type="button" variant="ghost">{form.coverImage === url ? 'Cover' : 'Make cover'}</Button>
                      <ConfirmButton
                        confirmLabel="Remove photo"
                        description={form.coverImage === url ? 'This is the cover photo. The next photo becomes the cover. The change is saved when you save the listing.' : 'The photo is removed from this listing when you save it. It stays in your Media Manager.'}
                        label="Remove" onConfirm={() => removeImage(url)} title="Remove this photo?" variant="ghost"
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <div className="space-y-6 xl:sticky xl:top-6">
          <Panel title="Publishing">
            <div className="space-y-4">
              <Field label="Status">
                <Select onValueChange={(value) => set('status', value as ListingStatus)} options={LISTING_STATUSES.map((status) => ({ value: status, label: status.charAt(0) + status.slice(1).toLowerCase() }))} value={form.status} />
              </Field>
              {form.status === 'REJECTED' ? (
                <Field error={errors.rejectionReason} label="Rejection reason">
                  <TextArea className="min-h-20" maxLength={500} onChange={(event) => set('rejectionReason', event.target.value)} value={form.rejectionReason} />
                </Field>
              ) : null}
              <div className="flex items-center justify-between text-sm font-medium">
                Sale pending
                <Toggle checked={form.salePending} label="Sale pending" onChange={(checked) => set('salePending', checked)} />
              </div>
              <Field label="Seller name">
                <TextInput maxLength={100} onChange={(event) => set('sellerName', event.target.value)} value={form.sellerName} />
              </Field>
            </div>
          </Panel>
          {saveError ? <p className="text-sm text-destructive" role="alert">{saveError}</p> : null}
          <div className="flex gap-2">
            <Button className="flex-1" disabled={saving} type="submit">{saving ? 'Saving…' : listing ? 'Save changes' : 'Create listing'}</Button>
            <Button disabled={saving} onClick={onCancel} type="button" variant="outline">Cancel</Button>
          </div>
        </div>
      </form>
    </Section>
  );
}
