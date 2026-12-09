import ui from '../../../../lib/marketplace-ui.module.css';
import { confirmDialog } from '../../../../lib/confirm-dialog';
import { applyWidgetEditorSettings, EDITOR_ATTRIBUTES, EDITOR_COPY_ATTRIBUTES } from '../../../../lib/widget-editor-settings';
import { listingDetailsSchema, listingInputSchema } from '../../../../lib/validation';
import { maxListingImageSize, maxListingImages, uploadListingImages } from '../../../../lib/upload-listing-images';
import { PAGES, type Place, api, currentPosition, errorMessage, escapeHtml, geocode, go, listingUrl, loadCategories, promptSignIn, queryParam, ApiClientError } from '../../../../lib/site-client';
import { isValidCoordinates } from '../../../../lib/geo';
import { icon } from '../../../../lib/icons';
import { emptyState } from '../../../../lib/listing-tile';
import { subcategoriesOf, topLevelCategories } from '../../../../lib/categories';
import { richTextForEditor, sanitizeRichText } from '../../../../lib/rich-text';
import { VENDOR_LIMITS, validateVendorApplication, type SellerAccess, type VendorApplicationInput } from '../../../../lib/vendor';

type EditableListing = {
  _id: string; title?: string; description?: string; price?: number; currency?: string; categoryId?: string; subcategoryId?: string; condition?: string;
  deliveryMethod?: string; city?: string; country?: string; location?: string; images?: string[]; coverImage?: string;
  latitude?: number; longitude?: number;
};
type Photo = { url: string; file?: File };
type Me = { signedIn: boolean; marketplace?: { defaultCurrency: string; requireApproval: boolean }; seller?: SellerAccess };

/** Create a listing, or edit one with /sell?edit=<listingId>. */
class AddListingWidget extends HTMLElement {
  static get observedAttributes() { return [...EDITOR_ATTRIBUTES, ...EDITOR_COPY_ATTRIBUTES]; }
  attributeChangedCallback() { applyWidgetEditorSettings(this); }

  private photos: Photo[] = [];
  private editing: EditableListing | null = null;
  /** Position from the device's GPS, kept until the seller edits the address fields. */
  private gpsPosition: Place | null = null;

  connectedCallback() { void this.render(); }

  private $(selector: string) { return this.querySelector<HTMLElement>(selector); }

  private setStatus(message: string, tone: 'error' | 'success' | '' = '') {
    const status = this.$('[data-status]');
    if (status) { status.textContent = message; status.dataset.tone = tone; }
  }

  async render() {
    this.innerHTML = `<section class="${ui.mpRoot}" data-widget-root><div class="${ui.narrow} ${ui.card} ${ui.padLg} ${ui.stack}" aria-busy="true"><div class="${ui.skeleton}" style="height:28px;width:45%"></div><div class="${ui.skeleton}" style="height:120px"></div><div class="${ui.skeleton}" style="height:42px"></div><div class="${ui.skeleton}" style="height:42px"></div></div></section>`;
    applyWidgetEditorSettings(this);
    const root = this.firstElementChild as HTMLElement;
    const editId = await queryParam('edit');
    const [categories, me] = await Promise.all([loadCategories(), api<Me>('/api/me').catch((): Me => ({ signedIn: false }))]);

    if (!me.signedIn) {
      root.innerHTML = `<div class="${ui.narrow} ${ui.card}">${emptyState('Sign in to start selling', 'List items in minutes and reach buyers nearby.', 'tag', `<button type="button" class="${ui.btn} ${ui.primary}" data-signin>Sign in</button>`)}</div>`;
      this.$('[data-signin]')?.addEventListener('click', async () => { if (await promptSignIn()) void this.render(); });
      return;
    }

    // New sellers apply first; the site admin approves them before they can post.
    if (!editId && me.seller && !me.seller.canSell) { this.renderApplication(root, me.seller); return; }

    this.editing = null; this.photos = [];
    if (editId) {
      try {
        const data = await api<{ listing: EditableListing; isOwner: boolean }>(`/api/listings/${encodeURIComponent(editId)}`);
        if (!data.isOwner) throw new Error('You can only edit your own listings.');
        this.editing = data.listing;
        const images = [data.listing.coverImage, ...(data.listing.images ?? [])].filter((url, index, all): url is string => Boolean(url) && all.indexOf(url) === index);
        this.photos = images.map((url) => ({ url }));
      } catch (error) {
        root.innerHTML = `<div class="${ui.narrow} ${ui.card}" role="alert">${emptyState('Can’t edit this listing', escapeHtml(errorMessage(error, 'Listing not found.')), 'tag')}</div>`;
        return;
      }
    }

    const listing = this.editing, currency = me.marketplace?.defaultCurrency ?? '';
    const option = (value: string, label: string, selected?: string) => `<option value="${escapeHtml(value)}" ${value === selected ? 'selected' : ''}>${escapeHtml(label)}</option>`;
    const intro = listing ? 'Update your listing details.' : me.marketplace?.requireApproval ? 'New listings are reviewed before they appear in the marketplace.' : 'Your listing appears in the marketplace as soon as you publish it.';
    const section = (title: string, hint: string, body: string) => `<section class="${ui.formSection}"><div class="${ui.formSectionHead}"><h2>${title}</h2><span class="${ui.hint}">${hint}</span></div>${body}</section>`;
    root.innerHTML = `<div class="${ui.narrow}">
      <div class="${ui.pageHead}"><div class="${ui.stackSm}"><span class="${ui.eyebrow}">${icon('tag')} ${listing ? 'Edit listing' : 'Sell an item'}</span><h1 class="${ui.title}" data-editor-text="heading">${listing ? 'Edit listing' : 'Item for sale'}</h1><p class="${ui.lead}">${intro}</p></div></div>
      <form class="${ui.card}" data-form novalidate>
        ${section('Photos', `Add up to ${maxListingImages} photos. The first one is the cover.`, `
          <label class="${ui.dropzone}">${icon('camera')}<strong>Add photos</strong><span>Click to upload · JPG or PNG, up to 100 MB each</span>
            <input type="file" accept="image/*" multiple data-files aria-label="Add photos"/></label>
          <div class="${ui.previews}" data-previews></div>`)}
        ${section('Details', 'Clear titles and honest descriptions sell faster.', `
          <label class="${ui.field}">Item name<input class="${ui.input}" name="title" required maxlength="120" placeholder="What are you selling?" value="${escapeHtml(listing?.title ?? '')}"/></label>
          <div class="${ui.formGrid}">
            <label class="${ui.field}">Price${currency ? ` (${escapeHtml(currency)})` : ''}<input class="${ui.input}" name="price" required min="0" step="0.01" type="number" inputmode="decimal" placeholder="0 for free" value="${listing?.price ?? ''}"/></label>
          </div>
          <div class="${ui.formGrid}">
            <label class="${ui.field}">Category<select class="${ui.select}" name="categoryId" required data-category-select>${option('', 'Choose a category')}${topLevelCategories(categories).map((category) => option(category.slug, `${category.icon} ${category.title}`.trim(), listing?.categoryId)).join('')}</select></label>
            <label class="${ui.field}" data-subcategory-field hidden>Subcategory<select class="${ui.select}" name="subcategoryId" data-subcategory-select></select></label>
          </div>
          <div class="${ui.formGrid}">
            <label class="${ui.field}">Condition<select class="${ui.select}" name="condition">${[['NEW', 'New'], ['LIKE_NEW', 'Used – like new'], ['GOOD', 'Used – good'], ['FAIR', 'Used – fair'], ['FOR_PARTS', 'For parts']].map(([value, label]) => option(value, label, listing?.condition ?? 'GOOD')).join('')}</select></label>
          </div>
          <div class="${ui.field}"><span id="listing-description-label">Description</span>
            <div class="${ui.richEditor}">
              <div class="${ui.richToolbar}" role="toolbar" aria-label="Description formatting">
                ${[['bold', 'Bold', '<strong>B</strong>'], ['italic', 'Italic', '<em>I</em>'], ['underline', 'Underline', '<u>U</u>'], ['insertUnorderedList', 'Bulleted list', '• List'], ['insertOrderedList', 'Numbered list', '1. List']]
                  .map(([command, label, glyph]) => `<button type="button" class="${ui.richButton}" data-format="${command}" aria-label="${label}" title="${label}" aria-pressed="false">${glyph}</button>`).join('')}
              </div>
              <div class="${ui.richContent}" contenteditable="true" role="textbox" aria-multiline="true" aria-labelledby="listing-description-label" data-description data-placeholder="Describe the item: brand, size, age, any flaws.">${richTextForEditor(listing?.description)}</div>
            </div>
          </div>`)}
        ${section('Location & delivery', 'Buyers searching nearby will find your item. Only an approximate area is shown.', `
          <div class="${ui.formGrid}">
            <label class="${ui.field}">Neighborhood / area<input class="${ui.input}" name="location" maxlength="200" placeholder="e.g. Downtown" value="${escapeHtml(listing?.location && listing.location !== listing.city ? listing.location : '')}"/></label>
            <label class="${ui.field}">City<input class="${ui.input}" name="city" required maxlength="100" placeholder="Your city" value="${escapeHtml(listing?.city ?? '')}"/></label>
            <label class="${ui.field}">Country<input class="${ui.input}" name="country" required maxlength="100" placeholder="Your country" value="${escapeHtml(listing?.country ?? '')}"/></label>
          </div>
          <div class="${ui.row}"><button type="button" class="${ui.btn} ${ui.small}" data-use-location>${icon('locate')}Use my current location</button><span class="${ui.hint}" data-location-note>${listing && isValidCoordinates({ latitude: listing.latitude, longitude: listing.longitude }) ? 'Shown on the map as an approximate area.' : ''}</span></div>
          <label class="${ui.field}">Delivery<select class="${ui.select}" name="deliveryMethod">${[['PICKUP', 'Local pickup only'], ['SHIPPING', 'Shipping only'], ['BOTH', 'Pickup or shipping']].map(([value, label]) => option(value, label, listing?.deliveryMethod ?? 'PICKUP')).join('')}</select></label>`)}
        <div class="${ui.formFooter}">
          <p class="${ui.status}" data-status role="status" aria-live="polite"></p>
          <div class="${ui.row}" style="margin-left:auto">
            <button type="button" class="${ui.btn} ${ui.ghost}" data-cancel data-editor-text="cancel">Cancel</button>
            <button type="submit" class="${ui.btn} ${ui.primary} ${ui.large}" data-editor-text="submit">${listing ? 'Save changes' : 'Publish listing'}</button>
          </div>
        </div>
      </form>
    </div>`;

    applyWidgetEditorSettings(this);
    this.renderPreviews();
    const categorySelect = this.$('[data-category-select]') as HTMLSelectElement;
    const renderSubcategories = (selected?: string) => {
      const children = subcategoriesOf(categories, categorySelect.value), field = this.$('[data-subcategory-field]') as HTMLElement;
      field.hidden = children.length === 0;
      (this.$('[data-subcategory-select]') as HTMLSelectElement).innerHTML = children.length
        ? option('', 'Choose a subcategory') + children.map((child) => option(child.slug, child.title, selected)).join('') : '';
    };
    renderSubcategories(listing?.subcategoryId);
    categorySelect.addEventListener('change', () => renderSubcategories());
    this.setupDescriptionEditor();
    this.$('[data-files]')?.addEventListener('change', (event) => this.addFiles(event.currentTarget as HTMLInputElement));
    this.$('[data-cancel]')?.addEventListener('click', () => go(listing ? listingUrl(listing) : PAGES.browse));
    this.$('[data-form]')?.addEventListener('submit', (event) => void this.submit(event));
    this.$('[data-use-location]')?.addEventListener('click', () => void this.useCurrentLocation());
    // Typing a different address discards a GPS fix that no longer matches it.
    ['location', 'city', 'country'].forEach((name) => this.querySelector(`[name="${name}"]`)?.addEventListener('input', () => { this.gpsPosition = null; }));
  }

  /** Toolbar formatting, toolbar state and clean pasting for the description editor. */
  private setupDescriptionEditor() {
    const editor = this.$('[data-description]');
    if (!editor) return;
    try { document.execCommand('defaultParagraphSeparator', false, 'p'); } catch { /* browser default */ }
    const buttons = [...this.querySelectorAll<HTMLButtonElement>('[data-format]')];
    const syncToolbar = () => buttons.forEach((button) => {
      let active = false;
      try { active = editor.contains(document.getSelection()?.anchorNode ?? null) && document.queryCommandState(button.dataset.format ?? ''); } catch { /* unsupported */ }
      button.setAttribute('aria-pressed', String(active));
    });
    buttons.forEach((button) => {
      // Keep the text selection in the editor while clicking the toolbar.
      button.addEventListener('mousedown', (event) => event.preventDefault());
      button.addEventListener('click', () => { editor.focus(); document.execCommand(button.dataset.format ?? '', false); syncToolbar(); });
    });
    editor.addEventListener('keyup', syncToolbar);
    editor.addEventListener('mouseup', syncToolbar);
    editor.addEventListener('focus', syncToolbar);
    // Pasted content keeps its basic formatting only (no fonts, colors, links or scripts).
    editor.addEventListener('paste', (event) => {
      const clipboard = event.clipboardData;
      if (!clipboard) return;
      event.preventDefault();
      const html = clipboard.getData('text/html');
      if (html) document.execCommand('insertHTML', false, sanitizeRichText(html));
      else document.execCommand('insertText', false, clipboard.getData('text/plain'));
    });
  }

  /** Seller application: the form (new or rejected applicants) or the under-review state. */
  private renderApplication(root: HTMLElement, access: SellerAccess) {
    if (access.status === 'PENDING') {
      root.innerHTML = `<div class="${ui.narrow} ${ui.card}">${emptyState('Your application is being reviewed',
        'Thanks for applying to sell. We’ll email you as soon as the marketplace team has reviewed it.', 'clock',
        `<button type="button" class="${ui.btn}" data-browse>Browse the marketplace</button>`)}</div>`;
      this.$('[data-browse]')?.addEventListener('click', () => go(PAGES.browse));
      return;
    }
    const rejected = access.status === 'REJECTED', saved = access.application;
    const value = (key: keyof VendorApplicationInput) => escapeHtml(saved?.[key] ?? '');
    root.innerHTML = `<div class="${ui.narrow}">
      <div class="${ui.pageHead}"><div class="${ui.stackSm}"><span class="${ui.eyebrow}">${icon('store')} Become a seller</span>
        <h1 class="${ui.title}">${rejected ? 'Update your seller application' : 'Apply to sell'}</h1>
        <p class="${ui.lead}">Tell us about what you sell. The marketplace team reviews every application before new sellers can post listings.</p></div></div>
      ${rejected ? `<div class="${ui.trust}" role="alert" style="margin-bottom:16px">${icon('flag')}<div><strong>Your last application was not approved.</strong>${access.feedback ? `<br>Feedback: ${escapeHtml(access.feedback)}` : ''}<br>Update the details below and submit again.</div></div>` : ''}
      <form class="${ui.card}" data-apply novalidate>
        <section class="${ui.formSection}">
          <div class="${ui.formGrid}">
            <label class="${ui.field}">Business or seller name<input class="${ui.input}" name="businessName" required maxlength="${VENDOR_LIMITS.businessName}" value="${value('businessName')}"/></label>
            <label class="${ui.field}">City<input class="${ui.input}" name="city" required maxlength="${VENDOR_LIMITS.city}" placeholder="e.g. Lagos" value="${value('city')}"/></label>
          </div>
          <div class="${ui.formGrid}">
            <label class="${ui.field}">Phone <span class="${ui.hint}">Optional</span><input class="${ui.input}" name="phone" type="tel" maxlength="${VENDOR_LIMITS.phone}" value="${value('phone')}"/></label>
            <label class="${ui.field}">Website or social link <span class="${ui.hint}">Optional</span><input class="${ui.input}" name="website" type="url" maxlength="${VENDOR_LIMITS.website}" placeholder="https://" value="${value('website')}"/></label>
          </div>
          <label class="${ui.field}">What do you plan to sell?<textarea class="${ui.textarea}" name="about" required maxlength="${VENDOR_LIMITS.about}" placeholder="The kinds of items, where they come from, and roughly how many you expect to list.">${value('about')}</textarea></label>
        </section>
        <div class="${ui.formFooter}">
          <p class="${ui.status}" data-status role="status" aria-live="polite"></p>
          <button type="submit" class="${ui.btn} ${ui.primary} ${ui.large}" style="margin-left:auto">${rejected ? 'Resubmit application' : 'Submit application'}</button>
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
      if (invalid) { this.setStatus(invalid, 'error'); return; }
      const button = form.querySelector<HTMLButtonElement>('[type="submit"]');
      if (button) button.disabled = true;
      this.setStatus('Submitting…');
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
    if (note) note.textContent = 'Finding your location…';
    try {
      this.gpsPosition = await currentPosition();
      if (note) note.textContent = '✓ Using your current location (shown as an approximate area).';
    } catch (error) { if (note) note.textContent = errorMessage(error); }
  }

  /**
   * Coordinates to save: the GPS fix if the seller used it; otherwise the typed address, located only when
   * it's new or changed. When a changed address can't be located, the old map position is cleared.
   */
  private async resolveCoordinates(details: { location: string; city: string; country: string }): Promise<{ latitude?: number | null; longitude?: number | null }> {
    if (this.gpsPosition) return { latitude: this.gpsPosition.latitude, longitude: this.gpsPosition.longitude };
    const previous = this.editing;
    const addressChanged = !previous || previous.location !== details.location || previous.city !== details.city || previous.country !== details.country;
    const hadCoordinates = isValidCoordinates({ latitude: previous?.latitude, longitude: previous?.longitude });
    if (!addressChanged && hadCoordinates) return {};
    this.setStatus('Locating your area…');
    try {
      const place = await geocode(`${details.location}, ${details.country}`) ?? await geocode(`${details.city}, ${details.country}`);
      if (place) return { latitude: place.latitude, longitude: place.longitude };
    } catch { /* location is optional; save the listing without it */ }
    return previous ? { latitude: null, longitude: null } : {};
  }

  private addFiles(input: HTMLInputElement) {
    const files = Array.from(input.files ?? []);
    input.value = '';
    const invalid = files.find((file) => !file.type.startsWith('image/') || file.size > maxListingImageSize);
    if (invalid) return this.setStatus(`${invalid.name} must be an image smaller than 100 MB.`, 'error');
    const room = maxListingImages - this.photos.length;
    if (files.length > room) this.setStatus(`Only ${maxListingImages} photos are allowed; extra photos were skipped.`, 'error');
    else this.setStatus('');
    this.photos.push(...files.slice(0, Math.max(room, 0)).map((file) => ({ url: URL.createObjectURL(file), file })));
    this.renderPreviews();
  }

  private renderPreviews() {
    const container = this.$('[data-previews]');
    if (!container) return;
    container.innerHTML = this.photos.map((photo, index) => `<div class="${ui.preview}"><img src="${escapeHtml(photo.url)}" alt="Photo ${index + 1}"/>${index === 0 ? `<span class="${ui.coverTag}">Cover</span>` : ''}<button type="button" data-remove="${index}" aria-label="Remove photo ${index + 1}">${icon('x')}</button></div>`).join('');
    container.querySelectorAll<HTMLButtonElement>('[data-remove]').forEach((button) => button.addEventListener('click', async () => {
      const index = Number(button.dataset.remove);
      const confirmed = await confirmDialog(this.querySelector('[data-widget-root]') ?? this, {
        title: 'Remove this photo?',
        message: index === 0 && this.photos.length > 1
          ? 'This is your cover photo. The next photo will become the cover.'
          : 'The photo will be removed from this listing.',
        confirmLabel: 'Remove photo',
      });
      if (!confirmed) return;
      const [removed] = this.photos.splice(index, 1);
      if (removed?.file) URL.revokeObjectURL(removed.url);
      this.renderPreviews();
    }));
  }

  private async submit(event: Event) {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement, data = new FormData(form), button = form.querySelector<HTMLButtonElement>('button[type="submit"]');
    if (!this.photos.length) return this.setStatus('Add at least one photo.', 'error');
    const city = String(data.get('city') ?? '').trim(), area = String(data.get('location') ?? '').trim();
    const details = listingDetailsSchema.safeParse({
      title: String(data.get('title') ?? ''), description: this.$('[data-description]')?.innerHTML ?? '', price: Number(data.get('price')),
      categoryId: String(data.get('categoryId') ?? ''), subcategoryId: String(data.get('subcategoryId') ?? ''), condition: String(data.get('condition') ?? 'GOOD'),
      deliveryMethod: String(data.get('deliveryMethod') ?? 'PICKUP'), location: area ? `${area}, ${city}` : city, city, country: String(data.get('country') ?? ''),
    });
    if (!details.success) {
      const issue = details.error.issues[0];
      const labels: Record<string, string> = { title: 'Item name', description: 'Description', price: 'Price', categoryId: 'Category', condition: 'Condition', location: 'Location', city: 'City', country: 'Country' };
      const field = String(issue?.path[0] ?? '');
      const message = field === 'price' ? 'Enter a price of 0 or more' : issue?.message;
      return this.setStatus(message ? `${labels[field] ?? 'Check this field'}: ${message}` : 'Check the listing details.', 'error');
    }
    if (button) button.disabled = true;
    try {
      const newFiles = this.photos.filter((photo) => photo.file).map((photo) => photo.file as File);
      const uploaded = newFiles.length ? await uploadListingImages(newFiles, (progress) => this.setStatus(`Uploading photos: ${progress}%`)) : [];
      let next = 0;
      const images = this.photos.map((photo) => (photo.file ? uploaded[next++] : photo.url));
      const payload = { ...listingInputSchema.parse({ ...details.data, images, coverImage: images[0] }), ...await this.resolveCoordinates(details.data) };
      this.setStatus(this.editing ? 'Saving…' : 'Publishing…');
      const result = this.editing
        ? await api<{ listing: { _id: string } }>(`/api/listings/${encodeURIComponent(this.editing._id)}`, { method: 'PATCH', body: payload })
        : await api<{ listing: { _id: string } }>('/api/listings', { method: 'POST', body: payload });
      this.setStatus(this.editing ? 'Changes saved.' : 'Listing published!', 'success');
      go(listingUrl(result.listing));
    } catch (error) {
      if (error instanceof ApiClientError && error.needsSignIn) await promptSignIn();
      this.setStatus(errorMessage(error, 'Unable to save the listing.'), 'error');
    } finally { if (button) button.disabled = false; }
  }
}

export default AddListingWidget;
