import ui from '../../../../lib/marketplace-ui.module.css';
import { applyWidgetEditorSettings, customCopy, EDITOR_ATTRIBUTES, EDITOR_COPY_ATTRIBUTES } from '../../../../lib/widget-editor-settings';
import {
  CONDITIONS, PAGES, type Category, type ListingSummary, type SearchArea, accountUrl, api, conditionLabel, currentPosition, errorMessage, escapeHtml, geocode, go, loadCategories, loadSearchArea, queryParam, saveSearchArea, watchUnread, withSignIn,
} from '../../../../lib/site-client';
import { cleanSearchParams, hasCriteria, type SavedSearchParams } from '../../../../lib/saved-searches';
import { formatNumber, t, th } from '../../../../lib/i18n';
import { loadSiteLanguage } from '../../../../lib/i18n/site';
import { RADIUS_OPTIONS_KM } from '../../../../lib/geo';
import { bindTiles, emptyState, listingTile, loadSavedIds, skeletonTiles } from '../../../../lib/listing-tile';
import { icon } from '../../../../lib/icons';
import { subcategoriesOf, topLevelCategories } from '../../../../lib/categories';
import { InfiniteLoader, supportsInfiniteScroll } from '../../../../lib/infinite-scroll';

type Filters = { search: string; categoryId: string; subcategoryId: string; city: string; minPrice: string; maxPrice: string; condition: string; sort: string };
type ListingsResponse = { listings: ListingSummary[]; promoted?: ListingSummary[]; hasMore: boolean; nextOffset: number };

const PAGE_SIZE = 24;
const SORTS = ['relevance', 'newest', 'priceAsc', 'priceDesc', 'popular', 'nearest'] as const;

/** Browse feed: search, category chips, filters, sorting, infinite scrolling, save hearts. */
class MarketplaceWidget extends HTMLElement {
  static get observedAttributes() { return [...EDITOR_ATTRIBUTES, ...EDITOR_COPY_ATTRIBUTES]; }
  attributeChangedCallback() { applyWidgetEditorSettings(this); }

  private filters: Filters = { search: '', categoryId: '', subcategoryId: '', city: '', minPrice: '', maxPrice: '', condition: '', sort: 'newest' };
  private saved = new Set<string>();
  private categories: Category[] = [];
  /** Promoted listings shown above the results; the regular results skip them. */
  private promotedIds = new Set<string>();
  private offset = 0;
  private requestId = 0;
  /** Set when searching within a radius; null means plain text matching on city. */
  private area: SearchArea | null = loadSearchArea();

  private stopWatching: (() => void) | null = null;
  /** Loads the next page as the visitor nears the end of the grid. */
  private loader: InfiniteLoader | null = null;

  connectedCallback() { void this.init(); }

  disconnectedCallback() { this.stopWatching?.(); this.loader?.stop(); }

  private $(selector: string) { return this.querySelector<HTMLElement>(selector); }

  async init() {
    await loadSiteLanguage();
    this.innerHTML = `<section class="${ui.mpRoot}" data-widget-root><div class="${ui.inner}">
      <header class="${ui.hero}">
        <div class="${ui.heroTop}">
          <div class="${ui.stackSm}">
            <span class="${ui.eyebrow}" style="color:rgb(255 255 255 / 85%)">${icon('store')} ${th('common.marketplace')}</span>
            <h1 class="${ui.heroTitle}">${th('browse.title')}</h1>
          </div>
          <div class="${ui.heroActions}" data-editor-section="actions">
            <button type="button" class="${ui.btn} ${ui.iconBtn}" data-inbox>${icon('message')}<span data-editor-text="inbox">${th('common.inbox')}</span><span data-unread hidden class="${ui.badgeCount}"></span></button>
            <button type="button" class="${ui.btn}" data-account>${icon('tag')}<span data-editor-text="account">${th('browse.account')}</span></button>
            <button type="button" class="${ui.btn} ${ui.primary}" data-sell>${icon('plus')}<span data-editor-text="create-listing">${th('common.createListing')}</span></button>
          </div>
        </div>
        <form class="${ui.heroSearch}" data-editor-section="search" data-search role="search">
          <label class="${ui.withIcon}">${icon('search')}<input class="${ui.input}" name="search" type="search" placeholder="${th('browse.searchPlaceholder')}" aria-label="${th('browse.searchLabel')}" data-editor-placeholder="search"/></label>
          <button type="submit" class="${ui.btn} ${ui.primary}">${th('common.search')}</button>
        </form>
      </header>
      <div class="${ui.chips}" data-categories role="toolbar" aria-label="${th('browse.categories')}"></div>
      <div class="${ui.chips}" data-subcategories role="toolbar" aria-label="${th('browse.subcategories')}" hidden></div>
      <div class="${ui.card} ${ui.filterBar}" data-editor-section="filters">
        <form data-area>
          <label class="${ui.withIcon}">${icon('pin')}<input class="${ui.input}" name="place" placeholder="${th('browse.placePlaceholder')}" aria-label="${th('browse.location')}" value="${escapeHtml(this.area?.label ?? '')}"/></label>
          <select class="${ui.select}" name="radius" aria-label="${th('browse.distance')}">
            <option value="">${th('browse.anyDistance')}</option>${RADIUS_OPTIONS_KM.map((km) => `<option value="${km}" ${this.area?.radiusKm === km ? 'selected' : ''}>${th('browse.withinKm', { distance: km })}</option>`).join('')}
          </select>
          <button type="button" class="${ui.btn} ${ui.ghost}" data-near-me>${icon('locate')}${th('browse.nearMe')}</button>
        </form>
        <span class="${ui.filterSep}" aria-hidden="true"></span>
        <form data-filters>
          <input class="${ui.input}" name="minPrice" type="number" min="0" placeholder="${th('browse.minPrice')}" aria-label="${th('browse.minPriceLabel')}"/>
          <input class="${ui.input}" name="maxPrice" type="number" min="0" placeholder="${th('browse.maxPrice')}" aria-label="${th('browse.maxPriceLabel')}"/>
          <select class="${ui.select}" name="condition" aria-label="${th('browse.condition')}">
            <option value="">${th('browse.anyCondition')}</option>${CONDITIONS.map((condition) => `<option value="${condition}">${escapeHtml(conditionLabel(condition))}</option>`).join('')}
          </select>
          <select class="${ui.select}" name="sort" aria-label="${th('browse.sortBy')}">
            ${SORTS.map((sort) => `<option value="${sort}">${th(`sort.${sort}`)}</option>`).join('')}
          </select>
        </form>
      </div>
      <div class="${ui.sectionHead}"><h2 class="${ui.sectionTitle}" data-heading data-editor-text="heading">${th('browse.heading')}</h2><span class="${ui.row}"><span class="${ui.status}" data-status role="status"></span><button type="button" class="${ui.btn} ${ui.small}" data-save-search hidden>${icon('bookmark')}${th('saved.saveSearch')}</button></span></div>
      <div class="${ui.grid}" data-grid></div>
      <div data-empty hidden>${emptyState(t('browse.emptyTitle'), th('browse.emptyMessage'))}</div>
      <div data-sentinel aria-hidden="true"></div>
      <div class="${ui.state}" data-more-wrap hidden><button type="button" class="${ui.btn}" data-more>${th('common.loadMore')}</button></div>
    </div></section>`;

    applyWidgetEditorSettings(this);
    await this.readUrl();

    this.$('[data-search]')?.addEventListener('submit', (event) => {
      event.preventDefault();
      this.filters.search = ((event.currentTarget as HTMLFormElement).elements.namedItem('search') as HTMLInputElement).value.trim();
      // A new search shows the best matches first unless the visitor chose another order.
      if (this.filters.search && this.filters.sort === 'newest') this.setSort('relevance');
      void this.reload();
    });
    this.$('[data-save-search]')?.addEventListener('click', (event) => void this.saveSearch(event.currentTarget as HTMLButtonElement));
    this.$('[data-filters]')?.addEventListener('change', () => this.readFilters());
    this.$('[data-filters]')?.addEventListener('submit', (event) => { event.preventDefault(); this.readFilters(); });
    this.$('[data-area]')?.addEventListener('change', () => void this.applyArea());
    this.$('[data-area]')?.addEventListener('submit', (event) => { event.preventDefault(); void this.applyArea(); });
    this.$('[data-near-me]')?.addEventListener('click', () => void this.useMyLocation());
    this.$('[data-more]')?.addEventListener('click', () => void this.loader?.next());
    this.$('[data-sell]')?.addEventListener('click', () => go(PAGES.sell));
    this.$('[data-inbox]')?.addEventListener('click', () => go(accountUrl('inbox')));
    this.$('[data-account]')?.addEventListener('click', () => go(accountUrl('selling')));

    const sentinel = this.$('[data-sentinel]') as HTMLElement;
    this.loader = new InfiniteLoader(sentinel, () => this.load(false));
    const [categories, saved, hasMore] = await Promise.all([loadCategories(), loadSavedIds(), this.load(true)]);
    this.loader.start(hasMore === true);
    this.saved = saved;
    this.categories = categories;
    this.syncHearts();
    this.renderCategories(categories);
    this.stopWatching = watchUnread((unread) => this.showUnread(unread));
  }

  /**
   * Filters from the page address, so links (and saved searches) open the same results:
   * q, category, subcategory, city, condition, min, max, and area=lat,lng,km with place.
   */
  private async readUrl() {
    const [search, category, subcategory, city, condition, min, max, area, place] = await Promise.all(
      ['q', 'category', 'subcategory', 'city', 'condition', 'min', 'max', 'area', 'place'].map((name) => queryParam(name)),
    );
    const number = (value: string) => (value && Number.isFinite(Number(value)) && Number(value) >= 0 ? value : '');
    Object.assign(this.filters, {
      search, categoryId: category, subcategoryId: category ? subcategory : '', condition: CONDITIONS.includes(condition as never) ? condition : '',
      minPrice: number(min), maxPrice: number(max),
    });
    const [lat, lng, radiusKm] = area.split(',').map(Number);
    if (area && Number.isFinite(lat) && Number.isFinite(lng) && radiusKm > 0) {
      this.area = { latitude: lat, longitude: lng, radiusKm, label: place };
      this.filters.city = '';
    } else if (city) { this.area = null; this.filters.city = city; }
    if (this.filters.search && this.filters.sort === 'newest') this.filters.sort = 'relevance';
    (this.$('[data-search] input') as HTMLInputElement).value = this.filters.search;
    const filters = this.$('[data-filters]') as HTMLFormElement, areaForm = this.$('[data-area]') as HTMLFormElement;
    (filters.elements.namedItem('minPrice') as HTMLInputElement).value = this.filters.minPrice;
    (filters.elements.namedItem('maxPrice') as HTMLInputElement).value = this.filters.maxPrice;
    (filters.elements.namedItem('condition') as HTMLSelectElement).value = this.filters.condition;
    (filters.elements.namedItem('sort') as HTMLSelectElement).value = this.filters.sort;
    (areaForm.elements.namedItem('place') as HTMLInputElement).value = this.area?.label ?? this.filters.city;
    const radius = areaForm.elements.namedItem('radius') as HTMLSelectElement;
    if (this.area && ![...radius.options].some((option) => option.value === String(this.area?.radiusKm))) radius.add(new Option(t('browse.withinKm', { distance: this.area.radiusKm }), String(this.area.radiusKm)));
    radius.value = this.area ? String(this.area.radiusKm) : '';
  }

  private setSort(sort: string) {
    this.filters.sort = sort;
    const select = (this.$('[data-filters]') as HTMLFormElement | null)?.elements.namedItem('sort') as HTMLSelectElement | null;
    if (select) select.value = sort;
  }

  /** The current filters as a saved search. */
  private searchParams(): SavedSearchParams {
    const free = this.filters.categoryId === '__free';
    return cleanSearchParams({
      search: this.filters.search, categoryId: free ? '' : this.filters.categoryId, subcategoryId: free ? '' : this.filters.subcategoryId,
      city: this.area ? '' : this.filters.city, condition: this.filters.condition,
      minPrice: this.filters.minPrice, maxPrice: free ? 0 : this.filters.maxPrice,
      lat: this.area?.latitude, lng: this.area?.longitude, radiusKm: this.area?.radiusKm ?? 0, place: this.area?.label ?? '',
    });
  }

  private async saveSearch(button: HTMLButtonElement) {
    const params = this.searchParams();
    const category = this.categories.find((entry) => entry.slug === (params.subcategoryId || params.categoryId))?.title ?? '';
    const name = [params.search, category, params.place || params.city].filter(Boolean).join(' · ') || t(this.filters.categoryId === '__free' ? 'browse.free' : 'saved.untitledSearch');
    button.disabled = true;
    try {
      await withSignIn(() => api('/api/saved-searches', { method: 'POST', body: { name, params, alerts: true } }));
      const status = this.$('[data-status]');
      if (status) { status.textContent = t('saved.searchSaved'); status.dataset.tone = 'success'; }
    } catch (error) { this.showError(errorMessage(error)); }
    finally { button.disabled = false; }
  }

  private readFilters() {
    const form = this.$('[data-filters]') as HTMLFormElement, data = new FormData(form);
    Object.assign(this.filters, { minPrice: String(data.get('minPrice') ?? ''), maxPrice: String(data.get('maxPrice') ?? ''), condition: String(data.get('condition') ?? ''), sort: String(data.get('sort') ?? 'newest') });
    if (this.filters.sort === 'nearest' && !this.area) { void this.useMyLocation(); return; }
    void this.reload();
  }

  /** Reads the location bar: a radius means a geo search around the typed place; no radius means a text match. */
  private async applyArea() {
    const form = this.$('[data-area]') as HTMLFormElement, data = new FormData(form);
    const place = String(data.get('place') ?? '').trim(), radiusKm = Number(data.get('radius')) || 0;
    if (!place || !radiusKm) {
      this.area = null; saveSearchArea(null);
      this.filters.city = radiusKm ? '' : place;
      if (radiusKm && !place) return this.showError(t('browse.typeCity'));
      return void this.reload();
    }
    if (this.area && place === this.area.label) this.area = { ...this.area, radiusKm };
    else {
      this.setStatus(t('browse.findingPlace'));
      try {
        const found = await geocode(place);
        if (!found) return this.showError(t('browse.placeNotFound', { place }));
        this.area = { ...found, label: place, radiusKm };
      } catch (error) { return this.showError(errorMessage(error)); }
    }
    this.filters.city = ''; saveSearchArea(this.area);
    void this.reload();
  }

  private async useMyLocation() {
    const form = this.$('[data-area]') as HTMLFormElement;
    const radiusSelect = form.elements.namedItem('radius') as HTMLSelectElement, placeInput = form.elements.namedItem('place') as HTMLInputElement;
    this.setStatus(t('browse.findingYou'));
    try {
      const position = await currentPosition();
      const radiusKm = Number(radiusSelect.value) || 40;
      radiusSelect.value = String(radiusKm); placeInput.value = position.label;
      this.area = { ...position, radiusKm }; this.filters.city = '';
      saveSearchArea(this.area);
      void this.reload();
    } catch (error) { this.showError(errorMessage(error)); }
  }

  private setStatus(message: string) {
    const status = this.$('[data-status]');
    if (status) { status.textContent = message; status.dataset.tone = ''; }
  }

  private renderCategories(categories: Category[]) {
    const container = this.$('[data-categories]');
    if (!container) return;
    const chip = (slug: string, label: string) => `<button type="button" class="${ui.chip}" data-category="${escapeHtml(slug)}" aria-pressed="${this.filters.categoryId === slug}">${escapeHtml(label)}</button>`;
    container.innerHTML = chip('', t('browse.all')) + chip('__free', t('browse.free')) + topLevelCategories(categories).map((category) => chip(category.slug, `${category.icon} ${category.title}`.trim())).join('');
    this.renderSubcategories(categories);
    container.querySelectorAll<HTMLButtonElement>('[data-category]').forEach((button) => button.addEventListener('click', () => {
      const slug = button.dataset.category ?? '';
      container.querySelectorAll('[data-category]').forEach((other) => other.setAttribute('aria-pressed', String(other === button)));
      this.filters.categoryId = slug;
      this.filters.subcategoryId = '';
      this.setHeading(slug ? button.textContent ?? '' : '');
      this.renderSubcategories(categories);
      void this.reload();
    }));
  }

  /** Second row of chips with the selected category's subcategories; hidden when it has none. */
  private renderSubcategories(categories: Category[]) {
    const container = this.$('[data-subcategories]');
    if (!container) return;
    const parent = categories.find((category) => category.slug === this.filters.categoryId && !category.parentSlug);
    const children = subcategoriesOf(categories, parent?.slug);
    container.hidden = children.length === 0;
    if (!parent || !children.length) { container.innerHTML = ''; return; }
    const parentLabel = `${parent.icon} ${parent.title}`.trim();
    const chip = (slug: string, label: string) => `<button type="button" class="${ui.chip}" data-subcategory="${escapeHtml(slug)}" aria-pressed="${this.filters.subcategoryId === slug}">${escapeHtml(label)}</button>`;
    container.innerHTML = chip('', t('browse.allIn', { category: parent.title })) + children.map((child) => chip(child.slug, child.title)).join('');
    const selected = children.find((child) => child.slug === this.filters.subcategoryId);
    this.setHeading(selected ? selected.title : parentLabel);
    container.querySelectorAll<HTMLButtonElement>('[data-subcategory]').forEach((button) => button.addEventListener('click', () => {
      const slug = button.dataset.subcategory ?? '';
      container.querySelectorAll('[data-subcategory]').forEach((other) => other.setAttribute('aria-pressed', String(other === button)));
      this.filters.subcategoryId = slug;
      this.setHeading(slug ? button.textContent ?? '' : parentLabel);
      void this.reload();
    }));
  }

  private setHeading(text: string) {
    const heading = this.$('[data-heading]');
    if (heading) heading.textContent = text || customCopy(this, 'editor-copy-heading') || t('browse.heading');
  }

  /** New search or filters: replace the grid with the first page and re-arm infinite scrolling. */
  private async reload() {
    const hasMore = await this.load(true);
    if (hasMore !== null) this.loader?.reset(hasMore);
  }

  /**
   * Loads the first page (`reset`) or the next one. Resolves to whether more pages remain, or
   * null when a newer request superseded this one. A failed next page rejects, which pauses
   * infinite scrolling until the visitor presses "Load more".
   */
  async load(reset: boolean): Promise<boolean | null> {
    const requestId = ++this.requestId, grid = this.$('[data-grid]'), status = this.$('[data-status]');
    if (!grid || !status) return null;
    if (reset) this.offset = 0;
    status.textContent = reset ? '' : t('common.loadingMore'); status.dataset.tone = '';
    if (reset) { grid.innerHTML = skeletonTiles(8); (this.$('[data-empty]') as HTMLElement).hidden = true; }
    const saveSearch = this.$('[data-save-search]');
    if (saveSearch) saveSearch.hidden = !hasCriteria(this.searchParams());
    const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(this.offset), sort: this.filters.sort });
    if (reset) params.set('promoted', '1');
    const free = this.filters.categoryId === '__free';
    if (this.filters.search) params.set('search', this.filters.search);
    if (this.filters.categoryId && !free) params.set('categoryId', this.filters.categoryId);
    if (this.filters.subcategoryId && !free) params.set('subcategoryId', this.filters.subcategoryId);
    if (this.area) { params.set('lat', String(this.area.latitude)); params.set('lng', String(this.area.longitude)); params.set('radiusKm', String(this.area.radiusKm)); }
    else if (this.filters.city) params.set('city', this.filters.city);
    if (this.filters.condition) params.set('condition', this.filters.condition);
    if (this.filters.minPrice) params.set('minPrice', this.filters.minPrice);
    params.set('maxPrice', free ? '0' : this.filters.maxPrice);
    if (!params.get('maxPrice')) params.delete('maxPrice');
    try {
      const data = await api<ListingsResponse>(`/api/listings?${params}`);
      if (requestId !== this.requestId) return null;
      if (reset) this.promotedIds = new Set((data.promoted ?? []).map((listing) => listing._id));
      const promoted = reset ? (data.promoted ?? []).map((listing) => listingTile(listing, { saved: this.saved.has(listing._id), promoted: true })).join('') : '';
      const html = promoted + data.listings.filter((listing) => !this.promotedIds.has(listing._id)).map((listing) => listingTile(listing, { saved: this.saved.has(listing._id) })).join('');
      if (reset) grid.innerHTML = html; else grid.insertAdjacentHTML('beforeend', html);
      bindTiles(grid, this.saved, (message) => this.showError(message));
      this.offset = data.nextOffset;
      // The button is only a fallback: hidden while pages load automatically as the visitor scrolls.
      (this.$('[data-more-wrap]') as HTMLElement).hidden = !data.hasMore || supportsInfiniteScroll();
      (this.$('[data-empty]') as HTMLElement).hidden = grid.children.length > 0;
      status.textContent = '';
      return data.hasMore;
    } catch (error) {
      if (requestId !== this.requestId) return null;
      this.showError(errorMessage(error, t('browse.unavailable')));
      if (reset) { grid.innerHTML = ''; return null; }
      (this.$('[data-more-wrap]') as HTMLElement).hidden = false; // Let the visitor retry.
      throw error;
    }
  }

  private syncHearts() {
    this.querySelectorAll<HTMLButtonElement>('[data-heart]').forEach((button) => {
      const saved = this.saved.has(button.dataset.heart ?? '');
      button.setAttribute('aria-pressed', String(saved)); button.setAttribute('aria-label', t(saved ? 'listing.removeFromSaved' : 'listing.save'));
    });
  }

  private showUnread(unread: number) {
    const badge = this.$('[data-unread]');
    if (!badge) return;
    badge.textContent = unread > 99 ? t('common.countOverflow', { count: 99 }) : formatNumber(unread);
    badge.hidden = unread <= 0;
  }

  private showError(message: string) {
    const status = this.$('[data-status]');
    if (status) { status.textContent = message; status.dataset.tone = 'error'; }
  }
}

export default MarketplaceWidget;
