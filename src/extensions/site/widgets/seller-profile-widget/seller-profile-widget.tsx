import { location } from '@wix/site-location';
import ui from '../../../../lib/marketplace-ui.module.css';
import { applyWidgetEditorSettings, EDITOR_ATTRIBUTES, EDITOR_COPY_ATTRIBUTES } from '../../../../lib/widget-editor-settings';
import { PAGES, type ListingSummary, api, errorMessage, escapeHtml, go, pageId, routeLinksThroughWix, stars, timeAgo, withSignIn } from '../../../../lib/site-client';
import { avatar, bindTiles, onSidebarRemoval, emptyState, listingTile, loadSavedIds, skeletonTiles } from '../../../../lib/listing-tile';
import { icon } from '../../../../lib/icons';
import { formatDate, formatNumber, t, th } from '../../../../lib/i18n';
import { loadSiteLanguage } from '../../../../lib/i18n/site';

type Profile = {
  memberId: string; displayName: string; photo: string; bio: string; city: string; memberSince: string | null;
  ratingAverage: number | null; ratingCount: number; activeCount: number; soldCount: number;
};
const LISTINGS_PAGE_SIZE = 24;

type Review = { _id: string; reviewerId: string; reviewerName: string; rating: number; comment: string; createdAt: string; verified?: boolean; reply?: string; repliedAt?: string | null };
/** Whether the signed-in member may review, and the rule: buyers with a paid order, or members who messaged the seller. */
type Viewer = { canReview: boolean; isSeller: boolean } | null;
const REPLY_MAX = 1000;

/** Public seller page: who they are, how buyers rate them, and what they're selling. */
class SellerProfileWidget extends HTMLElement {
  static get observedAttributes() { return [...EDITOR_ATTRIBUTES, ...EDITOR_COPY_ATTRIBUTES]; }
  attributeChangedCallback() { applyWidgetEditorSettings(this); }

  disconnectedCallback() { window.removeEventListener('marketplace:sidebar-removed', this.sidebarRemoval); }

  private readonly sidebarRemoval = onSidebarRemoval(this, () => this.savedIds);
  /** Bumped by every render, so a slower earlier one (another seller) never paints over a newer one. */
  private renderToken = 0;
  /** `location.onChange` has no unsubscribe: subscribe once per element, however often it is re-attached. */
  private watchingLocation = false;

  connectedCallback() {
    window.addEventListener('marketplace:sidebar-removed', this.sidebarRemoval);
    routeLinksThroughWix(this);
    void this.render();
    if (!this.watchingLocation) {
      this.watchingLocation = true;
      void location.onChange(() => { if (this.isConnected) void this.render(); });
    }
  }

  private $(selector: string) { return this.querySelector<HTMLElement>(selector); }

  private setStatus(message: string, tone: 'error' | 'success' | '' = '') {
    const status = this.$('[data-status]');
    if (status) { status.textContent = message; status.dataset.tone = tone; }
  }

  async render() {
    const token = ++this.renderToken;
    const current = () => token === this.renderToken;
    await loadSiteLanguage();
    if (!current()) return;
    this.innerHTML = `<section class="${ui.mpRoot}" data-widget-root><div class="${ui.inner}"><div class="${ui.card} ${ui.profile}" aria-busy="true"><div class="${ui.skeleton}" style="height:120px;border-radius:0"></div><div class="${ui.pad} ${ui.stack}"><div class="${ui.skeleton}" style="height:26px;width:40%"></div><div class="${ui.skeleton}" style="height:14px;width:60%"></div></div></div></div></section>`;
    applyWidgetEditorSettings(this);
    const root = this.firstElementChild as HTMLElement;
    const sellerId = await pageId('seller');
    if (!current()) return;
    if (!sellerId) { root.innerHTML = `<div class="${ui.card}">${emptyState(t('seller.noneSelectedTitle'), th('seller.noneSelectedMessage'), 'user', `<a class="${ui.btn} ${ui.primary}" href="${PAGES.browse}">${th('detail.browseCta')}</a>`)}</div>`; return; }

    let profile: Profile, reviews: Review[], viewerId: string | undefined, viewer: Viewer = null;
    try {
      const [sellerData, me] = await Promise.all([
        api<{ profile: Profile; reviews: Review[]; viewer?: Viewer }>(`/api/sellers/${encodeURIComponent(sellerId)}`),
        api<{ memberId?: string }>('/api/me').catch(() => ({ memberId: undefined })),
      ]);
      if (!current()) return;
      ({ profile, reviews } = sellerData); viewerId = me.memberId; viewer = sellerData.viewer ?? null;
      profile = { ...profile, displayName: profile.displayName || t('common.marketplaceMember') };
    } catch (error) {
      if (!current()) return;
      root.innerHTML = `<div class="${ui.card}" role="alert">${emptyState(t('seller.notFoundTitle'), escapeHtml(errorMessage(error, t('seller.notFound'))), 'user', `<a class="${ui.btn} ${ui.primary}" href="${PAGES.browse}">${th('detail.browseCta')}</a>`)}</div>`;
      return;
    }
    const isSelf = viewerId === sellerId, myReview = reviews.find((review) => review.reviewerId === viewerId);
    // Signed-in members who can't review yet see why instead of a form that would be refused.
    const blocked = Boolean(viewerId && viewer && !viewer.canReview && !myReview);
    const rateHint = th('seller.rateHintPurchase');

    const joined = formatDate(profile.memberSince, { month: 'short', year: 'numeric' }) || '—';
    const rating = formatNumber(profile.ratingAverage ?? 0, { maximumFractionDigits: 1 });
    root.innerHTML = `<div class="${ui.inner}">
      <a class="${ui.backLink}" href="${PAGES.browse}" data-back>${icon('back')}<span data-editor-text="back">${th('common.backToMarketplace')}</span></a>
      <div class="${ui.card} ${ui.profile}" data-editor-section="profile">
        <div class="${ui.profileBanner}"></div>
        <div class="${ui.profileBody}">
          ${avatar(profile.displayName, profile.photo, true)}
          <div class="${ui.profileInfo}">
            <h1 class="${ui.title}">${escapeHtml(profile.displayName)}</h1>
            <div class="${ui.metaLine}">
              ${profile.ratingCount ? `<span><span class="${ui.stars}">${stars(profile.ratingAverage)}</span><strong style="color:var(--mp-text)">${rating}</strong> ${th('seller.ratingCount', { count: profile.ratingCount })}</span>` : `<span>${icon('star')}${th('seller.noRatings')}</span>`}
              ${profile.city ? `<span>${icon('pin')}${escapeHtml(profile.city)}</span>` : ''}
            </div>
            ${profile.bio ? `<p data-bio style="max-width:640px">${escapeHtml(profile.bio)}</p>` : ''}
          </div>
        </div>
        <div class="${ui.statStrip}">
          <div><span class="${ui.muted}">${th('seller.rating')}</span><strong>${profile.ratingCount ? `${rating} ★` : '—'}</strong></div>
          <div><span class="${ui.muted}"><span data-editor-text="active-listings">${th('seller.activeListings')}</span></span><strong>${formatNumber(profile.activeCount)}</strong></div>
          <div><span class="${ui.muted}"><span data-editor-text="items-sold">${th('seller.itemsSold')}</span></span><strong>${formatNumber(profile.soldCount)}</strong></div>
          <div><span class="${ui.muted}"><span data-editor-text="member-since">${th('seller.memberSince')}</span></span><strong>${escapeHtml(joined)}</strong></div>
        </div>
      </div>
      <p class="${ui.status}" data-status role="status" aria-live="polite" style="margin-top:12px"></p>
      <div class="${ui.sectionHead}"><h2 class="${ui.sectionTitle}" data-editor-text="listings">${th('seller.listings')}</h2></div>
      <div class="${ui.grid}" data-listings>${skeletonTiles(4)}</div>
      <div class="${ui.state}" data-more-wrap hidden><button type="button" class="${ui.btn}" data-more-listings>${th('seller.showMore')}</button></div>
      <div class="${ui.sectionHead}" data-editor-section="reviews"><h2 class="${ui.sectionTitle}" data-editor-text="reviews">${th('seller.reviews')}</h2></div>
      <div class="${ui.stack}" data-editor-section="reviews">
        ${isSelf ? '' : blocked ? `<div data-review-blocked class="${ui.card} ${ui.pad} ${ui.stackSm}"><strong>${th('seller.rate', { name: profile.displayName })}</strong><span class="${ui.hint}">${rateHint}</span></div>` : `<form class="${ui.card} ${ui.pad} ${ui.stack}" data-review-form>
          <div class="${ui.stackSm}"><strong>${myReview ? th('seller.updateRating') : th('seller.rate', { name: profile.displayName })}</strong><span class="${ui.hint}">${rateHint}</span></div>
          <div class="${ui.ratingPicker}" role="radiogroup" aria-label="${th('seller.rating')}">${[1, 2, 3, 4, 5].map((value) => `<button type="button" class="${ui.ratingStar}" data-rating="${value}" role="radio" aria-checked="${myReview?.rating === value}" aria-label="${th('seller.stars', { count: value })}" data-on="${(myReview?.rating ?? 0) >= value}">${icon('star')}</button>`).join('')}</div>
          <textarea class="${ui.textarea}" name="comment" maxlength="1000" placeholder="${th('seller.reviewPlaceholder')}">${escapeHtml(myReview?.comment ?? '')}</textarea>
          <div><button type="submit" class="${ui.btn} ${ui.primary}"><span data-editor-text="submit-rating">${th('seller.submitRating')}</span></button></div>
        </form>`}
        ${reviews.length ? `<div class="${ui.card}">${reviews.map((review) => `<div class="${ui.pad} ${ui.review}" style="border-bottom:1px solid var(--mp-border)">
          <div class="${ui.reviewHead}">${avatar(review.reviewerName)}<div class="${ui.stackSm}" style="gap:0;flex:1"><strong>${escapeHtml(review.reviewerName)}</strong><span class="${ui.muted}">${escapeHtml(timeAgo(review.createdAt))}${review.verified ? ` · <span style="color:var(--mp-success, inherit)">${icon('check')} ${th('seller.verifiedPurchase')}</span>` : ''}</span></div><span class="${ui.stars}">${stars(review.rating)}</span></div>
          ${review.comment ? `<p>${escapeHtml(review.comment)}</p>` : ''}
          ${review.reply ? `<div class="${ui.dialog}" data-reply-text style="margin-top:8px"><strong style="font-size:.9em">${th('seller.replyFrom', { name: profile.displayName })}</strong><span style="white-space:pre-line">${escapeHtml(review.reply)}</span></div>` : ''}
          ${isSelf ? `<button type="button" class="${ui.btn} ${ui.small} ${ui.ghost}" data-reply-open="${escapeHtml(review._id)}" style="margin-top:6px">${icon('message')}${th(review.reply ? 'seller.editReply' : 'seller.reply')}</button>
            <form class="${ui.stackSm}" data-reply-form="${escapeHtml(review._id)}" hidden style="margin-top:6px">
              <textarea class="${ui.textarea}" name="reply" maxlength="${REPLY_MAX}" placeholder="${th('seller.replyPlaceholder')}">${escapeHtml(review.reply ?? '')}</textarea>
              <div class="${ui.row}"><button type="submit" class="${ui.btn} ${ui.small} ${ui.primary}">${th('common.save')}</button><button type="button" class="${ui.btn} ${ui.small} ${ui.ghost}" data-reply-cancel>${th('common.cancel')}</button></div>
            </form>` : ''}
        </div>`).join('')}</div>` : `<div class="${ui.card}">${emptyState(t('seller.noReviewsTitle'), th('seller.noReviewsMessage'), 'star')}</div>`}
      </div>
    </div>`;

    applyWidgetEditorSettings(this);
    this.$('[data-back]')?.addEventListener('click', (event) => { event.preventDefault(); go(PAGES.browse); });
    this.bindReviewForm(sellerId, myReview?.rating ?? 0);
    this.bindReplies();
    await this.loadListings(sellerId, profile.activeCount); // Sold items are archived, so only active ones are listed.
  }

  private bindReviewForm(sellerId: string, initialRating: number) {
    const form = this.$('[data-review-form]') as HTMLFormElement | null;
    if (!form) return;
    let rating = initialRating;
    form.querySelectorAll<HTMLButtonElement>('[data-rating]').forEach((button) => button.addEventListener('click', () => {
      rating = Number(button.dataset.rating);
      form.querySelectorAll<HTMLElement>('[data-rating]').forEach((other) => { other.setAttribute('aria-checked', String(other === button)); other.dataset.on = String(Number(other.dataset.rating) <= rating); });
    }));
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!rating) return this.setStatus(t('seller.chooseRating'), 'error');
      const button = form.querySelector<HTMLButtonElement>('button[type="submit"]');
      if (button?.disabled) return;
      const comment = (form.elements.namedItem('comment') as HTMLTextAreaElement).value;
      if (button) button.disabled = true;
      try {
        await withSignIn(() => api('/api/reviews', { method: 'POST', body: { sellerId, rating, comment } }));
        await this.render();
        this.setStatus(t('seller.ratingThanks'), 'success');
      } catch (error) {
        this.setStatus(errorMessage(error, t('seller.ratingFailed')), 'error');
        if (button) button.disabled = false;
      }
    });
  }

  /** The seller answers reviews on their own profile. An empty reply removes it. */
  private bindReplies() {
    this.querySelectorAll<HTMLButtonElement>('[data-reply-open]').forEach((button) => button.addEventListener('click', () => {
      const form = this.querySelector<HTMLFormElement>(`[data-reply-form="${CSS.escape(button.dataset.replyOpen ?? '')}"]`);
      if (form) { form.hidden = false; button.hidden = true; form.querySelector('textarea')?.focus(); }
    }));
    this.querySelectorAll<HTMLFormElement>('[data-reply-form]').forEach((form) => {
      form.querySelector('[data-reply-cancel]')?.addEventListener('click', () => {
        form.hidden = true;
        const open = this.querySelector<HTMLElement>(`[data-reply-open="${CSS.escape(form.dataset.replyForm ?? '')}"]`);
        if (open) open.hidden = false;
      });
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const button = form.querySelector('button[type="submit"]') as HTMLButtonElement;
        button.disabled = true;
        try {
          await api('/api/reviews', { method: 'PATCH', body: { reviewId: form.dataset.replyForm, reply: (form.elements.namedItem('reply') as HTMLTextAreaElement).value } });
          await this.render();
          this.setStatus(t('seller.replySaved'), 'success');
        } catch (error) { this.setStatus(errorMessage(error, t('seller.replyFailed')), 'error'); button.disabled = false; }
      });
    });
  }

  /*
   * Listings load a page at a time behind a "Show more" button rather than on scroll: the reviews
   * follow the grid, and an endlessly growing grid would push them out of reach.
   */
  private listingOffset = 0;
  private listingRequest = 0;
  private savedIds = new Set<string>();

  private async loadListings(sellerId: string, total: number) {
    const grid = this.$('[data-listings]');
    if (!grid) return;
    const request = ++this.listingRequest;
    this.listingOffset = 0;
    const more = this.$('[data-more-listings]') as HTMLButtonElement | null;
    more?.addEventListener('click', () => void this.loadMoreListings(sellerId, total, request));
    try {
      const [data, saved] = await Promise.all([this.fetchListings(sellerId), loadSavedIds()]);
      if (request !== this.listingRequest) return;
      this.savedIds = saved;
      grid.innerHTML = '';
      if (!data.listings.length) grid.insertAdjacentHTML('afterend', `<div class="${ui.card}" data-no-listings>${emptyState(t('seller.noListingsTitle'), th('seller.noListingsMessage'), 'tag')}</div>`);
      this.appendListings(grid, data, total);
    } catch (error) { grid.innerHTML = ''; grid.insertAdjacentHTML('afterend', `<div class="${ui.card}">${emptyState(t('seller.listingsUnavailable'), escapeHtml(errorMessage(error, t('error.tryLater'))), 'tag')}</div>`); }
  }

  private async loadMoreListings(sellerId: string, total: number, request: number) {
    const grid = this.$('[data-listings]'), more = this.$('[data-more-listings]') as HTMLButtonElement | null;
    if (!grid || !more || more.disabled) return;
    more.disabled = true; more.textContent = t('common.loading');
    try {
      const data = await this.fetchListings(sellerId);
      if (request === this.listingRequest) this.appendListings(grid, data, total);
    } catch (error) {
      this.setStatus(errorMessage(error, t('error.loadMoreListings')), 'error');
      more.textContent = t('common.tryAgain');
    } finally { more.disabled = false; }
  }

  private fetchListings(sellerId: string) {
    const params = new URLSearchParams({ seller: sellerId, limit: String(LISTINGS_PAGE_SIZE), offset: String(this.listingOffset) });
    return api<{ listings: ListingSummary[]; hasMore: boolean; nextOffset: number }>(`/api/listings?${params}`);
  }

  private appendListings(grid: HTMLElement, data: { listings: ListingSummary[]; hasMore: boolean; nextOffset: number }, total: number) {
    grid.insertAdjacentHTML('beforeend', data.listings.map((item) => listingTile(item, { saved: this.savedIds.has(item._id) })).join(''));
    bindTiles(grid, this.savedIds, (message) => this.setStatus(message, 'error'));
    this.listingOffset = data.nextOffset;
    const wrap = this.$('[data-more-wrap]'), more = this.$('[data-more-listings]');
    const remaining = Math.max(0, total - this.listingOffset);
    if (wrap) wrap.hidden = !data.hasMore;
    if (more) more.textContent = remaining > 0 ? t('seller.showMoreCount', { count: remaining }) : t('seller.showMore');
  }
}

export default SellerProfileWidget;
