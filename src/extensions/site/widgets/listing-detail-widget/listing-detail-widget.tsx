import { faFacebookF, faInstagram, faLinkedinIn, faTelegram, faWhatsapp, faXTwitter, type IconDefinition } from '@fortawesome/free-brands-svg-icons';
import ui from '../../../../lib/marketplace-ui.module.css';
import { applyWidgetEditorSettings, customCopy, EDITOR_ATTRIBUTES, EDITOR_COPY_ATTRIBUTES } from '../../../../lib/widget-editor-settings';
import {
  conditionLabel, deliveryLabel, PAGES, type ListingSummary, api, errorMessage, escapeHtml, formatPrice, go, listingImage, listingUrl,
  loadCategories, mapEmbedUrl, pageId, pageUrl, queryParam, routeLinksThroughWix, sellerUrl, timeAgo, withSignIn,
} from '../../../../lib/site-client';
import { isValidCoordinates } from '../../../../lib/geo';
import { avatar, bindTiles, cartLog, CHECKOUT_SETUP_HINT, onSidebarRemoval, emptyState, listingTile, loadSavedIds, statusPill } from '../../../../lib/listing-tile';
import { icon } from '../../../../lib/icons';
import { richTextToHtml } from '../../../../lib/rich-text';
import { location } from '@wix/site-location';
import { formatNumber, t, th } from '../../../../lib/i18n';
import { loadSiteLanguage } from '../../../../lib/i18n/site';
import type { DeliveryChoice, PurchaseBlock, PurchaseInfo } from '../../../../lib/commerce';
import { stockQuantity } from '../../../../lib/inventory';
import { openCartSidebar } from '../../../../lib/cart-sidebar';

type Listing = ListingSummary & {
  description?: string; categoryId?: string; subcategoryId?: string; condition?: string; deliveryMethod?: string; location?: string; state?: string; country?: string;
  sellerId?: string; sellerName?: string; sellerPhoto?: string; views?: number; favoriteCount?: number;
  rejectionReason?: string; _createdDate?: string; latitude?: number; longitude?: number;
};
type MyListing = ListingSummary & { stockQuantity?: number };

/**
 * Registers the Add Listing form under its own tag for the Edit modal, loaded on first use so this
 * page doesn't carry the form's code. A subclass, because one constructor can't be defined twice
 * and the Add Listing widget may also be on the page.
 */
let editorTag: Promise<string> | null = null;
function defineListingEditor(): Promise<string> {
  editorTag ??= import('../add-listing-widget/add-listing-widget').then(({ default: AddListingWidget }) => {
    const tag = 'mp-listing-editor';
    if (!customElements.get(tag)) customElements.define(tag, class extends AddListingWidget {});
    return tag;
  }).catch((error) => { editorTag = null; throw error; });
  return editorTag;
}

type ListingResponse = { listing: Listing; isOwner: boolean; purchase: PurchaseInfo | null };
type SellerResponse = { profile: { displayName: string; photo: string; ratingAverage: number | null; ratingCount: number; memberSince: string | null; soldCount: number } };

/** Why the server says this listing can't be bought now, for the console (see `cartLog`). */
const PURCHASE_BLOCK_NOTES: Record<PurchaseBlock, string> = {
  SOLD: 'it is sold',
  OUT_OF_STOCK: 'it is out of stock',
  UNAVAILABLE: 'it isn’t live, or a sale is pending',
  NOT_FOR_SALE: 'it has no price or no currency',
  OWN_LISTING: 'it is your own listing',
  SELLER_AWAY: 'the seller turned on away mode',
  SELLER_NOT_READY: 'the seller hasn’t finished Stripe payouts setup (Marketplace team listings never need it)',
  RESERVED: 'every unit is held in other buyers’ checkouts',
  OTHER_CURRENCY: 'its currency differs from the rest of the cart',
  CHOOSE_OPTION: 'an option must be chosen first',
};

function brandIcon({ icon: [width, height, , , paths] }: IconDefinition): string {
  return `<svg viewBox="0 0 ${width} ${height}" fill="currentColor" aria-hidden="true" focusable="false">
    ${[paths].flat().map((path) => `<path d="${path}"/>`).join('')}
  </svg>`;
}

const REPORT_REASONS = ['SCAM', 'PROHIBITED_ITEM', 'MISLEADING', 'WRONG_CATEGORY', 'DUPLICATE', 'OFFENSIVE', 'OTHER'] as const;

class ListingDetailWidget extends HTMLElement {
  static get observedAttributes() { return [...EDITOR_ATTRIBUTES, ...EDITOR_COPY_ATTRIBUTES]; }
  attributeChangedCallback() { applyWidgetEditorSettings(this); }

  private saved = new Set<string>();
  private purchase: PurchaseInfo | null = null;
  /** Bumped by every render, so a slower earlier one (an older ?slug=) never paints over a newer one. */
  private renderToken = 0;
  /** `location.onChange` has no unsubscribe: subscribe once per element, however often it is re-attached. */
  private watchingLocation = false;

  disconnectedCallback() { window.removeEventListener('marketplace:sidebar-removed', this.sidebarRemoval); }

  private readonly sidebarRemoval = onSidebarRemoval(this, () => this.saved, (id) => {
    const button = this.$('[data-save]');
    if (!button || button.dataset.save !== id) return;
    button.setAttribute('aria-pressed', 'false');
    const label = button.querySelector('[data-save-label]');
    if (label) label.textContent = customCopy(this, 'editor-copy-save') || t('common.save');
  });

  connectedCallback() {
    window.addEventListener('marketplace:sidebar-removed', this.sidebarRemoval);
    routeLinksThroughWix(this);
    void this.render();
    // Opening a similar item stays on this page with a new ?slug=, so re-render on navigation.
    if (!this.watchingLocation) {
      this.watchingLocation = true;
      void location.onChange(() => { if (this.isConnected) void this.render(); });
    }
  }

  private $(selector: string) { return this.querySelector<HTMLElement>(selector); }

  private setStatus(message: string, tone: 'error' | 'success' | '' = '') {
    const status = this.$('[data-feedback]');
    if (status) { status.textContent = message; status.dataset.tone = tone; }
  }

  async render() {
    const token = ++this.renderToken;
    const current = () => token === this.renderToken;
    await loadSiteLanguage();
    if (!current()) return;
    this.innerHTML = `<section class="${ui.mpRoot}" data-widget-root><div class="${ui.inner} ${ui.detail}" aria-busy="true"><div class="${ui.skeleton}" style="aspect-ratio:4/3;border-radius:var(--mp-radius)"></div><div class="${ui.card} ${ui.pad} ${ui.stack}"><div class="${ui.skeleton}" style="height:28px;width:70%"></div><div class="${ui.skeleton}" style="height:34px;width:40%"></div><div class="${ui.skeleton}" style="height:120px"></div></div></div></section>`;
    applyWidgetEditorSettings(this);
    const root = this.firstElementChild as HTMLElement;
    // `?slug=` from current links; `?id=` (or /listing/<id>) from older ones.
    const listingId = (await queryParam('slug')) || await pageId('listing-detail');
    if (!current()) return;
    if (!listingId) { root.innerHTML = `<div class="${ui.card}" role="alert">${emptyState(t('detail.noneSelectedTitle'), th('detail.noneSelectedMessage'), 'tag', `<a class="${ui.btn} ${ui.primary}" href="${PAGES.browse}">${th('detail.browseCta')}</a>`)}</div>`; return; }

    let data: ListingResponse;
    try { data = await api<ListingResponse>(`/api/listings/${encodeURIComponent(listingId)}`); }
    catch (error) {
      if (!current()) return;
      root.innerHTML = `<div class="${ui.card}" role="alert">${emptyState(t('detail.unavailableTitle'), escapeHtml(errorMessage(error, t('detail.unavailable'))), 'tag', `<a class="${ui.btn} ${ui.primary}" href="${PAGES.browse}">${th('detail.browseCta')}</a>`)}</div>`;
      return;
    }
    if (!current()) return;
    const { listing, isOwner } = data;
    const [categories, saved] = await Promise.all([loadCategories(), loadSavedIds()]);
    if (!current()) return;
    this.purchase = data.purchase ?? null;
    this.saved = saved;
    const category = categories.find((item) => item.slug === listing.categoryId);
    const subcategory = listing.subcategoryId ? categories.find((item) => item.slug === listing.subcategoryId && item.parentSlug === listing.categoryId) : undefined;
    const images = [listing.coverImage, ...(listing.images ?? [])].filter((image, index, all): image is string => Boolean(image) && all.indexOf(image) === index);
    const available = listing.status === 'ACTIVE' && listing.stockQuantity !== 0;
    const where = listing.location || [listing.city, listing.state, listing.country].filter(Boolean).join(', ');

    root.innerHTML = `<div class="${ui.inner}">
      <a class="${ui.backLink}" href="${PAGES.browse}" data-back>${icon('back')}<span data-editor-text="back">${th('common.backToMarketplace')}</span></a>
      <div class="${ui.detail}">
        <div class="${ui.stack}" style="gap:20px">
          <div class="${ui.gallery}">
            ${images.length ? `<div class="${ui.detailCarousel}" data-detail-carousel data-index="0"><img class="${ui.mainImage}" data-main src="${escapeHtml(images[0])}" alt="${escapeHtml(listing.title ?? t('detail.photo'))}"/>${images.length > 1 ? `<button type="button" class="${ui.carouselPrev}" data-detail-step="-1" aria-label="${th('common.previousPhoto')}">‹</button><button type="button" class="${ui.carouselNext}" data-detail-step="1" aria-label="${th('common.nextPhoto')}">›</button><span class="${ui.carouselCount}" data-detail-count>1 / ${images.length}</span></div>` : `<img class="${ui.mainImage}" data-main src="${escapeHtml(images[0])}" alt="${escapeHtml(listing.title ?? t('detail.photo'))}"/>`}` : `<div class="${ui.mainImage}" style="display:grid;place-items:center;color:#94a3b8">${icon('image')} ${th('detail.noPhotos')}</div>`}
            ${images.length > 1 ? `<div class="${ui.thumbs}">${images.map((image, index) => `<button type="button" class="${ui.thumb}" data-thumb="${escapeHtml(image)}" aria-pressed="${index === 0}" aria-label="${th('common.photoNumber', { number: index + 1 })}"><img src="${escapeHtml(image)}" alt="" loading="lazy"/></button>`).join('')}</div>` : ''}
          </div>
          <div class="${ui.card} ${ui.pad} ${ui.stack}" data-details>
            <h2 class="${ui.sectionTitle}"><span data-editor-text="details-heading">${th('detail.details')}</span></h2>
            <dl class="${ui.specs}">
              <div><dt>${th('detail.condition')}</dt><dd>${escapeHtml(conditionLabel(listing.condition) || t('detail.notSpecified'))}</dd></div>
              <div><dt>${th('detail.category')}</dt><dd>${category ? `<a href="${PAGES.browse}?category=${encodeURIComponent(category.slug)}" data-nav>${escapeHtml(category.title)}</a>${subcategory ? ` › <a href="${PAGES.browse}?category=${encodeURIComponent(category.slug)}&subcategory=${encodeURIComponent(subcategory.slug)}" data-nav>${escapeHtml(subcategory.title)}</a>` : ''}` : escapeHtml(listing.categoryId ?? '—')}</dd></div>
              <div><dt>${th('detail.delivery')}</dt><dd>${escapeHtml(deliveryLabel(listing.deliveryMethod ?? 'PICKUP') || t('delivery.PICKUP'))}</dd></div>
            </dl>
            ${listing.description ? `<div class="${ui.description}">${richTextToHtml(listing.description)}</div>` : ''}
          </div>
          ${this.locationCard(listing, where)}
        </div>
        <aside class="${ui.stack} ${ui.sticky}">
          <div class="${ui.card} ${ui.padLg} ${ui.stack}">
            ${statusPill(listing) ? `<div class="${ui.row}" data-listing-status>${statusPill(listing)}</div>` : ''}
            <div class="${ui.stackSm}">
              <h1 class="${ui.title}">${escapeHtml(listing.title ?? t('listing.untitled'))}</h1>
              <p class="${ui.price}">${escapeHtml(formatPrice(listing.price, listing.currency))}</p>
            </div>
            <div class="${ui.metaLine}" data-meta><span>${icon('clock')}${th('detail.listed', { time: timeAgo(listing._createdDate) })}</span>${where ? `<span>${icon('pin')}${escapeHtml(where)}</span>` : ''}</div>
            <hr class="${ui.divider}"/>
            ${isOwner ? this.ownerPanel(listing) : this.buyerPanel(listing, available)}
            <p class="${ui.status}" data-feedback role="status" aria-live="polite"></p>
          </div>
          <div class="${ui.card} ${ui.pad} ${ui.stack}" data-seller data-editor-section="profile">
            <span class="${ui.eyebrow}" data-editor-text="seller-heading">${th('common.seller')}</span>
            <a class="${ui.sellerCard} ${ui.sellerLink}" href="${escapeHtml(sellerUrl(listing.sellerId ?? ''))}" data-nav>
              ${avatar(listing.sellerName ?? t('common.seller'), listing.sellerPhoto)}
              <span class="${ui.stackSm}" style="gap:2px;flex:1;min-width:0"><strong>${escapeHtml(listing.sellerName ?? t('common.seller'))}</strong><span class="${ui.muted}" data-seller-meta>${th('detail.viewSeller')}</span></span>
              ${icon('next')}
            </a>
          </div>
          ${isOwner ? '' : `<div class="${ui.trust}">${icon('shield')}<span><span data-editor-text="safety">${th('detail.safety')}</span></span></div>`}
        </aside>
      </div>
      <div class="${ui.sectionHead}" data-similar-title hidden><h2 class="${ui.sectionTitle}"><span data-editor-text="similar-heading">${th('detail.similar')}</span></h2></div>
      <div class="${ui.grid}" data-similar></div>
    </div>`;

    applyWidgetEditorSettings(this);
    this.bindCommon(listing);
    if (isOwner) this.bindOwner(listing); else this.bindBuyer(listing);
    void this.loadSellerSummary(listing.sellerId, current);
    void this.loadSimilar(listing, current);
  }

  private locationCard(listing: Listing, where: string): string {
    const coordinates = { latitude: listing.latitude, longitude: listing.longitude };
    if (!isValidCoordinates(coordinates)) return '';

    return `<div class="${ui.card} ${ui.pad} ${ui.stack}" data-map>
      <h2 class="${ui.sectionTitle}"><span data-editor-text="map-heading">${th('detail.location')}</span></h2>
      <iframe class="${ui.mapFrame}" title="${th('detail.mapTitle', { title: listing.title ?? t('detail.theItem') })}" src="${escapeHtml(mapEmbedUrl(coordinates.latitude, coordinates.longitude))}" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>
      <p class="${ui.muted}">${icon('pin')} ${escapeHtml(where || t('detail.approximateArea'))} · ${th('detail.mapNote', { link: { html: '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>' } })}</p>
    </div>`;
  }

  /**
   * Buy with the marketplace's checkout, on every live listing. Until the site owner connects
   * Stripe it shows switched off with that reason; after, it is switched off with the reason when
   * the item can't be sold online or the seller can't take payments yet.
   */
  private buyPanel(listing: Listing): string {
    const purchase = this.purchase, id = listing._id;
    if (!purchase) { cartLog('warn', `No Add to cart on listing ${id}: the server sent no purchase details.`); return ''; }
    if (listing.status !== 'ACTIVE' || listing.salePending) { cartLog('info', `No Add to cart on listing ${id}: ${PURCHASE_BLOCK_NOTES.UNAVAILABLE}.`); return ''; }
    if (!purchase.enabled) {
      cartLog('warn', `Add to cart is disabled on listing ${id}. ${CHECKOUT_SETUP_HINT}`);
      if (!((listing.price ?? 0) > 0) || !listing.currency) cartLog('info', `Listing ${id} has no price or no currency, so it can’t be bought online even once Stripe is connected.`);
      return this.disabledBuyPanel(listing, purchase, th('api.checkoutUnavailable'));
    }
    if (purchase.reason === 'NOT_FOR_SALE' || purchase.reason === 'SELLER_NOT_READY') {
      cartLog('info', `Add to cart is disabled on listing ${id}: ${PURCHASE_BLOCK_NOTES[purchase.reason]} (${purchase.reason}).`);
      return this.disabledBuyPanel(listing, purchase, th(`cart.reason.${purchase.reason}`));
    }
    if (purchase.reason && purchase.reason !== 'RESERVED') { cartLog('info', `No Add to cart on listing ${id}: ${PURCHASE_BLOCK_NOTES[purchase.reason]} (${purchase.reason}).`); return ''; }
    if (purchase.reason === 'RESERVED') cartLog('info', `Listing ${id}: ${PURCHASE_BLOCK_NOTES.RESERVED}; Add to cart still works and the buyer is told.`);
    // With options the buyer may add another choice, so the panel stays.
    if (purchase.inCart && !purchase.options) return this.inCartPanel();
    const options = purchase.options;
    const firstOpen = options?.values.find((value) => value.available > 0);
    const optionPicker = options
      ? `<label class="${ui.field}">${escapeHtml(options.name)}<select class="${ui.select}" data-buy-option required>${options.values.map((value) => `<option value="${escapeHtml(value.label)}" data-available="${value.available}" ${value.available > 0 ? '' : 'disabled'} ${value === firstOpen ? 'selected' : ''}>${escapeHtml(value.available > 0 ? value.label : t('detail.optionSoldOut', { option: value.label }))}</option>`).join('')}</select></label>` : '';
    const available = options ? firstOpen?.available ?? 0 : purchase.availableQuantity;
    const shipping = purchase.deliveryMethod === 'PICKUP' ? ''
      : `<span>${icon('truck')}${purchase.shippingFee > 0 ? th('cart.shippingCost', { price: formatPrice(purchase.shippingFee, listing.currency) }) : th('cart.freeShipping')}</span>`;
    const choice = purchase.deliveryMethod === 'BOTH'
      ? `<label class="${ui.field}">${th('cart.delivery')}<select class="${ui.select}" data-delivery-choice>${(['PICKUP', 'SHIPPING'] as const).map((value) => `<option value="${value}">${th(`delivery.${value}`)}</option>`).join('')}</select></label>` : '';
    const quantity = available > 1 || options
      ? `<label class="${ui.field}" data-quantity-field ${available > 1 ? '' : 'hidden'}>${th('inventory.quantity')}<input class="${ui.input}" data-buy-quantity type="number" inputmode="numeric" required min="1" max="${Math.max(available, 1)}" step="1" value="1"/></label>` : '';
    return `<div class="${ui.stack}" style="gap:10px" data-buy>
        ${shipping ? `<div class="${ui.metaLine}">${shipping}</div>` : ''}
        ${optionPicker}
        ${choice}
        ${quantity}
        ${purchase.inCart ? `<button type="button" class="${ui.btn} ${ui.small} ${ui.ghost}" data-view-cart>${icon('check')}${th('cart.inCart')} · <span data-editor-text="view-cart">${th('cart.viewCart')}</span></button>` : ''}
        ${purchase.reason === 'RESERVED' ? `<p class="${ui.muted}">${th('cart.reservedNote')}</p>` : ''}
        <button type="button" class="${ui.btn} ${ui.primary} ${ui.block} ${ui.large}" data-add-cart>${icon('cart')}<span data-editor-text="add-to-cart">${th('cart.add')}</span></button>
      </div>
      <hr class="${ui.divider}"/>`;
  }

  /** The buy panel when the item can't be bought now: delivery cost, and Add to cart switched off with `reasonHtml` under it. */
  private disabledBuyPanel(listing: Listing, purchase: PurchaseInfo, reasonHtml: string): string {
    // A shipping fee needs the listing's currency to be shown.
    const shipping = purchase.deliveryMethod === 'PICKUP' || (purchase.shippingFee > 0 && !listing.currency) ? ''
      : `<span>${icon('truck')}${purchase.shippingFee > 0 ? th('cart.shippingCost', { price: formatPrice(purchase.shippingFee, listing.currency) }) : th('cart.freeShipping')}</span>`;
    return `<div class="${ui.stack}" style="gap:10px" data-buy>
        ${shipping ? `<div class="${ui.metaLine}">${shipping}</div>` : ''}
        <button type="button" class="${ui.btn} ${ui.primary} ${ui.block} ${ui.large}" data-add-cart aria-disabled="true" aria-describedby="mp-buy-note">${icon('cart')}<span data-editor-text="add-to-cart">${th('cart.add')}</span></button>
        <p class="${ui.muted}" id="mp-buy-note">${reasonHtml}</p>
      </div>
      <hr class="${ui.divider}"/>`;
  }

  private inCartPanel(): string {
    return `<div class="${ui.stack}" style="gap:10px" data-buy>
        <div class="${ui.dialog}"><strong style="display:flex;align-items:center;gap:8px">${icon('check')} ${th('cart.inCart')}</strong></div>
        <button type="button" class="${ui.btn} ${ui.primary} ${ui.block} ${ui.large}" data-view-cart>${icon('cart')}<span data-editor-text="view-cart">${th('cart.viewCart')}</span></button>
      </div>
      <hr class="${ui.divider}"/>`;
  }

  private buyerPanel(listing: Listing, available: boolean): string {
    const isSaved = this.saved.has(listing._id);
    if (!available) cartLog('info', `No Add to cart on listing ${listing._id}: ${listing.status === 'ACTIVE' ? PURCHASE_BLOCK_NOTES.OUT_OF_STOCK : `its status is ${listing.status ?? 'missing'}`}.`);
    const buy = available ? this.buyPanel(listing) : '';
    const away = this.purchase?.sellerAway
      ? `<div class="${ui.dialog}"><strong style="display:flex;align-items:center;gap:8px">${icon('calendar')} ${th('away.notice')}</strong>${this.purchase.awayMessage ? `<span class="${ui.muted}" style="white-space:pre-line">${escapeHtml(this.purchase.awayMessage)}</span>` : ''}</div>` : '';
    const unavailable = available ? '' : `<div class="${ui.dialog}"><strong>${th(listing.status === 'SOLD' ? 'detail.sold' : 'detail.notAvailable')}</strong><span class="${ui.muted}">${th('detail.browseSimilar')}</span></div>`;
    return `${away}${buy}${unavailable}
      <div class="${ui.row}" data-editor-section="actions" style="gap:6px">
        <button type="button" class="${ui.btn} ${ui.small}" data-save="${escapeHtml(listing._id)}" aria-pressed="${isSaved}">${icon('heart')}<span data-save-label data-editor-text="save">${th(isSaved ? 'common.saved' : 'common.save')}</span></button>
        <button type="button" class="${ui.btn} ${ui.small}" data-share>${icon('share')}<span data-editor-text="share-button">${th('common.share')}</span></button>
        <button type="button" class="${ui.btn} ${ui.small} ${ui.ghost}" data-report-toggle style="margin-inline-start:auto">${icon('flag')}<span data-editor-text="report">${th('common.report')}</span></button>
      </div>
      <form class="${ui.dialog}" data-report hidden>
        <strong><span data-editor-text="report-heading">${th('detail.reportTitle')}</span></strong>
        <select class="${ui.select}" name="reason" required><option value="">${th('detail.chooseReason')}</option>${REPORT_REASONS.map((reason) => `<option value="${reason}">${th(`report.reason.${reason}`)}</option>`).join('')}</select>
        <textarea class="${ui.textarea}" name="description" maxlength="1000" placeholder="${th('detail.reportDetails')}" style="min-height:72px"></textarea>
        <div class="${ui.row}"><button type="submit" class="${ui.btn} ${ui.primary} ${ui.small}"><span data-editor-text="submit-report">${th('detail.submitReport')}</span></button><button type="button" class="${ui.btn} ${ui.small} ${ui.ghost}" data-report-cancel>${th('common.cancel')}</button></div>
      </form>`;
  }

  private ownerPanel(listing: Listing): string {
    cartLog('info', `No Add to cart on listing ${listing._id}: ${PURCHASE_BLOCK_NOTES.OWN_LISTING}.`);
    const live = listing.status === 'ACTIVE';
    const note = listing.status === 'PENDING' ? th('detail.ownerReviewNote')
      : listing.status === 'REJECTED' ? (listing.rejectionReason ? th('detail.ownerRejectedReason', { reason: listing.rejectionReason }) : th('detail.ownerRejected')) : '';
    return `<div class="${ui.dialog}">
        <strong style="display:flex;align-items:center;gap:8px">${icon('tag')} ${th('detail.yourListing')}</strong>
        <span class="${ui.muted}">${th('inventory.stockCount', { count: stockQuantity(listing) })}</span>
        ${note ? `<p class="${ui.muted}">${note}</p>` : ''}
        <div class="${ui.metaLine}"><span>${icon('eye')}${th('stats.views', { count: listing.views ?? 0 })}</span><span>${icon('heart')}${th('stats.saves', { count: listing.favoriteCount ?? 0 })}</span></div>
      </div>
      <div class="${ui.row}" style="gap:6px">
        ${live ? `<button type="button" class="${ui.btn} ${ui.primary}" data-action="MARK_SOLD">${icon('check')}${th('owner.markSold')}</button>` : ''}
        ${live && !listing.salePending ? `<button type="button" class="${ui.btn}" data-action="MARK_SALE_PENDING">${th('owner.markPending')}</button>` : ''}
        ${listing.status === 'SOLD' || listing.salePending ? `<button type="button" class="${ui.btn}" data-action="MARK_AVAILABLE">${th('owner.markAvailable')}</button>` : ''}
      </div>
      <div class="${ui.row}" style="gap:6px">
        <button type="button" class="${ui.btn} ${ui.small}" data-edit>${icon('edit')}${th('common.edit')}</button>
        <button type="button" class="${ui.btn} ${ui.small}" data-manage>${icon('grid')}${th('detail.allYourListings')}</button>
        <button type="button" class="${ui.btn} ${ui.small}" data-share>${icon('share')}<span data-editor-text="share-button">${th('common.share')}</span></button>
      </div>`;
  }

  private bindCommon(listing: Listing) {
    this.$('[data-back]')?.addEventListener('click', (event) => { event.preventDefault(); go(PAGES.browse); });
    this.querySelectorAll<HTMLAnchorElement>('[data-nav]').forEach((link) => link.addEventListener('click', (event) => { event.preventDefault(); go(link.getAttribute('href') ?? PAGES.browse); }));
    const main = this.$('[data-main]') as HTMLImageElement | null;
    this.querySelectorAll<HTMLButtonElement>('[data-thumb]').forEach((thumb) => thumb.addEventListener('click', () => {
      if (main) main.src = thumb.dataset.thumb ?? '';
      const thumbs = [...this.querySelectorAll<HTMLButtonElement>('[data-thumb]')];
      thumbs.forEach((other) => other.setAttribute('aria-pressed', String(other === thumb)));
      const carousel = this.$('[data-detail-carousel]'); if (carousel) { const index = thumbs.indexOf(thumb); carousel.dataset.index = String(index); const count = this.$('[data-detail-count]'); if (count) count.textContent = `${index + 1} / ${thumbs.length}`; }
    }));
    this.querySelectorAll<HTMLButtonElement>('[data-detail-step]').forEach((button) => button.addEventListener('click', () => {
      const thumbs = [...this.querySelectorAll<HTMLButtonElement>('[data-thumb]')]; if (!thumbs.length) return;
      const carousel = this.$('[data-detail-carousel]'); if (!carousel) return;
      const index = (Number(carousel.dataset.index ?? 0) + Number(button.dataset.detailStep) + thumbs.length) % thumbs.length;
      thumbs[index].click();
    }));
    this.$('[data-share]')?.addEventListener('click', async () => {
      const url = await pageUrl(), title = listing.title ?? t('detail.shareTitle');
      const text = t('detail.shareText', { title, price: formatPrice(listing.price, listing.currency) });
      const shareText = `${text} ${url}`;
      const links = [
        ['WhatsApp', ui.shareWhatsapp, brandIcon(faWhatsapp), `https://wa.me/?text=${encodeURIComponent(shareText)}`],
        ['Facebook', ui.shareFacebook, brandIcon(faFacebookF), `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`],
        ['X', ui.shareX, brandIcon(faXTwitter), `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`],
        ['LinkedIn', ui.shareLinkedin, brandIcon(faLinkedinIn), `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`],
        ['Telegram', ui.shareTelegram, brandIcon(faTelegram), `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`],
        ['Email', ui.shareEmail, icon('mail'), `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(shareText)}`],
      ] as const;
      const dialog = document.createElement('dialog');
      dialog.className = ui.shareDialog;
      dialog.setAttribute('aria-labelledby', 'mp-share-title');
      dialog.innerHTML = `<div class="${ui.shareHead}">
        <h2 id="mp-share-title" data-editor-text="share-heading">${th('detail.shareHeading')}</h2>
        <button type="button" class="${ui.iconOnly} ${ui.btn}" data-share-close aria-label="${th('common.close')}">${icon('x')}</button>
      </div>
      <div class="${ui.shareOptions}">
        ${links.map(([name, style, logo, href]) => `<a class="${ui.shareOption} ${style}" href="${escapeHtml(href)}" ${href.startsWith('mailto:') ? '' : 'target="_blank" rel="noopener noreferrer"'}>
          <span>${logo}</span>${name}
        </a>`).join('')}
        <button type="button" class="${ui.shareOption} ${ui.shareInstagram}" data-copy-share><span>${brandIcon(faInstagram)}</span>Instagram</button>
      </div>
      <button type="button" class="${ui.btn} ${ui.block}" data-copy-share data-editor-text="copy-link">${th('detail.copyLink')}</button>`;
      (this.$('[data-widget-root]') ?? this).append(dialog);
      applyWidgetEditorSettings(this);
      dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
      dialog.querySelector('[data-share-close]')?.addEventListener('click', () => dialog.close());
      dialog.querySelectorAll('[data-copy-share]').forEach((copyButton) => copyButton.addEventListener('click', async () => { try { await navigator.clipboard.writeText(url); dialog.close(); this.setStatus(t('detail.linkCopied'), 'success'); } catch { this.setStatus(url, ''); } }));
      dialog.addEventListener('close', () => dialog.remove(), { once: true });
      dialog.showModal();
    });
  }

  private bindBuyer(listing: Listing) {
    this.bindBuy(listing);
    const saveButton = this.$('[data-save]') as HTMLButtonElement | null;
    saveButton?.addEventListener('click', async () => {
      const wasSaved = this.saved.has(listing._id);
      saveButton.disabled = true;
      try {
        await withSignIn(() => api('/api/favorites', { method: wasSaved ? 'DELETE' : 'POST', body: { listingId: listing._id } }));
        if (wasSaved) this.saved.delete(listing._id); else this.saved.add(listing._id);
        const label = saveButton.querySelector('[data-save-label]');
        if (label) label.textContent = customCopy(this, 'editor-copy-save') || t(wasSaved ? 'common.save' : 'common.saved');
        saveButton.setAttribute('aria-pressed', String(!wasSaved));
      } catch (error) { this.setStatus(errorMessage(error, t('error.savedItems')), 'error'); }
      finally { saveButton.disabled = false; }
    });

    const reportForm = this.$('[data-report]') as HTMLFormElement | null;
    this.$('[data-report-toggle]')?.addEventListener('click', () => { if (reportForm) reportForm.hidden = !reportForm.hidden; });
    this.$('[data-report-cancel]')?.addEventListener('click', () => { if (reportForm) reportForm.hidden = true; });
    reportForm?.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!reportForm.reportValidity()) return;
      const submit = reportForm.querySelector<HTMLButtonElement>('button[type="submit"]');
      if (submit?.disabled) return;
      const originalContent = submit?.innerHTML;
      if (submit) { submit.disabled = true; submit.setAttribute('aria-busy', 'true'); submit.innerHTML = `<span class="${ui.spinner}" aria-hidden="true"></span>${originalContent}`; }
      const form = new FormData(reportForm);
      try {
        await withSignIn(() => api('/api/reports', { method: 'POST', body: { listingId: listing._id, reason: form.get('reason'), description: form.get('description') } }));
        reportForm.hidden = true; reportForm.reset();
        this.setStatus(t('detail.reportThanks'), 'success');
      } catch (error) { this.setStatus(errorMessage(error, t('detail.reportFailed')), 'error'); }
      finally { if (submit) { submit.disabled = false; submit.removeAttribute('aria-busy'); submit.innerHTML = originalContent ?? ''; } }
    });
  }

  private bindBuy(listing: Listing) {
    this.$('[data-view-cart]')?.addEventListener('click', () => void openCartSidebar(this));
    const option = this.$('[data-buy-option]') as HTMLSelectElement | null;
    // Each option value has its own stock.
    option?.addEventListener('change', () => {
      const available = Number(option.selectedOptions[0]?.dataset.available ?? 0);
      const input = this.querySelector<HTMLInputElement>('[data-buy-quantity]'), field = this.$('[data-quantity-field]');
      if (input) { input.max = String(Math.max(available, 1)); if (input.valueAsNumber > available) input.value = String(Math.max(available, 1)); }
      if (field) field.hidden = available <= 1;
    });
    const add = this.$('[data-add-cart]') as HTMLButtonElement | null;
    add?.addEventListener('click', async () => {
      // Switched off with `aria-disabled` while checkout is off, so the reason stays reachable.
      if (add.getAttribute('aria-disabled') === 'true') { cartLog('info', `Add to cart clicked on listing ${listing._id} while disabled. ${this.purchase?.enabled ? `It can’t be bought: ${PURCHASE_BLOCK_NOTES[this.purchase.reason ?? 'NOT_FOR_SALE']}.` : CHECKOUT_SETUP_HINT}`); return; }
      const delivery = ((this.$('[data-delivery-choice]') as HTMLSelectElement | null)?.value ?? 'PICKUP') as DeliveryChoice;
      const quantity = this.querySelector<HTMLInputElement>('[data-buy-quantity]');
      if (quantity && !quantity.reportValidity()) return;
      if (option && !option.value) return this.setStatus(t('api.chooseOption'), 'error');
      add.disabled = true;
      try {
        await withSignIn(() => api('/api/cart', { method: 'POST', body: { listingId: listing._id, delivery, quantity: quantity?.valueAsNumber ?? 1, option: option?.value } }));
        if (option) { this.setStatus(t('cart.added'), 'success'); add.disabled = false; return; }
        if (this.purchase) this.purchase.inCart = true;
        const panel = this.$('[data-buy]');
        // The divider after the panel stays; only the panel is swapped.
        if (panel) panel.outerHTML = this.inCartPanel().replace(/<hr[^>]*>\s*$/, '');
        applyWidgetEditorSettings(this);
        this.$('[data-view-cart]')?.addEventListener('click', () => void openCartSidebar(this));
        this.setStatus(t('cart.added'), 'success');
      } catch (error) { this.setStatus(errorMessage(error, t('cart.addFailed')), 'error'); add.disabled = false; }
    });
  }

  private bindOwner(listing: Listing) {
    this.querySelectorAll<HTMLButtonElement>('[data-action]').forEach((button) => button.addEventListener('click', async () => {
      button.disabled = true;
      try { await api(`/api/listings/${encodeURIComponent(listing._id)}`, { method: 'PATCH', body: { action: button.dataset.action } }); await this.render(); }
      catch (error) { this.setStatus(errorMessage(error, t('error.updateListing')), 'error'); button.disabled = false; }
    }));
    const refreshPage = () => void this.render().then(() => this.setStatus(t('sell.changesSaved'), 'success'));
    this.$('[data-edit]')?.addEventListener('click', () => void this.openEditor(listing._id, refreshPage));
    this.$('[data-manage]')?.addEventListener('click', () => this.openMyListings(listing._id, refreshPage));
  }

  /** A modal shell (header with title and close button, scrolling body); removed from the page on close. */
  private openSheet(title: string): { dialog: HTMLDialogElement; body: HTMLElement } {
    const dialog = document.createElement('dialog');
    dialog.className = ui.sheetDialog;
    const titleId = `mp-sheet-${Math.random().toString(36).slice(2)}`;
    dialog.setAttribute('aria-labelledby', titleId);
    dialog.innerHTML = `<div class="${ui.sheetHead}">
        <h2 id="${titleId}">${escapeHtml(title)}</h2>
        <button type="button" class="${ui.iconOnly} ${ui.btn}" data-sheet-close aria-label="${th('common.close')}">${icon('x')}</button>
      </div>
      <div class="${ui.sheetBody}" data-sheet-body></div>`;
    (this.$('[data-widget-root]') ?? this).append(dialog);
    dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
    dialog.querySelector('[data-sheet-close]')?.addEventListener('click', () => dialog.close());
    // A link inside the modal leaves for another page (or listing): close the modal with it.
    dialog.addEventListener('click', (event) => { if ((event.target as Element | null)?.closest?.('a[href]')) dialog.close(); });
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    dialog.showModal();
    return { dialog, body: dialog.querySelector('[data-sheet-body]') as HTMLElement };
  }

  /** Edits a listing in a modal, using the Add Listing form; `onSaved` runs after a save closes it. */
  private async openEditor(listingId: string, onSaved: () => void) {
    const { dialog, body } = this.openSheet(t('sell.editListing'));
    body.innerHTML = `<div class="${ui.stack}" aria-busy="true"><div class="${ui.skeleton}" style="height:28px;width:45%"></div><div class="${ui.skeleton}" style="height:120px"></div><div class="${ui.skeleton}" style="height:42px"></div></div>`;
    try {
      const tag = await defineListingEditor();
      if (!dialog.open) return;
      const editor = document.createElement(tag);
      editor.setAttribute('embedded', '');
      editor.setAttribute('edit-id', listingId);
      editor.addEventListener('listing-editor-cancel', () => dialog.close());
      editor.addEventListener('listing-editor-saved', () => {
        dialog.close();
        onSaved();
      });
      body.replaceChildren(editor);
    } catch (error) {
      console.error('Unable to load the listing editor', error);
      body.innerHTML = `<p class="${ui.muted}" role="alert">${escapeHtml(errorMessage(error, t('sell.saveFailed')))}</p>`;
    }
  }

  /** The seller's own listings in a modal, each with an Edit button that opens the editor on top. */
  private openMyListings(currentId: string, refreshPage: () => void) {
    const { dialog, body } = this.openSheet(t('detail.allYourListings'));
    // Editing the listing on show refreshes this page, but only once the list closes (a re-render removes the modal).
    let pageStale = false;
    dialog.addEventListener('close', () => { if (pageStale) refreshPage(); }, { once: true });
    body.innerHTML = `<div class="${ui.card}" data-mine-list></div>
      <div class="${ui.state}" data-mine-more-wrap hidden><button type="button" class="${ui.btn}" data-mine-more>${th('common.loadMore')}</button></div>`;
    const list = body.querySelector('[data-mine-list]') as HTMLElement;
    const moreWrap = body.querySelector('[data-mine-more-wrap]') as HTMLElement;
    const more = body.querySelector('[data-mine-more]') as HTMLButtonElement;
    let offset = 0;
    const row = (item: MyListing) => `<div class="${ui.manageRow}">
        <img src="${escapeHtml(listingImage(item))}" alt=""/>
        <div class="${ui.manageInfo}">
          <a class="${ui.manageTitle}" href="${escapeHtml(listingUrl(item))}">${escapeHtml(item.title ?? t('listing.untitled'))}</a>
          <div class="${ui.row}"><strong>${escapeHtml(formatPrice(item.price, item.currency))}</strong> ${statusPill(item) || `<span class="${ui.pill} ${ui.pillActive}">${th('pill.active')}</span>`}</div>
          <span class="${ui.muted}">${th('inventory.stockCount', { count: stockQuantity(item) })}</span>
        </div>
        <div class="${ui.manageActions}"><button type="button" class="${ui.btn} ${ui.small}" data-mine-edit="${escapeHtml(item._id)}">${icon('edit')}${th('common.edit')}</button></div>
      </div>`;
    const load = async () => {
      more.disabled = true;
      if (!offset) list.innerHTML = `<div class="${ui.pad} ${ui.stack}" aria-busy="true">${`<div class="${ui.skeleton}" style="height:84px"></div>`.repeat(3)}</div>`;
      try {
        const params = new URLSearchParams({ mine: '1', limit: '25', offset: String(offset) });
        const page = await api<{ listings: MyListing[]; hasMore: boolean; nextOffset: number }>(`/api/listings?${params}`);
        if (!dialog.open) return;
        if (!offset) list.innerHTML = page.listings.length ? '' : emptyState(t('selling.emptyTitle'), th('selling.emptyMessage'), 'tag');
        list.insertAdjacentHTML('beforeend', page.listings.map(row).join(''));
        offset = page.nextOffset;
        moreWrap.hidden = !page.hasMore;
      } catch (error) {
        if (!offset) list.innerHTML = '';
        list.insertAdjacentHTML('beforeend', `<p class="${ui.pad} ${ui.muted}" role="alert">${escapeHtml(errorMessage(error, t('error.loadMoreListings')))}</p>`);
        moreWrap.hidden = false; // Let the seller retry.
      } finally { more.disabled = false; }
    };
    more.addEventListener('click', () => void load());
    list.addEventListener('click', (event) => {
      const edit = (event.target as Element | null)?.closest?.<HTMLButtonElement>('[data-mine-edit]');
      // Reload the list after a save so its status and price stay current.
      const id = edit?.dataset.mineEdit;
      if (id) void this.openEditor(id, () => {
        if (id === currentId) pageStale = true;
        if (dialog.open) { offset = 0; void load(); }
      });
    });
    void load();
  }

  private async loadSellerSummary(sellerId: string | undefined, current: () => boolean) {
    if (!sellerId) return;
    try {
      const { profile } = await api<SellerResponse>(`/api/sellers/${encodeURIComponent(sellerId)}`);
      if (!current()) return;
      const meta = this.$('[data-seller-meta]');
      if (!meta) return;
      const parts = [
        profile.ratingCount ? `<span class="${ui.stars}">★</span> ${th('seller.ratingSummary', { rating: formatNumber(profile.ratingAverage ?? 0, { maximumFractionDigits: 1 }), count: profile.ratingCount })}` : th('seller.noRatings'),
        profile.memberSince ? th('seller.joined', { year: String(new Date(profile.memberSince).getFullYear()) }) : '',
        profile.soldCount ? th('seller.soldCount', { count: profile.soldCount }) : '',
      ].filter(Boolean);
      meta.innerHTML = parts.join(' · ');
    } catch { /* seller summary is optional */ }
  }

  private async loadSimilar(listing: Listing, current: () => boolean) {
    if (!listing.categoryId) return;
    try {
      const data = await api<{ listings: ListingSummary[] }>(`/api/listings?categoryId=${encodeURIComponent(listing.categoryId)}&exclude=${encodeURIComponent(listing._id)}&limit=8`);
      if (!current()) return;
      const grid = this.$('[data-similar]');
      if (!grid || !data.listings.length) return;
      (this.$('[data-similar-title]') as HTMLElement).hidden = false;
      grid.innerHTML = data.listings.map((item) => listingTile(item, { saved: this.saved.has(item._id) })).join('');
      bindTiles(grid, this.saved, (message) => this.setStatus(message, 'error'));
    } catch { /* similar items are optional */ }
  }
}

export default ListingDetailWidget;
