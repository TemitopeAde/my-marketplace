import ui from '../../../../lib/marketplace-ui.module.css';
import { applyWidgetEditorSettings, customCopy, EDITOR_ATTRIBUTES, EDITOR_COPY_ATTRIBUTES } from '../../../../lib/widget-editor-settings';
import {
  CONDITIONS, type Category, type ListingSummary, api, conditionLabel, errorMessage, escapeHtml, loadCategories, queryParam, withSignIn,
} from '../../../../lib/site-client';
import { cleanSearchParams, hasCriteria, type SavedSearchParams } from '../../../../lib/saved-searches';
import { t, th } from '../../../../lib/i18n';
import { loadSiteLanguage } from '../../../../lib/i18n/site';
import { bindTiles, onSidebarRemoval, emptyState, listingTile, loadSavedIds, skeletonTiles } from '../../../../lib/listing-tile';
import { icon } from '../../../../lib/icons';
import { subcategoriesOf, topLevelCategories } from '../../../../lib/categories';
import { InfiniteLoader, supportsInfiniteScroll } from '../../../../lib/infinite-scroll';
import { ChevronDown } from 'lucide-react';
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';

type Filters = { search: string; categoryId: string; subcategoryId: string; city: string; minPrice: string; maxPrice: string; condition: string; sort: string };
type ListingsResponse = { listings: ListingSummary[]; promoted?: ListingSummary[]; hasMore: boolean; nextOffset: number };

const PAGE_SIZE = 24;
const SORTS = ['relevance', 'newest', 'priceAsc', 'priceDesc', 'popular'] as const;

/** Browse feed: search, category chips, filters, sorting, infinite scrolling, save hearts. */
class MarketplaceWidget extends HTMLElement {
  static get observedAttributes() { return [...EDITOR_ATTRIBUTES, ...EDITOR_COPY_ATTRIBUTES]; }
  attributeChangedCallback() { applyWidgetEditorSettings(this); }

  private filters: Filters = { search: '', categoryId: '', subcategoryId: '', city: '', minPrice: '', maxPrice: '', condition: '', sort: 'newest' };
  private saved = new Set<string>();
  /** Category titles, for naming a saved search. */
  private categories: Category[] = [];
  /** Promoted listings shown above the results; the regular results skip them. */
  private promotedIds = new Set<string>();
  private offset = 0;
  private requestId = 0;

  /** Loads the next page as the visitor nears the end of the grid. */
  private loader: InfiniteLoader | null = null;

  private readonly sidebarRemoval = onSidebarRemoval(this, () => this.saved);

  connectedCallback() {
    window.addEventListener('marketplace:sidebar-removed', this.sidebarRemoval);
    void this.init();
  }

  disconnectedCallback() { window.removeEventListener('marketplace:sidebar-removed', this.sidebarRemoval); this.loader?.stop(); }

  private $(selector: string) { return this.querySelector<HTMLElement>(selector); }

  async init() {
    await loadSiteLanguage();
    this.innerHTML = `<section class="${ui.mpRoot}" data-widget-root><div class="${ui.inner}">
      <header class="${ui.hero}">
        <div class="${ui.heroTop}">
          <div class="${ui.stackSm}">
            <span class="${ui.eyebrow}" style="color:rgb(255 255 255 / 85%)">${icon('store')} <span data-editor-text="eyebrow">${th('common.marketplace')}</span></span>
            <h1 class="${ui.heroTitle}"><span data-editor-text="banner-title">${th('browse.title')}</span></h1>
          </div>
        </div>
        <form class="${ui.heroSearch}" data-editor-section="search" data-search role="search">
          <label class="${ui.withIcon}">${icon('search')}<input class="${ui.input}" name="search" type="search" placeholder="${th('browse.searchPlaceholder')}" aria-label="${th('browse.searchLabel')}" data-editor-placeholder="search"/></label>
          <button type="submit" class="${ui.btn} ${ui.primary}"><span data-editor-text="search-button">${th('common.search')}</span></button>
        </form>
      </header>
      <div class="${ui.browseLayout}">
        <aside class="${ui.browseSidebar}" data-editor-section="filters" aria-label="${th('browse.categories')}">
          <section class="${ui.sidebarSection}"><h2 class="${ui.sidebarTitle}">${th('browse.categories')}</h2>
            <div class="${ui.sidebarCategories}" data-categories aria-label="${th('browse.categories')}"></div>
          </section>
          <section class="${ui.sidebarSection}"><h2 class="${ui.sidebarTitle}">${th('panel.element.filters')}</h2>
            <form class="${ui.sidebarFilters}" data-city>
              <label class="${ui.withIcon}">${icon('pin')}<input class="${ui.input}" name="city" data-editor-placeholder="city" placeholder="${th('browse.placePlaceholder')}" aria-label="${th('browse.location')}"/></label>
            </form>
            <form class="${ui.sidebarFilters}" data-filters>
              <input class="${ui.input}" name="minPrice" type="number" min="0" placeholder="${th('browse.minPrice')}" aria-label="${th('browse.minPriceLabel')}"/>
              <input class="${ui.input}" name="maxPrice" type="number" min="0" placeholder="${th('browse.maxPrice')}" aria-label="${th('browse.maxPriceLabel')}"/>
              <select class="${ui.select}" name="condition" aria-label="${th('browse.condition')}">
                <option value="">${th('browse.anyCondition')}</option>${CONDITIONS.map((condition) => `<option value="${condition}">${escapeHtml(conditionLabel(condition))}</option>`).join('')}
              </select>
              <select class="${ui.select}" name="sort" aria-label="${th('browse.sortBy')}">
                ${SORTS.map((sort) => `<option value="${sort}">${th(`sort.${sort}`)}</option>`).join('')}
              </select>
            </form>
          </section>
        </aside>
        <main class="${ui.browseResults}">
          <div class="${ui.sectionHead}"><h2 class="${ui.sectionTitle}" data-heading data-editor-text="heading">${th('browse.heading')}</h2><span class="${ui.row}"><span class="${ui.status}" data-status role="status"></span><button type="button" class="${ui.btn} ${ui.small}" data-save-search hidden>${icon('bookmark')}<span data-editor-text="save-search">${th('saved.saveSearch')}</span></button></span></div>
          <div class="${ui.grid}" data-grid></div>
          <div data-empty hidden>${emptyState(t('browse.emptyTitle'), th('browse.emptyMessage'))}</div>
          <div data-sentinel aria-hidden="true"></div>
          <div class="${ui.state}" data-more-wrap hidden><button type="button" class="${ui.btn}" data-more>${th('common.loadMore')}</button></div>
        </main>
      </div>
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
    // The native search field's clear button emits `input`. Drop the active term and
    // refresh immediately when a visitor clears it, without requiring another submit.
    this.$('[data-search] input')?.addEventListener('input', (event) => {
      const input = event.currentTarget as HTMLInputElement;
      if (input.value === '' && this.filters.search) {
        this.filters.search = '';
        void this.reload();
      }
    });
    this.$('[data-save-search]')?.addEventListener('click', (event) => void this.saveSearch(event.currentTarget as HTMLButtonElement));
    this.$('[data-filters]')?.addEventListener('change', () => this.readFilters());
    this.$('[data-filters]')?.addEventListener('submit', (event) => { event.preventDefault(); this.readFilters(); });
    this.$('[data-city]')?.addEventListener('change', () => this.applyCity());
    this.$('[data-city]')?.addEventListener('submit', (event) => { event.preventDefault(); this.applyCity(); });
    this.$('[data-more]')?.addEventListener('click', () => void this.loader?.next());
    const sentinel = this.$('[data-sentinel]') as HTMLElement;
    this.loader = new InfiniteLoader(sentinel, () => this.load(false));
    const [categories, saved, hasMore] = await Promise.all([loadCategories(), loadSavedIds(), this.load(true)]);
    this.loader.start(hasMore === true);
    // The first page's click handlers already hold this set.
    this.saved.clear();
    saved.forEach((id) => this.saved.add(id));
    this.categories = categories;
    this.syncHearts();
    this.renderCategories(categories);
  }

  /**
   * Filters from the page address, so links (and saved searches) open the same results:
   * q, category, subcategory, city, condition, min and max.
   */
  private async readUrl() {
    const [search, category, subcategory, city, condition, min, max] = await Promise.all(
      ['q', 'category', 'subcategory', 'city', 'condition', 'min', 'max'].map((name) => queryParam(name)),
    );
    const number = (value: string) => (value && Number.isFinite(Number(value)) && Number(value) >= 0 ? value : '');
    Object.assign(this.filters, {
      search, categoryId: category, subcategoryId: category ? subcategory : '', condition: CONDITIONS.includes(condition as never) ? condition : '',
      city, minPrice: number(min), maxPrice: number(max),
    });
    if (this.filters.search && this.filters.sort === 'newest') this.filters.sort = 'relevance';
    (this.$('[data-search] input') as HTMLInputElement).value = this.filters.search;
    const filters = this.$('[data-filters]') as HTMLFormElement, cityForm = this.$('[data-city]') as HTMLFormElement;
    (filters.elements.namedItem('minPrice') as HTMLInputElement).value = this.filters.minPrice;
    (filters.elements.namedItem('maxPrice') as HTMLInputElement).value = this.filters.maxPrice;
    (filters.elements.namedItem('condition') as HTMLSelectElement).value = this.filters.condition;
    (filters.elements.namedItem('sort') as HTMLSelectElement).value = this.filters.sort;
    (cityForm.elements.namedItem('city') as HTMLInputElement).value = this.filters.city;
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
      city: this.filters.city, condition: this.filters.condition,
      minPrice: this.filters.minPrice, maxPrice: free ? 0 : this.filters.maxPrice,
    });
  }

  /** Saves the current filters with alerts on; signed-out visitors are asked to sign in first. */
  private async saveSearch(button: HTMLButtonElement) {
    if (button.disabled) return;
    const params = this.searchParams();
    const category = this.categories.find((entry) => entry.slug === (params.subcategoryId || params.categoryId))?.title ?? '';
    const name = [params.search, category, params.city].filter(Boolean).join(' · ') || t(this.filters.categoryId === '__free' ? 'browse.free' : 'saved.untitledSearch');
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
    void this.reload();
  }

  private applyCity() {
    const form = this.$('[data-city]') as HTMLFormElement;
    const city = String(new FormData(form).get('city') ?? '').trim();
    if (city === this.filters.city) return;
    this.filters.city = city;
    void this.reload();
  }

  private renderCategories(categories: Category[]) {
    const container = this.$('[data-categories]');
    if (!container) return;
    const chip = (slug: string, label: string) => `<button type="button" class="${ui.chip}" data-category="${escapeHtml(slug)}" aria-pressed="${this.filters.categoryId === slug}">${escapeHtml(label)}</button>`;
    container.innerHTML = chip('', t('browse.all')) + chip('__free', t('browse.free')) + topLevelCategories(categories).map((category) => {
      const children = subcategoriesOf(categories, category.slug);
      const subcategoryChips = children.map((child) => `<button type="button" class="${ui.chip}" data-subcategory="${escapeHtml(child.slug)}" aria-pressed="${this.filters.subcategoryId === child.slug}">${escapeHtml(child.title)}</button>`).join('');
      if (!children.length) return `<div class="${ui.categoryGroup}">${chip(category.slug, category.title)}</div>`;
      return `<details class="${ui.categoryAccordion}" data-subcategory-accordion="${escapeHtml(category.slug)}"><summary class="${ui.chip}" data-category="${escapeHtml(category.slug)}" aria-pressed="${this.filters.categoryId === category.slug}"><span>${escapeHtml(category.title)}</span><span data-chevron></span></summary><div class="${ui.sidebarSubcategories}" data-subcategories role="toolbar" aria-label="${th('sell.subcategory')}">${subcategoryChips}</div></details>`;
    }).join('');
    container.querySelectorAll<HTMLElement>('[data-chevron]').forEach((target) => {
      createRoot(target).render(createElement(ChevronDown, { size: 16, 'aria-hidden': true }));
    });
    const selectedCategory = categories.find((category) => category.slug === this.filters.categoryId);
    const selectedSubcategory = categories.find((category) => category.slug === this.filters.subcategoryId && category.parentSlug === this.filters.categoryId);
    if (selectedCategory) this.setHeading(selectedSubcategory?.title ?? selectedCategory.title);
    container.querySelectorAll<HTMLButtonElement>('[data-category]').forEach((button) => button.addEventListener('click', () => {
      const slug = button.dataset.category ?? '';
      container.querySelectorAll('[data-category]').forEach((other) => other.setAttribute('aria-pressed', String(other === button)));
      this.filters.categoryId = slug;
      this.filters.subcategoryId = '';
      this.setHeading(slug ? button.textContent ?? '' : '');
      container.querySelectorAll('[data-subcategory]').forEach((other) => other.setAttribute('aria-pressed', 'false'));
      void this.reload();
    }));
    container.querySelectorAll<HTMLButtonElement>('[data-subcategory]').forEach((button) => button.addEventListener('click', () => {
      const slug = button.dataset.subcategory ?? '';
      const parent = categories.find((category) => category.slug === button.closest('[data-subcategory-accordion]')?.getAttribute('data-subcategory-accordion'));
      if (!parent) return;
      this.filters.categoryId = parent.slug;
      this.filters.subcategoryId = slug;
      container.querySelectorAll('[data-category]').forEach((other) => other.setAttribute('aria-pressed', String((other as HTMLButtonElement).dataset.category === parent.slug)));
      container.querySelectorAll('[data-subcategory]').forEach((other) => other.setAttribute('aria-pressed', String(other === button)));
      this.setHeading(button.textContent ?? '');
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
    // Saving "everything" isn't useful, so the button shows once a filter narrows the results.
    const saveSearch = this.$('[data-save-search]');
    if (saveSearch) saveSearch.hidden = !hasCriteria(this.searchParams());
    const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(this.offset), sort: this.filters.sort });
    if (reset) params.set('promoted', '1');
    const free = this.filters.categoryId === '__free';
    if (this.filters.search) params.set('search', this.filters.search);
    if (this.filters.categoryId && !free) params.set('categoryId', this.filters.categoryId);
    if (this.filters.subcategoryId && !free) params.set('subcategoryId', this.filters.subcategoryId);
    if (this.filters.city) params.set('city', this.filters.city);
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

  private showError(message: string) {
    const status = this.$('[data-status]');
    if (status) { status.textContent = message; status.dataset.tone = 'error'; }
  }
}

export default MarketplaceWidget;
