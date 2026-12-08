import ui from '../../../../lib/marketplace-ui.module.css';
import { applyWidgetEditorSettings, EDITOR_ATTRIBUTES, EDITOR_COPY_ATTRIBUTES } from '../../../../lib/widget-editor-settings';
import { listingDetailsSchema, listingInputSchema } from '../../../../lib/validation';
import { maxListingImageSize, maxListingImages, uploadListingImages } from '../../../../lib/upload-listing-images';
import { PAGES, type Place, api, currentPosition, errorMessage, escapeHtml, geocode, go, listingUrl, loadCategories, promptSignIn, queryParam, ApiClientError } from '../../../../lib/site-client';
import { isValidCoordinates } from '../../../../lib/geo';

type EditableListing = {
  _id: string; title?: string; description?: string; price?: number; currency?: string; categoryId?: string; condition?: string;
  deliveryMethod?: string; city?: string; country?: string; location?: string; images?: string[]; coverImage?: string;
  latitude?: number; longitude?: number;
};
type Photo = { url: string; file?: File };
type Me = { signedIn: boolean; marketplace?: { defaultCurrency: string; requireApproval: boolean } };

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
    this.innerHTML = `<section class="${ui.root}" data-widget-root><div class="${ui.state}">Loading…</div></section>`;
    applyWidgetEditorSettings(this);
    const root = this.firstElementChild as HTMLElement;
    const editId = await queryParam('edit');
    const [categories, me] = await Promise.all([loadCategories(), api<Me>('/api/me').catch((): Me => ({ signedIn: false }))]);

    if (!me.signedIn) {
      root.innerHTML = `<div class="${ui.card} ${ui.state}"><p>Sign in to sell on the marketplace.</p><p style="margin-top:12px"><button type="button" class="${ui.btn} ${ui.primary}" data-signin>Sign in</button></p></div>`;
      this.$('[data-signin]')?.addEventListener('click', async () => { if (await promptSignIn()) void this.render(); });
      return;
    }

    this.editing = null; this.photos = [];
    if (editId) {
      try {
        const data = await api<{ listing: EditableListing; isOwner: boolean }>(`/api/listings/${encodeURIComponent(editId)}`);
        if (!data.isOwner) throw new Error('You can only edit your own listings.');
        this.editing = data.listing;
        const images = [data.listing.coverImage, ...(data.listing.images ?? [])].filter((url, index, all): url is string => Boolean(url) && all.indexOf(url) === index);
        this.photos = images.map((url) => ({ url }));
      } catch (error) {
        root.innerHTML = `<div class="${ui.card} ${ui.state}" role="alert">${escapeHtml(errorMessage(error, 'Listing not found.'))}</div>`;
        return;
      }
    }

    const listing = this.editing, currency = listing?.currency ?? me.marketplace?.defaultCurrency ?? 'USD';
    const option = (value: string, label: string, selected?: string) => `<option value="${escapeHtml(value)}" ${value === selected ? 'selected' : ''}>${escapeHtml(label)}</option>`;
    root.innerHTML = `<div class="${ui.card} ${ui.pad}" style="max-width:720px;margin:0 auto">
      <form class="${ui.stack}" data-form novalidate>
        <div><h1 class="${ui.title}" data-editor-text="heading">${listing ? 'Edit listing' : 'Item for sale'}</h1>
          <p class="${ui.muted}">${listing ? 'Update your listing details.' : me.marketplace?.requireApproval ? 'New listings are reviewed before they appear in the marketplace.' : 'Your listing appears in the marketplace as soon as you publish it.'}</p></div>
        <div class="${ui.field}">Photos · ${maxListingImages} max
          <div class="${ui.previews}" data-previews></div>
          <input class="${ui.input}" type="file" accept="image/*" multiple data-files aria-label="Add photos"/>
          <span class="${ui.hint}">The first photo is the cover. Up to ${maxListingImages} photos, 100 MB each.</span>
        </div>
        <label class="${ui.field}">Title<input class="${ui.input}" name="title" required maxlength="120" placeholder="What are you selling?" value="${escapeHtml(listing?.title ?? '')}"/></label>
        <div class="${ui.formGrid}">
          <label class="${ui.field}">Price<input class="${ui.input}" name="price" required min="0" step="0.01" type="number" placeholder="0 for free" value="${listing?.price ?? ''}"/></label>
          <label class="${ui.field}">Currency<input class="${ui.input}" name="currency" required maxlength="3" value="${escapeHtml(currency)}"/></label>
        </div>
        <div class="${ui.formGrid}">
          <label class="${ui.field}">Category<select class="${ui.select}" name="categoryId" required>${option('', 'Choose a category')}${categories.map((category) => option(category.slug, `${category.icon} ${category.title}`.trim(), listing?.categoryId)).join('')}</select></label>
          <label class="${ui.field}">Condition<select class="${ui.select}" name="condition">${[['NEW', 'New'], ['LIKE_NEW', 'Used – like new'], ['GOOD', 'Used – good'], ['FAIR', 'Used – fair'], ['FOR_PARTS', 'For parts']].map(([value, label]) => option(value, label, listing?.condition ?? 'GOOD')).join('')}</select></label>
        </div>
        <label class="${ui.field}">Description<textarea class="${ui.textarea}" name="description" required maxlength="5000" placeholder="Describe the item: brand, size, age, any flaws.">${escapeHtml(listing?.description ?? '')}</textarea></label>
        <div class="${ui.formGrid}">
          <label class="${ui.field}">Neighborhood / area<input class="${ui.input}" name="location" maxlength="200" placeholder="e.g. Yaba" value="${escapeHtml(listing?.location && listing.location !== listing.city ? listing.location : '')}"/></label>
          <label class="${ui.field}">City<input class="${ui.input}" name="city" required maxlength="100" placeholder="e.g. Lagos" value="${escapeHtml(listing?.city ?? '')}"/></label>
          <label class="${ui.field}">Country<input class="${ui.input}" name="country" required maxlength="100" placeholder="e.g. Nigeria" value="${escapeHtml(listing?.country ?? '')}"/></label>
        </div>
        <div class="${ui.row}"><button type="button" class="${ui.btn} ${ui.small}" data-use-location>📍 Use my current location</button><span class="${ui.hint}" data-location-note>${listing && isValidCoordinates({ latitude: listing.latitude, longitude: listing.longitude }) ? 'Shown on the map as an approximate area.' : 'Buyers searching nearby will find your item. Only an approximate area is shown.'}</span></div>
        <label class="${ui.field}">Delivery<select class="${ui.select}" name="deliveryMethod">${[['PICKUP', 'Local pickup only'], ['SHIPPING', 'Shipping only'], ['BOTH', 'Pickup or shipping']].map(([value, label]) => option(value, label, listing?.deliveryMethod ?? 'PICKUP')).join('')}</select></label>
        <p class="${ui.status}" data-status role="status" aria-live="polite"></p>
        <div class="${ui.row}">
          <button type="submit" class="${ui.btn} ${ui.primary}" data-editor-text="submit">${listing ? 'Save changes' : 'Publish'}</button>
          <button type="button" class="${ui.btn}" data-cancel data-editor-text="cancel">Cancel</button>
        </div>
      </form>
    </div>`;

    applyWidgetEditorSettings(this);
    this.renderPreviews();
    this.$('[data-files]')?.addEventListener('change', (event) => this.addFiles(event.currentTarget as HTMLInputElement));
    this.$('[data-cancel]')?.addEventListener('click', () => go(listing ? listingUrl(listing._id) : PAGES.browse));
    this.$('[data-form]')?.addEventListener('submit', (event) => void this.submit(event));
    this.$('[data-use-location]')?.addEventListener('click', () => void this.useCurrentLocation());
    // Typing a different address discards a GPS fix that no longer matches it.
    ['location', 'city', 'country'].forEach((name) => this.querySelector(`[name="${name}"]`)?.addEventListener('input', () => { this.gpsPosition = null; }));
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
    container.innerHTML = this.photos.map((photo, index) => `<div class="${ui.preview}"><img src="${escapeHtml(photo.url)}" alt="Photo ${index + 1}"/>${index === 0 ? `<span class="${ui.coverTag}">Cover</span>` : ''}<button type="button" data-remove="${index}" aria-label="Remove photo ${index + 1}">✕</button></div>`).join('');
    container.querySelectorAll<HTMLButtonElement>('[data-remove]').forEach((button) => button.addEventListener('click', () => {
      const [removed] = this.photos.splice(Number(button.dataset.remove), 1);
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
      title: String(data.get('title') ?? ''), description: String(data.get('description') ?? ''), price: Number(data.get('price')),
      currency: String(data.get('currency') ?? ''), categoryId: String(data.get('categoryId') ?? ''), condition: String(data.get('condition') ?? 'GOOD'),
      deliveryMethod: String(data.get('deliveryMethod') ?? 'PICKUP'), location: area ? `${area}, ${city}` : city, city, country: String(data.get('country') ?? ''),
    });
    if (!details.success) {
      const issue = details.error.issues[0];
      return this.setStatus(issue ? `${String(issue.path[0] ?? 'Field')}: ${issue.message}` : 'Check the listing details.', 'error');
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
      go(listingUrl(result.listing._id));
    } catch (error) {
      if (error instanceof ApiClientError && error.needsSignIn) await promptSignIn();
      this.setStatus(errorMessage(error, 'Unable to save the listing.'), 'error');
    } finally { if (button) button.disabled = false; }
  }
}

export default AddListingWidget;
