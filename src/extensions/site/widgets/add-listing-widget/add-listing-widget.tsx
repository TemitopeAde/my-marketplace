import ui from '../../../../lib/marketplace-ui.module.css';
import { confirmDialog } from '../../../../lib/confirm-dialog';
import { applyWidgetEditorSettings, EDITOR_ATTRIBUTES, EDITOR_COPY_ATTRIBUTES } from '../../../../lib/widget-editor-settings';
import { listingDetailsSchema, listingInputSchema } from '../../../../lib/validation';
import { maxListingImageSize, maxListingImages, uploadListingImage } from '../../../../lib/upload-listing-images';
import { CONDITIONS, DELIVERY_METHODS, PAGES, type Place, api, conditionLabel, currentPosition, errorMessage, escapeHtml, geocode, go, listingUrl, loadCategories, promptSignIn, queryParam, ApiClientError } from '../../../../lib/site-client';
import { isValidCoordinates } from '../../../../lib/geo';
import { icon } from '../../../../lib/icons';
import { emptyState } from '../../../../lib/listing-tile';
import { subcategoriesOf, topLevelCategories } from '../../../../lib/categories';
import { richTextForEditor } from '../../../../lib/rich-text';
import type { DescriptionEditor } from '../../../../lib/description-editor';
import { VENDOR_LIMITS, validateVendorApplication, type SellerAccess, type VendorApplicationInput } from '../../../../lib/vendor';
import { t, th, translateKey, type MessageKey } from '../../../../lib/i18n';
import { loadSiteLanguage } from '../../../../lib/i18n/site';
import { STRIPE_RETURN_PARAM, type PayoutAccountResponse } from '../../../../lib/stripe';
import { countryName, openOnboarding, openStripeDashboard, payoutPill, sortedCountries, testModePill } from '../../../../lib/payouts-ui';
import { currencyDigits } from '../../../../lib/commerce';
import { MAX_OPTION_TEXT, MAX_OPTION_VALUES, MAX_STOCK_QUANTITY, listingOptions, stockQuantity, type ListingOptions } from '../../../../lib/inventory';

/** Form fields named in validation messages. */
const FIELD_LABELS: Record<string, MessageKey> = {
  title: 'sell.itemName', description: 'sell.description', price: 'sell.price', categoryId: 'sell.category', subcategoryId: 'sell.subcategory',
  condition: 'sell.condition', deliveryMethod: 'sell.delivery', shippingFee: 'sell.shippingFee', stockQuantity: 'sell.stockQuantity', location: 'sell.area', city: 'sell.city', country: 'sell.country',
  options: 'options.title',
};

/**
 * The form's steps, in order, with the fields on each (as validation names them). The title can be
 * changed in the Editor when the step has `editorText`.
 */
const STEPS: { title: MessageKey; editorText?: string; fields: string[] }[] = [
  { title: 'sell.photos', editorText: 'photos-heading', fields: ['images', 'coverImage'] },
  { title: 'detail.details', editorText: 'details-heading', fields: ['title', 'categoryId', 'subcategoryId', 'condition', 'description'] },
  { title: 'sell.pricingSection', fields: ['price', 'stockQuantity', 'options'] },
  { title: 'sell.locationSection', editorText: 'location-heading', fields: ['location', 'city', 'state', 'country', 'deliveryMethod', 'shippingFee'] },
];
const LOCATION_STEP = 3;
/** The step a field is on; fields not listed belong with the details. */
const stepOf = (field: string) => {
  const index = STEPS.findIndex((step) => step.fields.includes(field));
  return index === -1 ? 1 : index;
};

/** One row of the options editor: a value (e.g. "M") and its stock. */
const optionRow = (label = '', stock = 1) => `<div class="${ui.row}" data-option-row style="flex-wrap:nowrap">
  <input class="${ui.input}" data-option-label maxlength="${MAX_OPTION_TEXT}" placeholder="${th('options.valuePlaceholder')}" aria-label="${th('options.value')}" value="${escapeHtml(label)}" style="flex:2"/>
  <input class="${ui.input}" data-option-stock type="number" inputmode="numeric" min="0" max="${MAX_STOCK_QUANTITY}" step="1" aria-label="${th('options.stock')}" value="${stock}" style="flex:1;min-width:80px"/>
  <button type="button" class="${ui.btn} ${ui.small} ${ui.ghost}" data-option-remove aria-label="${th('options.removeValue')}">${icon('x')}</button>
</div>`;

/** A text field that stands in for a location list when that list is unavailable; hidden and off until then. */
const typedField = (name: string, maxLength: number, placeholder = '') => `<input class="${ui.input}" name="${name}" maxlength="${maxLength}" ${placeholder ? `placeholder="${placeholder}"` : ''} data-typed-field hidden disabled/>`;

/**
 * Switches a location select to its typed field (or back). Only the one in use is enabled, so the
 * form submits only its value.
 */
function useTypedField(select: HTMLSelectElement, typed: boolean, value?: string) {
  const input = select.parentElement?.querySelector<HTMLInputElement>('[data-typed-field]');
  if (!input) return;
  select.hidden = typed;
  if (typed) { select.disabled = true; if (value !== undefined) input.value = value; }
  input.hidden = !typed;
  input.disabled = !typed;
}

/** The chosen place name (a list option's text, or what was typed), or ''. */
function locationText(form: HTMLFormElement, name: string): string {
  const field = form.querySelector<HTMLInputElement | HTMLSelectElement>(`[name="${name}"]:enabled`);
  if (!field) return '';
  if (field instanceof HTMLSelectElement) return field.value ? field.selectedOptions[0]?.textContent?.trim() ?? '' : '';
  return field.value.trim();
}

type EditableListing = {
  _id: string; title?: string; description?: string; price?: number; currency?: string; categoryId?: string; subcategoryId?: string; condition?: string;
  deliveryMethod?: string; shippingFee?: number | null; city?: string; state?: string; country?: string; location?: string; images?: string[]; coverImage?: string;
  stockQuantity?: number; status?: string; options?: ListingOptions | null;
  latitude?: number; longitude?: number;
};
type Photo = {
  url: string;
  file?: File;
  uploadedUrl?: string;
  pending?: Promise<void>;
  controller?: AbortController;
  progress?: number;
  error?: string;
};
type Me = { signedIn: boolean; marketplace?: { defaultCurrency: string; requireApproval: boolean }; seller?: SellerAccess };
type LocationCountry = { name: string; iso2: string };
type LocationState = { name: string; iso2: string };
type LocationCity = { name: string };

/** Smallest amount the currency has (0.01, 1, 0.001…); any amount when the currency isn't known. */
const amountStep = (currency: string) => (currency ? String(1 / 10 ** currencyDigits(currency)) : 'any');
/** Resolve old listings stored with country names and new ones loaded by ISO code. */
const countryCode = (value: string | undefined, countries: LocationCountry[]) => countries.find(({ iso2, name }) => iso2 === value?.toUpperCase() || name.toLocaleLowerCase() === value?.toLocaleLowerCase())?.iso2 ?? '';
const listingArea = (listing?: EditableListing | null) => {
  const parts = String(listing?.location ?? '').split(',').map((part) => part.trim()).filter(Boolean);
  while (parts.length && [listing?.city, listing?.state].some((part) => part && parts.at(-1)?.toLocaleLowerCase() === part.toLocaleLowerCase())) parts.pop();
  return parts.join(', ');
};

/**
 * Create a listing, or edit one with /sell?edit=<listingId>. With the `embedded` attribute (and
 * `edit-id`), it runs inside a modal: instead of navigating, it fires `listing-editor-cancel` and
 * `listing-editor-saved` (detail: `{ id }`) for the host to close the modal.
 */
class AddListingWidget extends HTMLElement {
  static get observedAttributes() { return [...EDITOR_ATTRIBUTES, ...EDITOR_COPY_ATTRIBUTES]; }
  attributeChangedCallback() { applyWidgetEditorSettings(this); }

  private photos: Photo[] = [];
  private editing: EditableListing | null = null;
  /** Position from the device's GPS, kept until the seller edits the address fields. */
  private gpsPosition: Place | null = null;
  private descriptionEditor: DescriptionEditor | null = null;
  /** A ?stripe=refresh return asks Stripe for a fresh link once per page load, not on every render. */
  private resumedOnboarding = false;
  /** Guards against re-rendering in a loop if payouts look ready to Stripe but not to /api/me. */
  private payoutChecks = 0;
  /** The step on show, and the furthest one reached (a new listing can't skip ahead). */
  private step = 0;
  private furthestStep = 0;

  connectedCallback() { void this.render(); }
  disconnectedCallback() { this.destroyDescriptionEditor(); this.clearPhotos(); }

  private clearPhotos() {
    this.photos.forEach((photo) => this.disposePhoto(photo));
    this.photos = [];
  }

  private disposePhoto(photo: Photo) {
    photo.controller?.abort();
    if (photo.file) URL.revokeObjectURL(photo.url);
  }

  private destroyDescriptionEditor() { this.descriptionEditor?.destroy(); this.descriptionEditor = null; }

  private $(selector: string) { return this.querySelector<HTMLElement>(selector); }

  private get embedded() { return this.hasAttribute('embedded'); }

  private emit(name: 'listing-editor-cancel' | 'listing-editor-saved', detail?: { id: string }) {
    this.dispatchEvent(new CustomEvent(name, { bubbles: true, detail }));
  }

  private setStatus(message: string, tone: 'error' | 'success' | '' = '') {
    const status = this.$('[data-status]');
    if (status) { status.textContent = message; status.dataset.tone = tone; }
  }

  async render() {
    this.destroyDescriptionEditor();
    await loadSiteLanguage();
    this.innerHTML = `<section class="${ui.mpRoot}" data-widget-root><div class="${ui.narrow} ${ui.card} ${ui.padLg} ${ui.stack}" aria-busy="true"><div class="${ui.skeleton}" style="height:28px;width:45%"></div><div class="${ui.skeleton}" style="height:120px"></div><div class="${ui.skeleton}" style="height:42px"></div><div class="${ui.skeleton}" style="height:42px"></div></div></section>`;
    applyWidgetEditorSettings(this);
    const root = this.firstElementChild as HTMLElement;
    const editId = this.getAttribute('edit-id') || await queryParam('edit');
    const [categories, me] = await Promise.all([loadCategories(), api<Me>('/api/me').catch((): Me => ({ signedIn: false }))]);
    const countries = await api<LocationCountry[]>('/api/location?type=countries').catch((error) => {
      console.error('Unable to load listing countries', error);
      return [];
    });

    if (!me.signedIn) {
      root.innerHTML = `<div class="${ui.narrow} ${ui.card}">${emptyState(t('sell.signInTitle'), th('sell.signInMessage'), 'tag', `<button type="button" class="${ui.btn} ${ui.primary}" data-signin>${th('common.signIn')}</button>`)}</div>`;
      this.$('[data-signin]')?.addEventListener('click', async () => { if (await promptSignIn()) void this.render(); });
      return;
    }

    // New sellers apply first; the site admin approves them before they can post. Approved
    // sellers then set up Stripe payouts if the marketplace requires it.
    if (!editId && me.seller && !me.seller.canSell) {
      if (!me.seller.approved) { this.renderApplication(root, me.seller); return; }
      // If Stripe says payouts are ready but /api/me doesn't agree yet, show the form: publishing checks again.
      if (this.payoutChecks < 2) { void this.renderPayoutSetup(root, false); return; }
    }
    // ?payouts=1 (from the account page): set up payouts even where the marketplace doesn't require it.
    if (!editId && me.seller?.approved && me.seller.payouts.configured && me.seller.payouts.status !== 'ACTIVE' && this.payoutChecks < 2 && await queryParam('payouts') === '1') {
      void this.renderPayoutSetup(root, true); return;
    }

    this.editing = null; this.clearPhotos();
    if (editId) {
      try {
        const data = await api<{ listing: EditableListing; isOwner: boolean }>(`/api/listings/${encodeURIComponent(editId)}`);
        if (!data.isOwner) throw new Error(t('sell.ownOnly'));
        this.editing = data.listing;
        const images = [data.listing.coverImage, ...(data.listing.images ?? [])].filter((url, index, all): url is string => Boolean(url) && all.indexOf(url) === index);
        this.photos = images.map((url) => ({ url }));
      } catch (error) {
        root.innerHTML = `<div class="${ui.narrow} ${ui.card}" role="alert">${emptyState(t('sell.cannotEdit'), escapeHtml(errorMessage(error, t('sell.listingNotFound'))), 'tag')}</div>`;
        return;
      }
    }

    const listing = this.editing, currency = me.marketplace?.defaultCurrency ?? '';
    const options = listing ? listingOptions(listing) : null;
    const option = (value: string, label: string, selected?: string) => `<option value="${escapeHtml(value)}" ${value === selected ? 'selected' : ''}>${escapeHtml(label)}</option>`;
    const intro = th(listing ? 'sell.introEdit' : me.marketplace?.requireApproval ? 'sell.introReview' : 'sell.introLive');
    const total = STEPS.length;
    const stepTitle = (index: number) => {
      const { title, editorText } = STEPS[index];
      return `<span ${editorText ? `data-editor-text="${editorText}"` : ''}>${th(title)}</span>`;
    };
    const step = (index: number, hint: string, body: string) => `<section class="${ui.formSection} ${ui.formStep}" data-step="${index}" aria-labelledby="sell-step-${index}" ${index ? 'hidden' : ''}>
        <div class="${ui.formSectionHead}"><span class="${ui.stepCount}">${th('sell.stepOf', { current: index + 1, total })}</span><h2 id="sell-step-${index}" tabindex="-1">${stepTitle(index)}</h2><span class="${ui.hint}">${hint}</span></div>${body}</section>`;
    root.innerHTML = `<div class="${ui.narrow}">
      <div class="${ui.pageHead}"><div class="${ui.stackSm}"><span class="${ui.eyebrow}">${icon('tag')} ${th(listing ? 'sell.editListing' : 'sell.eyebrow')}</span><h1 class="${ui.title}" ${listing ? '' : 'data-editor-text="heading"'}>${th(listing ? 'sell.editListing' : 'sell.heading')}</h1><p class="${ui.lead}">${intro}</p></div></div>
      <form class="${ui.card}" data-form novalidate>
        <ol class="${ui.stepper}" aria-label="${th('sell.steps')}">${STEPS.map((_, index) => `<li><button type="button" class="${ui.stepButton}" data-goto="${index}"><span class="${ui.stepName}"><span class="${ui.stepNum}" data-step-num>${index + 1}</span>${stepTitle(index)}</span></button></li>`).join('')}</ol>
        ${step(0, th('sell.photosHint', { max: maxListingImages }), `
          <label class="${ui.dropzone}">${icon('camera')}<strong><span data-editor-text="add-photos">${th('sell.addPhotos')}</span></strong><span>${th('sell.uploadHint')}</span>
            <input type="file" accept="image/*" multiple data-files aria-label="${th('sell.addPhotos')}"/></label>
          <div class="${ui.previews}" data-previews></div>`)}
        ${step(1, th('sell.detailsHint'), `
          <label class="${ui.field}"><span data-editor-text="item-name">${th('sell.itemName')}</span><input class="${ui.input}" name="title" required maxlength="120" placeholder="${th('sell.itemNamePlaceholder')}" value="${escapeHtml(listing?.title ?? '')}"/></label>
          <label class="${ui.field}">${th('sell.category')}<select class="${ui.select}" name="categoryId" required data-category-select>${option('', t('sell.chooseCategory'))}${topLevelCategories(categories).map((category) => option(category.slug, category.title, listing?.categoryId)).join('')}</select></label>
          <label class="${ui.field}" data-subcategory-field hidden>${th('sell.subcategory')}<select class="${ui.select}" name="subcategoryId" data-subcategory-select></select></label>
          <label class="${ui.field}">${th('sell.condition')}<select class="${ui.select}" name="condition">${CONDITIONS.map((value) => option(value, conditionLabel(value), listing?.condition ?? 'GOOD')).join('')}</select></label>
          <div class="${ui.field}"><span id="listing-description-label"><span data-editor-text="description-label">${th('sell.description')}</span></span>
            <div class="${ui.richEditor}" data-description>
              <textarea>${escapeHtml(richTextForEditor(listing?.description))}</textarea>
            </div>
          </div>`)}
        ${step(2, th('sell.pricingHint'), `
          <label class="${ui.field}">${currency ? th('sell.priceWithCurrency', { currency }) : th('sell.price')}<input class="${ui.input}" name="price" required min="0" step="${amountStep(currency)}" type="number" inputmode="decimal" placeholder="${th('sell.pricePlaceholder')}" value="${listing?.price ?? ''}"/></label>
          <label class="${ui.field}" data-stock-field ${options ? 'hidden' : ''}>${th('sell.stockQuantity')}<input class="${ui.input}" name="stockQuantity" required min="0" max="${MAX_STOCK_QUANTITY}" step="1" type="number" inputmode="numeric" value="${stockQuantity(listing ?? {})}"/><span class="${ui.hint}">${th('sell.stockQuantityHint')}</span></label>
          <div class="${ui.field}" data-product-options>
            <label class="${ui.row}" style="gap:8px;font-weight:600"><input type="checkbox" data-options-toggle ${options ? 'checked' : ''}/>${th('options.toggle')}</label>
            <span class="${ui.hint}">${th('options.hint')}</span>
            <div class="${ui.stackSm}" data-options-editor ${options ? '' : 'hidden'}>
              <label class="${ui.field}">${th('options.name')}<input class="${ui.input}" data-option-name maxlength="${MAX_OPTION_TEXT}" placeholder="${th('options.namePlaceholder')}" value="${escapeHtml(options?.name ?? '')}"/></label>
              <div class="${ui.row}" style="font-size:.85em;color:var(--mp-muted)"><span style="flex:2">${th('options.value')}</span><span style="flex:1">${th('options.stock')}</span></div>
              <div class="${ui.stackSm}" data-option-rows>${(options?.values ?? [{ label: '', stock: 1 }, { label: '', stock: 1 }]).map((value) => optionRow(value.label, value.stock)).join('')}</div>
              <div><button type="button" class="${ui.btn} ${ui.small}" data-option-add>${icon('plus')}${th('options.addValue')}</button></div>
            </div>
          </div>`)}
        ${step(3, th('sell.locationHint'), `
          <label class="${ui.field}">${th('sell.country')}<select class="${ui.select}" name="country" required>${option('', th('sell.countryPlaceholder'), countryCode(listing?.country, countries))}${countries.map(({ iso2, name }) => option(iso2, name, countryCode(listing?.country, countries))).join('')}</select>${typedField('country', 100)}</label>
          <label class="${ui.field}">${th('sell.state')}<select class="${ui.select}" name="state" required disabled><option value="">${th('sell.statePlaceholder')}</option></select>${typedField('state', 100)}</label>
          <label class="${ui.field}">${th('sell.city')}<select class="${ui.select}" name="city" required disabled><option value="">${th('sell.cityPlaceholder')}</option></select>${typedField('city', 100, th('sell.cityPlaceholder'))}</label>
          <label class="${ui.field}">${th('sell.area')}<input class="${ui.input}" name="location" maxlength="200" placeholder="${th('sell.areaPlaceholder')}" value="${escapeHtml(listingArea(listing))}"/></label>
          <div class="${ui.row}"><button type="button" class="${ui.btn} ${ui.small}" data-use-location>${icon('locate')}<span data-editor-text="use-location">${th('sell.useLocation')}</span></button><span class="${ui.hint}" data-location-note>${listing && isValidCoordinates({ latitude: listing.latitude, longitude: listing.longitude }) ? th('sell.onMap') : ''}</span></div>
          <label class="${ui.field}">${th('sell.delivery')}<select class="${ui.select}" name="deliveryMethod" data-delivery-select>${DELIVERY_METHODS.map((value) => option(value, t(`delivery.option.${value}`), listing?.deliveryMethod ?? 'PICKUP')).join('')}</select></label>
          <label class="${ui.field}" data-shipping-field ${(listing?.deliveryMethod ?? 'PICKUP') === 'PICKUP' ? 'hidden' : ''}>${currency ? th('sell.shippingFeeWithCurrency', { currency }) : th('sell.shippingFee')}<input class="${ui.input}" name="shippingFee" min="0" step="${amountStep(currency)}" type="number" inputmode="decimal" placeholder="0" value="${listing?.shippingFee || ''}"/><span class="${ui.hint}">${th('sell.shippingFeeHint')}</span></label>`)}
        <div class="${ui.formFooter}">
          <p class="${ui.status}" data-status role="status" aria-live="polite"></p>
          <div class="${ui.row} ${ui.stepActions}">
            <button type="button" class="${ui.btn} ${ui.ghost}" data-cancel data-editor-text="cancel">${th('common.cancel')}</button>
            <button type="button" class="${ui.btn}" data-back hidden>${icon('back')}<span>${th('sell.back')}</span></button>
            ${listing
              // Editing: any step can be saved, so Continue is secondary.
              ? `<button type="button" class="${ui.btn}" data-next><span>${th('sell.next')}</span>${icon('next')}</button>
                 <button type="submit" class="${ui.btn} ${ui.primary} ${ui.large}" data-editor-text="save-changes">${th('sell.saveChanges')}</button>`
              : `<button type="submit" class="${ui.btn} ${ui.primary} ${ui.large}" data-next><span>${th('sell.next')}</span>${icon('next')}</button>
                 <button type="submit" class="${ui.btn} ${ui.primary} ${ui.large}" data-publish data-editor-text="submit" hidden>${th('sell.publish')}</button>`}
          </div>
        </div>
      </form>
    </div>`;

    applyWidgetEditorSettings(this);
    this.step = 0; this.furthestStep = 0;
    this.showStep(0, false);
    this.renderPreviews();
    this.$('[data-back]')?.addEventListener('click', () => this.showStep(this.step - 1));
    // Editing: Continue is a plain button; for a new listing it submits the form, so Enter moves on too.
    if (listing) this.$('[data-next]')?.addEventListener('click', () => this.goToStep(this.step + 1));
    this.querySelectorAll<HTMLButtonElement>('[data-goto]').forEach((button) => button.addEventListener('click', () => this.goToStep(Number(button.dataset.goto))));
    const categorySelect = this.$('[data-category-select]') as HTMLSelectElement;
    const renderSubcategories = (selected?: string) => {
      const children = subcategoriesOf(categories, categorySelect.value), field = this.$('[data-subcategory-field]') as HTMLElement;
      field.hidden = children.length === 0;
      (this.$('[data-subcategory-select]') as HTMLSelectElement).innerHTML = children.length
        ? option('', t('sell.chooseSubcategory')) + children.map((child) => option(child.slug, child.title, selected)).join('') : '';
    };
    renderSubcategories(listing?.subcategoryId);
    const deliverySelect = this.$('[data-delivery-select]') as HTMLSelectElement;
    deliverySelect.addEventListener('change', () => { (this.$('[data-shipping-field]') as HTMLElement).hidden = deliverySelect.value === 'PICKUP'; });
    categorySelect.addEventListener('change', () => renderSubcategories());
    this.bindOptionsEditor();
    void this.bindLocationSelectors(countries, listing);
    void this.setupDescriptionEditor(richTextForEditor(listing?.description));
    this.$('[data-files]')?.addEventListener('change', (event) => this.addFiles(event.currentTarget as HTMLInputElement));
    this.$('[data-cancel]')?.addEventListener('click', () => {
      if (this.embedded) this.emit('listing-editor-cancel');
      else go(listing ? listingUrl(listing) : PAGES.browse);
    });
    this.$('[data-form]')?.addEventListener('submit', (event) => void this.submit(event));
    this.$('[data-use-location]')?.addEventListener('click', () => void this.useCurrentLocation());
    // Typing a different address discards a GPS fix that no longer matches it.
    ['location', 'city', 'state', 'country'].forEach((name) => this.querySelectorAll(`[name="${name}"]`).forEach((field) => field.addEventListener('input', () => { this.gpsPosition = null; })));
  }

  /** Cascading country, state, and city selects backed by the shared CountriesNow proxy. */
  private async bindLocationSelectors(countries: LocationCountry[], listing: EditableListing | null) {
    const country = this.$('select[name="country"]') as HTMLSelectElement | null;
    const state = this.$('select[name="state"]') as HTMLSelectElement | null;
    const city = this.$('select[name="city"]') as HTMLSelectElement | null;
    if (!country || !state || !city) return;
    const stateSelect = state;
    const citySelect = city;
    const placeholder = (select: HTMLSelectElement, label: string) => { select.innerHTML = `<option value="">${escapeHtml(label)}</option>`; };
    // Without a list to choose from (the lookup failed, or it knows no states or cities there), the seller types it.
    const locationError = () => this.setStatus(t('sell.locationTypeIt'), 'error');

    if (!countries.length) {
      useTypedField(country, true, listing?.country);
      useTypedField(stateSelect, true, listing?.state);
      useTypedField(citySelect, true, listing?.city);
      locationError();
      return;
    }

    async function loadCities(widget: AddListingWidget, countryCodeValue: string, stateCode: string, preferredCity?: string) {
      useTypedField(citySelect, false);
      citySelect.disabled = true;
      placeholder(citySelect, t('sell.locationLoading'));
      try {
        const values = await api<LocationCity[]>(`/api/location?type=cities&country=${encodeURIComponent(countryCodeValue)}&state=${encodeURIComponent(stateCode)}`);
        const entries = Array.isArray(values) ? values : [];
        citySelect.innerHTML = `<option value="">${escapeHtml(th('sell.cityPlaceholder'))}</option>${entries.map((item) => `<option value="${escapeHtml(item.name)}">${escapeHtml(item.name)}</option>`).join('')}`;
        if (preferredCity && !entries.some((item) => item.name.toLocaleLowerCase() === preferredCity.toLocaleLowerCase())) {
          citySelect.insertAdjacentHTML('beforeend', `<option value="${escapeHtml(preferredCity)}">${escapeHtml(preferredCity)}</option>`);
        }
        citySelect.value = entries.find((item) => item.name.toLocaleLowerCase() === preferredCity?.toLocaleLowerCase())?.name ?? preferredCity ?? '';
        citySelect.disabled = false;
        if (!entries.length) useTypedField(citySelect, true, preferredCity);
        widget.setStatus('');
      } catch (error) {
        console.error('Unable to load listing cities', error);
        placeholder(citySelect, th('sell.cityPlaceholder'));
        useTypedField(citySelect, true, preferredCity);
        locationError();
      }
    }

    async function loadStates(widget: AddListingWidget, countryCodeValue: string, preferredState?: string, preferredCity?: string) {
      useTypedField(stateSelect, false);
      useTypedField(citySelect, false);
      stateSelect.disabled = true;
      citySelect.disabled = true;
      placeholder(stateSelect, t('sell.locationLoading'));
      placeholder(citySelect, th('sell.cityPlaceholder'));
      try {
        const values = await api<LocationState[]>(`/api/location?type=states&country=${encodeURIComponent(countryCodeValue)}`);
        const entries = Array.isArray(values) ? values : [];
        stateSelect.innerHTML = `<option value="">${escapeHtml(th('sell.statePlaceholder'))}</option>${entries.map((item) => `<option value="${escapeHtml(item.iso2)}">${escapeHtml(item.name)}</option>`).join('')}`;
        const selected = entries.find((item) => item.iso2.toLocaleLowerCase() === preferredState?.toLocaleLowerCase() || item.name.toLocaleLowerCase() === preferredState?.toLocaleLowerCase());
        stateSelect.value = selected?.iso2 ?? '';
        stateSelect.disabled = false;
        if (!entries.length) {
          // No states known here: the state is optional, and the city is typed.
          useTypedField(stateSelect, true, preferredState);
          useTypedField(citySelect, true, preferredCity);
        } else if (selected) await loadCities(widget, countryCodeValue, selected.iso2, preferredCity);
        else if (preferredCity) {
          // Keep a legacy city visible while the seller chooses its state.
          citySelect.innerHTML = `<option value="">${escapeHtml(th('sell.cityPlaceholder'))}</option><option value="${escapeHtml(preferredCity)}" selected>${escapeHtml(preferredCity)}</option>`;
          citySelect.disabled = true;
        }
        widget.setStatus('');
      } catch (error) {
        console.error('Unable to load listing states', error);
        placeholder(stateSelect, th('sell.statePlaceholder'));
        useTypedField(stateSelect, true, preferredState);
        useTypedField(citySelect, true, preferredCity);
        locationError();
      }
    }

    country.addEventListener('change', () => {
      this.gpsPosition = null;
      useTypedField(stateSelect, false);
      useTypedField(citySelect, false);
      placeholder(stateSelect, th('sell.statePlaceholder'));
      placeholder(citySelect, th('sell.cityPlaceholder'));
      stateSelect.disabled = true;
      citySelect.disabled = true;
      if (country.value) void loadStates(this, country.value);
    });
    stateSelect.addEventListener('change', () => {
      this.gpsPosition = null;
      placeholder(citySelect, th('sell.cityPlaceholder'));
      citySelect.disabled = true;
      if (country.value && stateSelect.value) void loadCities(this, country.value, stateSelect.value);
    });

    const initialCountry = countryCode(listing?.country, countries);
    if (initialCountry) {
      country.value = initialCountry;
      await loadStates(this, initialCountry, listing?.state, listing?.city);
    }
  }

  /** Options (e.g. sizes) with their own stock: replace the single stock field while on. */
  private bindOptionsEditor() {
    const toggle = this.$('[data-options-toggle]') as HTMLInputElement | null, editor = this.$('[data-options-editor]'), rows = this.$('[data-option-rows]');
    if (!toggle || !editor || !rows) return;
    const stockField = this.$('[data-stock-field]');
    const sync = () => {
      editor.hidden = !toggle.checked;
      if (stockField) stockField.hidden = toggle.checked;
      (this.querySelector('[name="stockQuantity"]') as HTMLInputElement | null)?.toggleAttribute('required', !toggle.checked);
      const add = this.$('[data-option-add]') as HTMLButtonElement | null;
      if (add) add.disabled = rows.children.length >= MAX_OPTION_VALUES;
    };
    toggle.addEventListener('change', sync);
    this.$('[data-option-add]')?.addEventListener('click', () => {
      rows.insertAdjacentHTML('beforeend', optionRow());
      (rows.lastElementChild?.querySelector('[data-option-label]') as HTMLInputElement | null)?.focus();
      sync();
    });
    rows.addEventListener('click', (event) => {
      const remove = (event.target as HTMLElement).closest('[data-option-remove]');
      if (remove) { remove.closest('[data-option-row]')?.remove(); sync(); }
    });
    sync();
  }

  /** The options as entered, or null when the item has none. */
  private readOptions(): ListingOptions | null {
    if (!(this.$('[data-options-toggle]') as HTMLInputElement | null)?.checked) return null;
    return {
      name: (this.$('[data-option-name]') as HTMLInputElement | null)?.value.trim() ?? '',
      values: [...this.querySelectorAll<HTMLElement>('[data-option-row]')].map((row) => ({
        label: (row.querySelector('[data-option-label]') as HTMLInputElement).value.trim(),
        stock: (row.querySelector('[data-option-stock]') as HTMLInputElement).valueAsNumber,
      })).filter((value) => value.label || Number.isFinite(value.stock) && value.stock > 0),
    };
  }

  /** Mounts the SunEditor description editor; loaded on demand to keep the widget light. */
  private async setupDescriptionEditor(content: string) {
    this.destroyDescriptionEditor();
    const mount = this.$('[data-description] textarea');
    if (!(mount instanceof HTMLTextAreaElement)) return;
    let editorModule: typeof import('../../../../lib/description-editor');
    try { editorModule = await import('../../../../lib/description-editor'); } catch (error) {
      console.error('Unable to load the description editor', error);
      return this.setStatus(t('sell.editorFailed'), 'error');
    }
    // The form may have been re-rendered while the editor loaded.
    if (!mount.isConnected) return;
    const { createDescriptionEditor } = editorModule;
    const editor = createDescriptionEditor({
      element: mount, content, labelledBy: 'listing-description-label',
      placeholder: t('sell.descriptionPlaceholder'),
    });
    this.descriptionEditor = editor;
  }

  /**
   * Stripe payout setup for approved sellers: choose a country and continue to Stripe, finish an
   * interrupted setup, or wait while Stripe verifies. Once payouts are active, the listing form shows.
   */
  private async renderPayoutSetup(root: HTMLElement, optional: boolean) {
    this.payoutChecks += 1;
    root.innerHTML = `<div class="${ui.narrow} ${ui.card} ${ui.padLg} ${ui.stack}" aria-busy="true"><div class="${ui.skeleton}" style="height:28px;width:45%"></div><div class="${ui.skeleton}" style="height:80px"></div><div class="${ui.skeleton}" style="height:42px"></div></div>`;
    let account: PayoutAccountResponse;
    try { account = await api<PayoutAccountResponse>('/api/stripe/account'); } catch (error) {
      root.innerHTML = `<div class="${ui.narrow} ${ui.card}" role="alert">${emptyState(t('payouts.loadFailed'), escapeHtml(errorMessage(error)), 'wallet')}</div>`;
      return;
    }
    // Checking with Stripe may have just finished the setup: show the listing form.
    if (!account.configured || account.status === 'ACTIVE' || (!account.required && !optional)) { void this.render(); return; }
    const { status } = account;

    // Stripe sends sellers back with ?stripe=refresh when their link expired: get a new one.
    if (!this.resumedOnboarding && status !== 'NOT_STARTED' && await queryParam(STRIPE_RETURN_PARAM) === 'refresh') {
      this.resumedOnboarding = true;
      try { await openOnboarding(account.country, account.livemode); return; } catch (error) { console.error('Unable to reopen Stripe setup', error); }
    }

    const selected = account.country || (account.countries.includes(account.defaultCountry) ? account.defaultCountry : '');
    const countryField = status === 'NOT_STARTED' && account.countries.length
      ? `<label class="${ui.field}">${th('payouts.country')}<select class="${ui.select}" name="country" required>${selected ? '' : `<option value="">${th('payouts.chooseCountry')}</option>`}${sortedCountries(account.countries).map(({ code, name }) => `<option value="${escapeHtml(code)}" ${code === selected ? 'selected' : ''}>${escapeHtml(name)}</option>`).join('')}</select><span class="${ui.hint}">${th('payouts.countryHint')}</span></label>`
      : account.country ? `<p class="${ui.muted}">${th('payouts.countryLocked', { country: countryName(account.country) })}</p>` : '';
    const action = status === 'IN_REVIEW' ? 'payouts.check' : status === 'NOT_STARTED' ? 'payouts.start' : 'payouts.finish';
    root.innerHTML = `<div class="${ui.narrow}">
      <div class="${ui.pageHead}"><div class="${ui.stackSm}"><span class="${ui.eyebrow}">${icon('wallet')} ${th('payouts.eyebrow')}</span>
        <h1 class="${ui.title}">${th('payouts.title')}</h1>
        <p class="${ui.lead}">${th(account.livemode ? 'payouts.intro' : 'payouts.introSandbox')}</p></div></div>
      <form class="${ui.card}" data-payouts novalidate>
        <section class="${ui.formSection}">
          <div class="${ui.row}">${payoutPill(status)}${testModePill(account.livemode)}</div>
          <p>${th(`payouts.message.${status}`)}</p>
          ${account.livemode ? '' : `<p class="${ui.hint}">${th('payouts.testModeHint')}</p>`}
          ${countryField}
        </section>
        <div class="${ui.formFooter}">
          <p class="${ui.status}" data-status role="status" aria-live="polite"></p>
          <div class="${ui.row}" style="margin-inline-start:auto">
            ${optional ? `<button type="button" class="${ui.btn} ${ui.ghost}" data-skip>${th('payouts.notNow')}</button>` : ''}
            ${account.canOpenDashboard ? `<button type="button" class="${ui.btn}" data-stripe-dashboard>${th('payouts.dashboard')}</button>` : ''}
            <button type="submit" class="${ui.btn} ${ui.primary} ${ui.large}">${th(action)}</button>
          </div>
        </div>
      </form>
    </div>`;
    applyWidgetEditorSettings(this);
    const form = this.$('[data-payouts]') as HTMLFormElement;
    this.$('[data-skip]')?.addEventListener('click', () => go(PAGES.sell));
    this.$('[data-stripe-dashboard]')?.addEventListener('click', () => openStripeDashboard().catch((error) => this.setStatus(errorMessage(error), 'error')));
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const button = form.querySelector<HTMLButtonElement>('[type="submit"]');
      if (status === 'IN_REVIEW') { this.payoutChecks = 0; void this.renderPayoutSetup(root, optional); return; }
      const country = account.country || String(new FormData(form).get('country') ?? '');
      if (!country) { this.setStatus(t('payouts.chooseCountry'), 'error'); return; }
      if (button) button.disabled = true;
      this.setStatus(t('payouts.opening'));
      try { await openOnboarding(country, account.livemode); } catch (error) {
        this.setStatus(errorMessage(error), 'error');
        if (button) button.disabled = false;
      }
    });
  }

  /** Seller application: the form (new or rejected applicants) or the under-review state. */
  private renderApplication(root: HTMLElement, access: SellerAccess) {
    if (access.status === 'PENDING') {
      root.innerHTML = `<div class="${ui.narrow} ${ui.card}">${emptyState(t('apply.pendingTitle'),
        th('apply.pendingMessage'), 'clock',
        `<button type="button" class="${ui.btn}" data-browse>${th('detail.browseCta')}</button>`)}</div>`;
      this.$('[data-browse]')?.addEventListener('click', () => go(PAGES.browse));
      return;
    }
    const rejected = access.status === 'REJECTED', saved = access.application;
    const value = (key: keyof VendorApplicationInput) => escapeHtml(saved?.[key] ?? '');
    root.innerHTML = `<div class="${ui.narrow}">
      <div class="${ui.pageHead}"><div class="${ui.stackSm}"><span class="${ui.eyebrow}">${icon('store')} ${th('apply.eyebrow')}</span>
        <h1 class="${ui.title}">${th(rejected ? 'apply.updateTitle' : 'apply.title')}</h1>
        <p class="${ui.lead}">${th('apply.intro')}</p></div></div>
      ${rejected ? `<div class="${ui.trust}" role="alert" style="margin-bottom:16px">${icon('flag')}<div><strong>${th('apply.notApproved')}</strong>${access.feedback ? `<br>${th('apply.feedback', { feedback: access.feedback })}` : ''}<br>${th('apply.resubmitHint')}</div></div>` : ''}
      <form class="${ui.card}" data-apply novalidate>
        <section class="${ui.formSection}">
          <div class="${ui.formGrid}">
            <label class="${ui.field}">${th('apply.businessName')}<input class="${ui.input}" name="businessName" required maxlength="${VENDOR_LIMITS.businessName}" value="${value('businessName')}"/></label>
            <label class="${ui.field}">${th('sell.city')}<input class="${ui.input}" name="city" required maxlength="${VENDOR_LIMITS.city}" placeholder="${th('apply.cityPlaceholder')}" value="${value('city')}"/></label>
          </div>
          <div class="${ui.formGrid}">
            <label class="${ui.field}">${th('apply.phone')} <span class="${ui.hint}">${th('common.optional')}</span><input class="${ui.input}" name="phone" type="tel" maxlength="${VENDOR_LIMITS.phone}" value="${value('phone')}"/></label>
            <label class="${ui.field}">${th('apply.website')} <span class="${ui.hint}">${th('common.optional')}</span><input class="${ui.input}" name="website" type="url" maxlength="${VENDOR_LIMITS.website}" placeholder="https://" value="${value('website')}"/></label>
          </div>
          <label class="${ui.field}">${th('apply.about')}<textarea class="${ui.textarea}" name="about" required maxlength="${VENDOR_LIMITS.about}" placeholder="${th('apply.aboutPlaceholder')}">${value('about')}</textarea></label>
        </section>
        <div class="${ui.formFooter}">
          <p class="${ui.status}" data-status role="status" aria-live="polite"></p>
          <button type="submit" class="${ui.btn} ${ui.primary} ${ui.large}" style="margin-inline-start:auto">${th(rejected ? 'apply.resubmit' : 'apply.submit')}</button>
        </div>
      </form>
    </div>`;
    applyWidgetEditorSettings(this);
    const form = this.$('[data-apply]') as HTMLFormElement | null;
    form?.addEventListener('submit', async (event) => {
      event.preventDefault();
      const data = new FormData(form);
      const input = Object.fromEntries(['businessName', 'phone', 'city', 'website', 'about'].map((key) => [key, String(data.get(key) ?? '').trim()])) as unknown as VendorApplicationInput;
      const invalid = validateVendorApplication(input);
      if (invalid) { this.setStatus(t(invalid), 'error'); return; }
      const button = form.querySelector<HTMLButtonElement>('[type="submit"]');
      if (button) button.disabled = true;
      this.setStatus(t('common.submitting'));
      try {
        const next = await api<SellerAccess>('/api/vendor-application', { method: 'POST', body: input });
        this.renderApplication(root, next);
      } catch (error) {
        this.setStatus(errorMessage(error), 'error');
        if (button) button.disabled = false;
      }
    });
  }

  private async useCurrentLocation() {
    const note = this.$('[data-location-note]');
    if (note) note.textContent = t('browse.findingYou');
    try {
      this.gpsPosition = await currentPosition();
      if (note) note.textContent = `✓ ${t('sell.usingLocation')}`;
    } catch (error) { if (note) note.textContent = errorMessage(error); }
  }

  /**
   * Coordinates to save: the GPS fix if the seller used it; otherwise the typed address, located only when
   * it's new or changed. When a changed address can't be located, the old map position is cleared.
   */
  private async resolveCoordinates(details: { location: string; city: string; state?: string; country: string }): Promise<{ latitude?: number | null; longitude?: number | null }> {
    if (this.gpsPosition) return { latitude: this.gpsPosition.latitude, longitude: this.gpsPosition.longitude };
    const previous = this.editing;
    const addressChanged = !previous || previous.location !== details.location || previous.city !== details.city || previous.state !== details.state || previous.country !== details.country;
    const hadCoordinates = isValidCoordinates({ latitude: previous?.latitude, longitude: previous?.longitude });
    if (!addressChanged && hadCoordinates) return {};
    this.setStatus(t('sell.locating'));
    try {
      const address = [details.location, details.city, details.state, details.country].filter(Boolean).join(', ');
      const place = await geocode(address) ?? await geocode(`${details.city}, ${details.state}, ${details.country}`);
      if (place) return { latitude: place.latitude, longitude: place.longitude };
    } catch { /* location is optional; save the listing without it */ }
    return previous ? { latitude: null, longitude: null } : {};
  }

  private addFiles(input: HTMLInputElement) {
    const files = Array.from(input.files ?? []);
    input.value = '';
    const invalid = files.find((file) => !file.type.startsWith('image/') || !file.size || file.size > maxListingImageSize);
    if (invalid) return this.setStatus(t('sell.fileInvalid', { name: invalid.name }), 'error');
    const room = maxListingImages - this.photos.length;
    if (files.length > room) this.setStatus(t('sell.tooManyPhotos', { max: maxListingImages }), 'error');
    else this.setStatus('');
    const added = files.slice(0, Math.max(room, 0)).map((file) => ({ url: URL.createObjectURL(file), file }));
    this.photos.push(...added);
    added.forEach((photo) => this.startUpload(photo));
    this.renderPreviews();
  }

  private updateUploadStatus() {
    const files = this.photos.filter((photo) => photo.file);
    const total = files.reduce((sum, photo) => sum + (photo.file?.size ?? 0), 0);
    if (!total) return;
    const sent = files.reduce((sum, photo) =>
      sum + (photo.file?.size ?? 0) * (photo.uploadedUrl ? 100 : photo.progress ?? 0), 0);
    this.setStatus(t('sell.uploading', { progress: Math.floor(sent / total) }));
  }

  private startUpload(photo: Photo) {
    if (!photo.file || photo.pending || photo.uploadedUrl) return;
    const file = photo.file;
    const controller = new AbortController();
    photo.controller = controller;
    photo.error = undefined;
    photo.progress = 0;
    photo.pending = uploadListingImage(file, (progress) => {
      if (controller.signal.aborted || progress <= (photo.progress ?? 0)) return;
      photo.progress = progress;
      if (this.$('[data-form]')?.inert) this.updateUploadStatus();
      const badge = this.$(`[data-progress="${this.photos.indexOf(photo)}"]`);
      if (badge) badge.textContent = `${progress}%`;
    }, controller.signal).then((url) => {
      photo.uploadedUrl = url;
    }).catch((error) => {
      if (controller.signal.aborted) return;
      photo.error = errorMessage(error, t('upload.finishFailed', { name: file.name }));
      if (error instanceof ApiClientError && error.needsSignIn) void promptSignIn();
    }).finally(() => {
      photo.pending = undefined;
      photo.controller = undefined;
      if (!controller.signal.aborted) this.renderPreviews();
    });
  }

  private renderPreviews() {
    const container = this.$('[data-previews]');
    if (!container) return;
    container.innerHTML = this.photos.map((photo, index) => `
      <div class="${ui.preview}">
        <img src="${escapeHtml(photo.url)}" alt="${th('common.photoNumber', { number: index + 1 })}"/>
        ${index === 0 ? `<span class="${ui.coverTag}">${th('sell.cover')}</span>` : ''}
        ${photo.pending ? `<span class="${ui.uploadBadge}" data-progress="${index}" role="status">${photo.progress}%</span>` : ''}
        ${photo.error ? `<button type="button" data-retry="${index}" title="${escapeHtml(photo.error)}">${th('common.tryAgain')}</button>` : ''}
        <button type="button" data-remove="${index}" aria-label="${th('sell.removePhotoNumber', { number: index + 1 })}">${icon('x')}</button>
      </div>`).join('');
    container.querySelectorAll<HTMLButtonElement>('[data-retry]').forEach((button) => button.addEventListener('click', () => {
      this.startUpload(this.photos[Number(button.dataset.retry)]);
      this.setStatus('');
      this.renderPreviews();
    }));
    container.querySelectorAll<HTMLButtonElement>('[data-remove]').forEach((button) => button.addEventListener('click', async () => {
      const index = Number(button.dataset.remove);
      const confirmed = await confirmDialog(this.querySelector('[data-widget-root]') ?? this, {
        title: t('sell.removePhotoTitle'),
        message: t(index === 0 && this.photos.length > 1 ? 'sell.removeCoverMessage' : 'sell.removePhotoMessage'),
        confirmLabel: t('sell.removePhoto'),
      });
      if (!confirmed) return;
      const [removed] = this.photos.splice(index, 1);
      if (removed) this.disposePhoto(removed);
      this.renderPreviews();
    }));
  }

  /** Shows one step: its section, the stepper's state and the footer buttons for it. */
  private showStep(index: number, focus = true) {
    const last = STEPS.length - 1;
    this.step = Math.min(Math.max(index, 0), last);
    this.furthestStep = Math.max(this.furthestStep, this.step);
    this.querySelectorAll<HTMLElement>('[data-step]').forEach((section) => { section.hidden = Number(section.dataset.step) !== this.step; });
    this.querySelectorAll<HTMLButtonElement>('[data-goto]').forEach((button) => {
      const at = Number(button.dataset.goto);
      button.dataset.state = at === this.step ? 'current' : at < this.step ? 'done' : 'todo';
      // A new listing goes forward one step at a time; an existing one can open any step.
      button.disabled = !this.editing && at > this.furthestStep;
      if (at === this.step) button.setAttribute('aria-current', 'step'); else button.removeAttribute('aria-current');
      const number = button.querySelector('[data-step-num]');
      if (number) number.innerHTML = at < this.step ? icon('check') : String(at + 1);
    });
    const back = this.$('[data-back]'), next = this.$('[data-next]'), publish = this.$('[data-publish]');
    if (back) back.hidden = this.step === 0;
    if (next) next.hidden = this.step === last;
    if (publish) publish.hidden = this.step !== last;
    this.setStatus('');
    if (!focus) return;
    const form = this.$('[data-form]');
    if (form && form.getBoundingClientRect().top < 0) form.scrollIntoView({ block: 'start', behavior: 'smooth' });
    this.$(`#sell-step-${this.step}`)?.focus({ preventScroll: true });
  }

  /** Moves to a step. Going forward, the steps before it must be complete: the first problem is shown instead. */
  private goToStep(target: number) {
    const form = this.$('[data-form]') as HTMLFormElement | null;
    if (!form || target === this.step) return;
    if (target > this.step) {
      const problem = this.findProblem(form, target - 1);
      if (problem) {
        if (problem.step !== this.step) this.showStep(problem.step);
        return this.setStatus(problem.message, 'error');
      }
    }
    this.showStep(target);
  }

  /** The listing as entered, checked against the listing rules. */
  private readDetails(form: HTMLFormElement) {
    const data = new FormData(form);
    const city = String(data.get('city') ?? '').trim(), area = String(data.get('location') ?? '').trim();
    const country = locationText(form, 'country'), state = locationText(form, 'state');
    const options = this.readOptions();
    // With options, the stock is their sum (the server works it out); null removes options an item had.
    const hadOptions = Boolean(this.editing && listingOptions(this.editing));
    const quantity = options ? undefined : form.querySelector<HTMLInputElement>('[name="stockQuantity"]')?.valueAsNumber;
    const previousStockQuantity = this.editing ? stockQuantity(this.editing) : undefined;
    const details = listingDetailsSchema.safeParse({
      title: String(data.get('title') ?? ''), description: this.descriptionEditor && !this.descriptionEditor.isEmpty ? this.descriptionEditor.getHTML() : '', price: Number(data.get('price')),
      categoryId: String(data.get('categoryId') ?? ''), subcategoryId: String(data.get('subcategoryId') ?? ''), condition: String(data.get('condition') ?? 'GOOD'),
      deliveryMethod: String(data.get('deliveryMethod') ?? 'PICKUP'), location: [area, city, state].filter(Boolean).join(', '), city, state, country,
      shippingFee: data.get('deliveryMethod') === 'PICKUP' ? 0 : Number(data.get('shippingFee') || 0),
      stockQuantity: quantity === previousStockQuantity && !hadOptions ? undefined : quantity,
      ...(options ? { options } : hadOptions ? { options: null } : {}),
    });
    return { details, previousStockQuantity, city, country };
  }

  /** The first thing to fix on the steps up to `upTo`, and the step it's on; null when they're complete. */
  private findProblem(form: HTMLFormElement, upTo = STEPS.length - 1): { step: number; message: string } | null {
    const problems: { step: number; message: string }[] = [];
    if (!this.photos.length) problems.push({ step: 0, message: t('sell.photoRequired') });
    const { details, city, country } = this.readDetails(form);
    if (!details.success) {
      for (const issue of details.error.issues) {
        const field = String(issue.path[0] ?? '');
        const message = field === 'price' ? t('validation.price') : issue.message ? translateKey(issue.message) : '';
        const label = FIELD_LABELS[field] ? t(FIELD_LABELS[field]) : t('sell.checkField');
        problems.push({ step: stepOf(field), message: message ? t('form.fieldError', { field: label, message }) : t('sell.checkDetails') });
      }
    }
    // A state is required only when there is a list to choose it from.
    const stateList = form.querySelector<HTMLSelectElement>('select[name="state"]:enabled');
    if (!country || !city || (stateList && !stateList.value)) problems.push({ step: LOCATION_STEP, message: t('sell.checkDetails') });
    // sort is stable, so the earliest step's first problem wins.
    return problems.filter((problem) => problem.step <= upTo).sort((a, b) => a.step - b.step)[0] ?? null;
  }

  private async submit(event: Event) {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    // A new listing's form submits on each step (Continue, or Enter in a field): move on until the last.
    if (!this.editing && this.step < STEPS.length - 1) return this.goToStep(this.step + 1);
    const problem = this.findProblem(form);
    if (problem) {
      if (problem.step !== this.step) this.showStep(problem.step);
      return this.setStatus(problem.message, 'error');
    }
    const { details, previousStockQuantity } = this.readDetails(form);
    if (!details.success) return this.setStatus(t('sell.checkDetails'), 'error');
    const button = form.querySelector<HTMLButtonElement>('button[type="submit"]:not([hidden])');
    if (button) button.disabled = true;
    try {
      const photos = this.photos.slice();
      const pending = photos.map((photo) => photo.pending).filter(Boolean);
      if (pending.length) {
        form.inert = true;
        this.updateUploadStatus();
        try { await Promise.all(pending); }
        finally { form.inert = false; }
      }
      if (photos.length !== this.photos.length || photos.some((photo, i) => photo !== this.photos[i])) return;
      const failed = photos.find((photo) => photo.file && !photo.uploadedUrl);
      if (failed) {
        this.showStep(0);
        return this.setStatus(failed.error || t('sell.saveFailed'), 'error');
      }
      const images = photos.map((photo) => photo.uploadedUrl ?? photo.url);
      const payload = { ...listingInputSchema.parse({ ...details.data, images, coverImage: images[0] }), previousStockQuantity, ...await this.resolveCoordinates(details.data) };
      this.setStatus(t(this.editing ? 'sell.saving' : 'sell.publishing'));
      const result = this.editing
        ? await api<{ listing: { _id: string } }>(`/api/listings/${encodeURIComponent(this.editing._id)}`, { method: 'PATCH', body: payload })
        : await api<{ listing: { _id: string } }>('/api/listings', { method: 'POST', body: payload });
      this.setStatus(t(this.editing ? 'sell.changesSaved' : 'sell.published'), 'success');
      if (this.embedded) this.emit('listing-editor-saved', { id: result.listing._id });
      else go(listingUrl(result.listing));
    } catch (error) {
      if (error instanceof ApiClientError && error.needsSignIn) await promptSignIn();
      this.setStatus(errorMessage(error, t('sell.saveFailed')), 'error');
    } finally { if (button) button.disabled = false; }
  }
}

export default AddListingWidget;
