import ui from '../../../../lib/marketplace-ui.module.css';
import { applyWidgetEditorSettings, customCopy, EDITOR_ATTRIBUTES, EDITOR_COPY_ATTRIBUTES } from '../../../../lib/widget-editor-settings';
import {
  conditionLabel, deliveryLabel, PAGES, type ListingSummary, accountUrl, api, errorMessage, escapeHtml, formatPrice, go,
  formatDistance, loadCategories, loadSearchArea, mapEmbedUrl, pageId, pageUrl, promptSignIn, queryParam, routeLinksThroughWix, sellerUrl, timeAgo, withSignIn,
} from '../../../../lib/site-client';
import { mountOfferBar } from '../../../../lib/account/offer-bar';
import { distanceKm, isValidCoordinates } from '../../../../lib/geo';
import { avatar, bindTiles, emptyState, listingTile, loadSavedIds, statusPill } from '../../../../lib/listing-tile';
import { icon } from '../../../../lib/icons';
import { richTextToHtml } from '../../../../lib/rich-text';
import { location } from '@wix/site-location';
import { formatNumber, t, th } from '../../../../lib/i18n';
import { loadSiteLanguage } from '../../../../lib/i18n/site';
import type { DeliveryChoice, PurchaseInfo } from '../../../../lib/commerce';
import { stockQuantity } from '../../../../lib/inventory';

type Listing = ListingSummary & {
  description?: string; categoryId?: string; subcategoryId?: string; condition?: string; deliveryMethod?: string; location?: string; country?: string;
  sellerId?: string; sellerName?: string; sellerPhoto?: string; views?: number; favoriteCount?: number; messageCount?: number;
  rejectionReason?: string; _createdDate?: string; latitude?: number; longitude?: number;
};
type ListingResponse = { listing: Listing; isOwner: boolean; viewerId: string | null; purchase: PurchaseInfo | null };
type SellerResponse = { profile: { displayName: string; photo: string; ratingAverage: number | null; ratingCount: number; memberSince: string | null; soldCount: number } };

const QUICK_MESSAGES = ['detail.quick.available', 'detail.quick.negotiable', 'detail.quick.pickup', 'detail.quick.interested'] as const;
const REPORT_REASONS = ['SCAM', 'PROHIBITED_ITEM', 'MISLEADING', 'WRONG_CATEGORY', 'DUPLICATE', 'OFFENSIVE', 'OTHER'] as const;

class ListingDetailWidget extends HTMLElement {
  static get observedAttributes() { return [...EDITOR_ATTRIBUTES, ...EDITOR_COPY_ATTRIBUTES]; }
  attributeChangedCallback() { applyWidgetEditorSettings(this); }

  private saved = new Set<string>();
  private purchase: PurchaseInfo | null = null;
  private viewerId: string | null = null;

  connectedCallback() {
    routeLinksThroughWix(this);
    void this.render();
    // Opening a similar item stays on this page with a new ?slug=, so re-render on navigation.
    void location.onChange(() => { if (this.isConnected) void this.render(); });
  }

  private $(selector: string) { return this.querySelector<HTMLElement>(selector); }

  private setStatus(message: string, tone: 'error' | 'success' | '' = '') {
    const status = this.$('[data-feedback]');
    if (status) { status.textContent = message; status.dataset.tone = tone; }
  }

  async render() {
    await loadSiteLanguage();
    this.innerHTML = `<section class="${ui.mpRoot}" data-widget-root><div class="${ui.inner} ${ui.detail}" aria-busy="true"><div class="${ui.skeleton}" style="aspect-ratio:4/3;border-radius:var(--mp-radius)"></div><div class="${ui.card} ${ui.pad} ${ui.stack}"><div class="${ui.skeleton}" style="height:28px;width:70%"></div><div class="${ui.skeleton}" style="height:34px;width:40%"></div><div class="${ui.skeleton}" style="height:120px"></div></div></div></section>`;
    applyWidgetEditorSettings(this);
    const root = this.firstElementChild as HTMLElement;
    // `?slug=` from current links; `?id=` (or /listing/<id>) from older ones.
    const listingId = (await queryParam('slug')) || await pageId('listing-detail');
    if (!listingId) { root.innerHTML = `<div class="${ui.card}" role="alert">${emptyState(t('detail.noneSelectedTitle'), th('detail.noneSelectedMessage'), 'tag', `<a class="${ui.btn} ${ui.primary}" href="${PAGES.browse}">${th('detail.browseCta')}</a>`)}</div>`; return; }

    let data: ListingResponse;
    try { data = await api<ListingResponse>(`/api/listings/${encodeURIComponent(listingId)}`); }
    catch (error) {
      root.innerHTML = `<div class="${ui.card}" role="alert">${emptyState(t('detail.unavailableTitle'), escapeHtml(errorMessage(error, t('detail.unavailable'))), 'tag', `<a class="${ui.btn} ${ui.primary}" href="${PAGES.browse}">${th('detail.browseCta')}</a>`)}</div>`;
      return;
    }
    const { listing, isOwner } = data;
    this.purchase = data.purchase ?? null;
    this.viewerId = data.viewerId;
    const [categories, saved] = await Promise.all([loadCategories(), loadSavedIds()]);
    this.saved = saved;
    const category = categories.find((item) => item.slug === listing.categoryId);
    const subcategory = listing.subcategoryId ? categories.find((item) => item.slug === listing.subcategoryId && item.parentSlug === listing.categoryId) : undefined;
    const images = [listing.coverImage, ...(listing.images ?? [])].filter((image, index, all): image is string => Boolean(image) && all.indexOf(image) === index);
    const available = listing.status === 'ACTIVE' && listing.stockQuantity !== 0;
    const where = listing.location || [listing.city, listing.country].filter(Boolean).join(', ');

    root.innerHTML = `<div class="${ui.inner}">
      <a class="${ui.backLink}" href="${PAGES.browse}" data-back>${icon('back')}<span data-editor-text="back">${th('common.backToMarketplace')}</span></a>
      <div class="${ui.detail}">
        <div class="${ui.stack}" style="gap:20px">
          <div class="${ui.gallery}">
            ${images.length ? `<img class="${ui.mainImage}" data-main src="${escapeHtml(images[0])}" alt="${escapeHtml(listing.title ?? t('detail.photo'))}"/>` : `<div class="${ui.mainImage}" style="display:grid;place-items:center;color:#94a3b8">${icon('image')} ${th('detail.noPhotos')}</div>`}
            ${images.length > 1 ? `<div class="${ui.thumbs}">${images.map((image, index) => `<button type="button" class="${ui.thumb}" data-thumb="${escapeHtml(image)}" aria-pressed="${index === 0}" aria-label="${th('common.photoNumber', { number: index + 1 })}"><img src="${escapeHtml(image)}" alt="" loading="lazy"/></button>`).join('')}</div>` : ''}
          </div>
          <div class="${ui.card} ${ui.pad} ${ui.stack}">
            <h2 class="${ui.sectionTitle}">${th('detail.details')}</h2>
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
            ${statusPill(listing) ? `<div class="${ui.row}">${statusPill(listing)}</div>` : ''}
            <div class="${ui.stackSm}">
              <h1 class="${ui.title}">${escapeHtml(listing.title ?? t('listing.untitled'))}</h1>
              <p class="${ui.price}">${escapeHtml(formatPrice(listing.price, listing.currency))}</p>
            </div>
            <div class="${ui.metaLine}"><span>${icon('clock')}${th('detail.listed', { time: timeAgo(listing._createdDate) })}</span>${where ? `<span>${icon('pin')}${escapeHtml(where)}</span>` : ''}</div>
            <hr class="${ui.divider}"/>
            ${isOwner ? this.ownerPanel(listing) : this.buyerPanel(listing, available)}
            <p class="${ui.status}" data-feedback role="status" aria-live="polite"></p>
          </div>
          <div class="${ui.card} ${ui.pad} ${ui.stack}" data-seller data-editor-section="profile">
            <span class="${ui.eyebrow}">${th('common.seller')}</span>
            <a class="${ui.sellerCard} ${ui.sellerLink}" href="${escapeHtml(sellerUrl(listing.sellerId ?? ''))}" data-nav>
              ${avatar(listing.sellerName ?? t('common.seller'), listing.sellerPhoto)}
              <span class="${ui.stackSm}" style="gap:2px;flex:1;min-width:0"><strong>${escapeHtml(listing.sellerName ?? t('common.seller'))}</strong><span class="${ui.muted}" data-seller-meta>${th('detail.viewSeller')}</span></span>
              ${icon('next')}
            </a>
          </div>
          ${isOwner ? '' : `<div class="${ui.trust}">${icon('shield')}<span>${th('detail.safety')}</span></div>`}
        </aside>
      </div>
      <div class="${ui.sectionHead}" data-similar-title hidden><h2 class="${ui.sectionTitle}">${th('detail.similar')}</h2></div>
      <div class="${ui.grid}" data-similar></div>
    </div>`;

    applyWidgetEditorSettings(this);
    this.bindCommon(listing);
    if (isOwner) this.bindOwner(listing); else this.bindBuyer(listing);
    void this.loadSellerSummary(listing.sellerId);
    void this.loadSimilar(listing);
  }

  private locationCard(listing: Listing, where: string): string {
    const coordinates = { latitude: listing.latitude, longitude: listing.longitude };
    if (!isValidCoordinates(coordinates)) return '';
    const area = loadSearchArea(), away = area ? formatDistance(distanceKm(area, coordinates)) : '';
    return `<div class="${ui.card} ${ui.pad} ${ui.stack}">
      <h2 class="${ui.sectionTitle}">${th('detail.location')}</h2>
      <iframe class="${ui.mapFrame}" title="${th('detail.mapTitle', { title: listing.title ?? t('detail.theItem') })}" src="${escapeHtml(mapEmbedUrl(coordinates.latitude, coordinates.longitude))}" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>
      <p class="${ui.muted}">${icon('pin')} ${escapeHtml(where || t('detail.approximateArea'))}${away ? ` · ${escapeHtml(away)}` : ''} · ${th('detail.mapNote', { link: { html: '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>' } })}</p>
    </div>`;
  }

  /** Buy with the marketplace's checkout: shown when the site owner connected Stripe and the item can be bought. */
  private buyPanel(listing: Listing): string {
    const purchase = this.purchase;
    if (!purchase?.enabled || listing.status !== 'ACTIVE' || (purchase.reason && purchase.reason !== 'RESERVED')) return '';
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
    const offer = purchase.offerPrice !== null ? `<div class="${ui.dialog}"><strong style="display:flex;align-items:center;gap:8px">${icon('tag')} ${th('detail.offerPrice', { price: formatPrice(purchase.offerPrice, listing.currency) })}</strong></div>` : '';
    return `<div class="${ui.stack}" style="gap:10px" data-buy>
        ${offer}
        ${shipping ? `<div class="${ui.metaLine}">${shipping}</div>` : ''}
        ${optionPicker}
        ${choice}
        ${quantity}
        ${purchase.inCart ? `<button type="button" class="${ui.btn} ${ui.small} ${ui.ghost}" data-view-cart>${icon('check')}${th('cart.inCart')} · ${th('cart.viewCart')}</button>` : ''}
        ${purchase.reason === 'RESERVED' ? `<p class="${ui.muted}">${th('cart.reservedNote')}</p>` : ''}
        <button type="button" class="${ui.btn} ${ui.primary} ${ui.block} ${ui.large}" data-add-cart>${icon('cart')}${th('cart.add')}</button>
      </div>
      <hr class="${ui.divider}"/>`;
  }

  private inCartPanel(): string {
    return `<div class="${ui.stack}" style="gap:10px" data-buy>
        <div class="${ui.dialog}"><strong style="display:flex;align-items:center;gap:8px">${icon('check')} ${th('cart.inCart')}</strong></div>
        <button type="button" class="${ui.btn} ${ui.primary} ${ui.block} ${ui.large}" data-view-cart>${icon('cart')}${th('cart.viewCart')}</button>
      </div>
      <hr class="${ui.divider}"/>`;
  }

  private buyerPanel(listing: Listing, available: boolean): string {
    const isSaved = this.saved.has(listing._id);
    const buy = available ? this.buyPanel(listing) : '';
    const away = this.purchase?.sellerAway
      ? `<div class="${ui.dialog}"><strong style="display:flex;align-items:center;gap:8px">${icon('calendar')} ${th('away.notice')}</strong>${this.purchase.awayMessage ? `<span class="${ui.muted}" style="white-space:pre-line">${escapeHtml(this.purchase.awayMessage)}</span>` : ''}</div>` : '';
    // Offers need the marketplace's checkout: an accepted price is paid there.
    const offers = available && this.purchase?.enabled && !this.purchase.sellerAway && (listing.price ?? 0) > 0 ? `<div data-offer-bar hidden></div>` : '';
    const messageBox = available ? `
      <div class="${ui.stack}" style="gap:10px">
        <strong style="display:flex;align-items:center;gap:8px">${icon('message')} ${th('detail.messageSeller')}</strong>
        <div class="${ui.row}" style="gap:6px">${QUICK_MESSAGES.map((key) => `<button type="button" class="${ui.chip}" style="font-size:.8em;padding:6px 11px;box-shadow:none" data-quick="${th(key)}">${th(key)}</button>`).join('')}</div>
        <textarea class="${ui.textarea}" data-message maxlength="2000" style="min-height:84px" aria-label="${th('detail.messageLabel')}">${th(QUICK_MESSAGES[0])}</textarea>
        <button type="button" class="${ui.btn} ${buy ? '' : ui.primary} ${ui.block} ${ui.large}" data-editor-section="actions" data-send>${icon('send')}<span data-editor-text="contact-seller">${th('detail.sendMessage')}</span></button>
      </div>` : `<div class="${ui.dialog}"><strong>${th(listing.status === 'SOLD' ? 'detail.sold' : 'detail.notAvailable')}</strong><span class="${ui.muted}">${th('detail.browseSimilar')}</span></div>`;
    return `${away}${buy}${offers}${messageBox}
      <div class="${ui.row}" style="gap:6px">
        <button type="button" class="${ui.btn} ${ui.small}" data-editor-section="actions" data-save aria-pressed="${isSaved}">${icon('heart')}<span data-save-label data-editor-text="save">${th(isSaved ? 'common.saved' : 'common.save')}</span></button>
        <button type="button" class="${ui.btn} ${ui.small}" data-share>${icon('share')}${th('common.share')}</button>
        <button type="button" class="${ui.btn} ${ui.small} ${ui.ghost}" data-editor-section="actions" data-report-toggle style="margin-inline-start:auto">${icon('flag')}<span data-editor-text="report">${th('common.report')}</span></button>
      </div>
      <form class="${ui.dialog}" data-report hidden>
        <strong>${th('detail.reportTitle')}</strong>
        <select class="${ui.select}" name="reason" required><option value="">${th('detail.chooseReason')}</option>${REPORT_REASONS.map((reason) => `<option value="${reason}">${th(`report.reason.${reason}`)}</option>`).join('')}</select>
        <textarea class="${ui.textarea}" name="description" maxlength="1000" placeholder="${th('detail.reportDetails')}" style="min-height:72px"></textarea>
        <div class="${ui.row}"><button type="submit" class="${ui.btn} ${ui.primary} ${ui.small}">${th('detail.submitReport')}</button><button type="button" class="${ui.btn} ${ui.small} ${ui.ghost}" data-report-cancel>${th('common.cancel')}</button></div>
      </form>`;
  }

  private ownerPanel(listing: Listing): string {
    const live = listing.status === 'ACTIVE';
    const note = listing.status === 'PENDING' ? th('detail.ownerReviewNote')
      : listing.status === 'REJECTED' ? (listing.rejectionReason ? th('detail.ownerRejectedReason', { reason: listing.rejectionReason }) : th('detail.ownerRejected')) : '';
    return `<div class="${ui.dialog}">
        <strong style="display:flex;align-items:center;gap:8px">${icon('tag')} ${th('detail.yourListing')}</strong>
        <span class="${ui.muted}">${th('inventory.stockCount', { count: stockQuantity(listing) })}</span>
        ${note ? `<p class="${ui.muted}">${note}</p>` : ''}
        <div class="${ui.metaLine}"><span>${icon('eye')}${th('stats.views', { count: listing.views ?? 0 })}</span><span>${icon('heart')}${th('stats.saves', { count: listing.favoriteCount ?? 0 })}</span><span>${icon('message')}${th('stats.chats', { count: listing.messageCount ?? 0 })}</span></div>
      </div>
      <div class="${ui.row}" style="gap:6px">
        ${live ? `<button type="button" class="${ui.btn} ${ui.primary}" data-action="MARK_SOLD">${icon('check')}${th('owner.markSold')}</button>` : ''}
        ${live && !listing.salePending ? `<button type="button" class="${ui.btn}" data-action="MARK_SALE_PENDING">${th('owner.markPending')}</button>` : ''}
        ${listing.status === 'SOLD' || listing.salePending ? `<button type="button" class="${ui.btn}" data-action="MARK_AVAILABLE">${th('owner.markAvailable')}</button>` : ''}
      </div>
      <div class="${ui.row}" style="gap:6px">
        <button type="button" class="${ui.btn} ${ui.small}" data-edit>${icon('edit')}${th('common.edit')}</button>
        <button type="button" class="${ui.btn} ${ui.small}" data-manage>${icon('grid')}${th('detail.allYourListings')}</button>
        <button type="button" class="${ui.btn} ${ui.small}" data-share>${icon('share')}${th('common.share')}</button>
      </div>`;
  }

  private bindCommon(listing: Listing) {
    this.$('[data-back]')?.addEventListener('click', (event) => { event.preventDefault(); go(PAGES.browse); });
    this.querySelectorAll<HTMLAnchorElement>('[data-nav]').forEach((link) => link.addEventListener('click', (event) => { event.preventDefault(); go(link.getAttribute('href') ?? PAGES.browse); }));
    const main = this.$('[data-main]') as HTMLImageElement | null;
    this.querySelectorAll<HTMLButtonElement>('[data-thumb]').forEach((thumb) => thumb.addEventListener('click', () => {
      if (main) main.src = thumb.dataset.thumb ?? '';
      this.querySelectorAll('[data-thumb]').forEach((other) => other.setAttribute('aria-pressed', String(other === thumb)));
    }));
    this.$('[data-share]')?.addEventListener('click', async () => {
      const url = await pageUrl(), title = listing.title ?? t('detail.shareTitle');
      try {
        if (navigator.share) await navigator.share({ title, text: t('detail.shareText', { title, price: formatPrice(listing.price, listing.currency) }), url });
        else { await navigator.clipboard.writeText(url); this.setStatus(t('detail.linkCopied'), 'success'); }
      } catch { /* the visitor closed the share sheet */ }
    });
  }

  private bindBuyer(listing: Listing) {
    this.bindBuy(listing);
    const textarea = this.$('[data-message]') as HTMLTextAreaElement | null;
    this.querySelectorAll<HTMLButtonElement>('[data-quick]').forEach((chip) => chip.addEventListener('click', () => { if (textarea) { textarea.value = chip.dataset.quick ?? ''; textarea.focus(); } }));
    this.$('[data-send]')?.addEventListener('click', async (event) => {
      const button = event.currentTarget as HTMLButtonElement, message = textarea?.value.trim() ?? '';
      if (!message) return this.setStatus(t('detail.writeFirst'), 'error');
      button.disabled = true;
      try {
        const data = await withSignIn(() => api<{ conversation: { _id: string } }>('/api/conversations', { method: 'POST', body: { listingId: listing._id, message } }));
        this.setStatus(t('detail.messageSent'), 'success');
        go(accountUrl('inbox', data.conversation._id));
      } catch (error) { this.setStatus(errorMessage(error, t('detail.messageFailed')), 'error'); button.disabled = false; }
    });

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
      const form = new FormData(reportForm);
      try {
        await withSignIn(() => api('/api/reports', { method: 'POST', body: { listingId: listing._id, reason: form.get('reason'), description: form.get('description') } }));
        reportForm.hidden = true; reportForm.reset();
        this.setStatus(t('detail.reportThanks'), 'success');
      } catch (error) { this.setStatus(errorMessage(error, t('detail.reportFailed')), 'error'); }
    });
  }

  private bindBuy(listing: Listing) {
    this.$('[data-view-cart]')?.addEventListener('click', () => go(accountUrl('cart')));
    this.mountOffers(listing);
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
        this.$('[data-view-cart]')?.addEventListener('click', () => go(accountUrl('cart')));
        this.setStatus(t('cart.added'), 'success');
      } catch (error) { this.setStatus(errorMessage(error, t('cart.addFailed')), 'error'); add.disabled = false; }
    });
  }

  /** The buyer's price offer on this listing; visitors get a button that asks them to sign in first. */
  private mountOffers(listing: Listing) {
    const host = this.$('[data-offer-bar]');
    if (!host) return;
    if (!this.viewerId) {
      host.hidden = false;
      host.innerHTML = `<button type="button" class="${ui.btn} ${ui.block}" data-offer-signin>${icon('tag')}${th('offer.make')}</button>`;
      host.querySelector('[data-offer-signin]')?.addEventListener('click', async () => { if (await promptSignIn()) void this.render(); });
      return;
    }
    void mountOfferBar(host, {
      query: { listingId: listing._id }, listingId: listing._id, currency: listing.currency ?? '', canOffer: true, otherName: listing.sellerName ?? '',
      setStatus: (message, tone) => this.setStatus(message, tone ?? ''),
      onBuy: () => { const add = this.$('[data-add-cart]'); add?.scrollIntoView({ behavior: 'smooth', block: 'center' }); add?.focus(); },
      onChange: (offer, cart) => { if (cart || offer.status === 'ACCEPTED') void this.render(); },
    });
  }

  private bindOwner(listing: Listing) {
    this.querySelectorAll<HTMLButtonElement>('[data-action]').forEach((button) => button.addEventListener('click', async () => {
      button.disabled = true;
      try { await api(`/api/listings/${encodeURIComponent(listing._id)}`, { method: 'PATCH', body: { action: button.dataset.action } }); await this.render(); }
      catch (error) { this.setStatus(errorMessage(error, t('error.updateListing')), 'error'); button.disabled = false; }
    }));
    this.$('[data-edit]')?.addEventListener('click', () => go(`${PAGES.sell}?edit=${encodeURIComponent(listing._id)}`));
    this.$('[data-manage]')?.addEventListener('click', () => go(accountUrl('selling')));
  }

  private async loadSellerSummary(sellerId?: string) {
    if (!sellerId) return;
    try {
      const { profile } = await api<SellerResponse>(`/api/sellers/${encodeURIComponent(sellerId)}`);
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

  private async loadSimilar(listing: Listing) {
    if (!listing.categoryId) return;
    try {
      const data = await api<{ listings: ListingSummary[] }>(`/api/listings?categoryId=${encodeURIComponent(listing.categoryId)}&exclude=${encodeURIComponent(listing._id)}&limit=8`);
      const grid = this.$('[data-similar]');
      if (!grid || !data.listings.length) return;
      (this.$('[data-similar-title]') as HTMLElement).hidden = false;
      grid.innerHTML = data.listings.map((item) => listingTile(item, { saved: this.saved.has(item._id) })).join('');
      bindTiles(grid, this.saved, (message) => this.setStatus(message, 'error'));
    } catch { /* similar items are optional */ }
  }
}

export default ListingDetailWidget;
