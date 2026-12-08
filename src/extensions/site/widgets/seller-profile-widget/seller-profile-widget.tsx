import { location } from '@wix/site-location';
import ui from '../../../../lib/marketplace-ui.module.css';
import { applyWidgetEditorSettings, EDITOR_ATTRIBUTES, EDITOR_COPY_ATTRIBUTES } from '../../../../lib/widget-editor-settings';
import { PAGES, type ListingSummary, api, errorMessage, escapeHtml, go, pageId, routeLinksThroughWix, stars, timeAgo, withSignIn } from '../../../../lib/site-client';
import { avatar, bindTiles, listingTile, loadSavedIds } from '../../../../lib/listing-tile';

type Profile = {
  memberId: string; displayName: string; photo: string; bio: string; city: string; memberSince: string | null;
  ratingAverage: number | null; ratingCount: number; activeCount: number; soldCount: number;
};
const LISTINGS_PAGE_SIZE = 24;

type Review = { _id: string; reviewerId: string; reviewerName: string; rating: number; comment: string; createdAt: string };

/** Public seller page: who they are, how buyers rate them, and what they're selling. */
class SellerProfileWidget extends HTMLElement {
  static get observedAttributes() { return [...EDITOR_ATTRIBUTES, ...EDITOR_COPY_ATTRIBUTES]; }
  attributeChangedCallback() { applyWidgetEditorSettings(this); }

  connectedCallback() {
    routeLinksThroughWix(this);
    void this.render();
    void location.onChange(() => { if (this.isConnected) void this.render(); });
  }

  private $(selector: string) { return this.querySelector<HTMLElement>(selector); }

  private setStatus(message: string, tone: 'error' | 'success' | '' = '') {
    const status = this.$('[data-status]');
    if (status) { status.textContent = message; status.dataset.tone = tone; }
  }

  async render() {
    this.innerHTML = `<section class="${ui.root}" data-widget-root><div class="${ui.state}">Loading seller…</div></section>`;
    applyWidgetEditorSettings(this);
    const root = this.firstElementChild as HTMLElement;
    const sellerId = await pageId('seller');
    if (!sellerId) { root.innerHTML = `<div class="${ui.state}">This page needs a seller link. <a href="${PAGES.browse}">Browse the marketplace</a></div>`; return; }

    let profile: Profile, reviews: Review[], viewerId: string | undefined;
    try {
      const [sellerData, me] = await Promise.all([
        api<{ profile: Profile; reviews: Review[] }>(`/api/sellers/${encodeURIComponent(sellerId)}`),
        api<{ memberId?: string }>('/api/me').catch(() => ({ memberId: undefined })),
      ]);
      ({ profile, reviews } = sellerData); viewerId = me.memberId;
    } catch (error) {
      root.innerHTML = `<div class="${ui.state}" role="alert">${escapeHtml(errorMessage(error, 'Seller not found.'))} <a href="${PAGES.browse}">Browse the marketplace</a></div>`;
      return;
    }
    const isSelf = viewerId === sellerId, myReview = reviews.find((review) => review.reviewerId === viewerId);

    root.innerHTML = `
      <div class="${ui.row}" style="margin-bottom:12px"><a href="${PAGES.browse}" data-back data-editor-text="back">← Back to Marketplace</a></div>
      <div class="${ui.card} ${ui.pad} ${ui.sellerCard}" data-editor-section="profile" style="margin-bottom:16px">
        ${avatar(profile.displayName, profile.photo, true)}
        <div class="${ui.stack}" style="gap:4px">
          <h1 class="${ui.title}">${escapeHtml(profile.displayName)}</h1>
          <p>${profile.ratingCount ? `<span class="${ui.stars}">${stars(profile.ratingAverage)}</span> <strong>${profile.ratingAverage}</strong> <span class="${ui.muted}">(${profile.ratingCount} rating${profile.ratingCount === 1 ? '' : 's'})</span>` : `<span class="${ui.muted}">No ratings yet</span>`}</p>
          <p class="${ui.muted}">${[profile.city && `📍 ${escapeHtml(profile.city)}`, profile.memberSince && `Joined ${escapeHtml(new Date(profile.memberSince).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }))}`, `${profile.activeCount} active`, `${profile.soldCount} sold`].filter(Boolean).join(' · ')}</p>
          ${profile.bio ? `<p>${escapeHtml(profile.bio)}</p>` : ''}
        </div>
      </div>
      <p class="${ui.status}" data-status role="status" aria-live="polite"></p>
      <h2 class="${ui.sectionTitle}" data-editor-text="listings">Listings</h2>
      <div class="${ui.grid}" data-listings><div class="${ui.state}">Loading listings…</div></div>
      <div class="${ui.state}" data-more-wrap hidden><button type="button" class="${ui.btn}" data-more-listings>Show more listings</button></div>
      <h2 class="${ui.sectionTitle}" style="margin-top:28px !important" data-editor-text="reviews" data-editor-section="reviews">Ratings & reviews</h2>
      <div class="${ui.stack}" data-editor-section="reviews">
        ${isSelf ? '' : `<form class="${ui.card} ${ui.pad} ${ui.stack}" data-review-form>
          <strong>${myReview ? 'Update your rating' : `Rate ${escapeHtml(profile.displayName)}`}</strong>
          <div class="${ui.row}" role="radiogroup" aria-label="Rating">${[1, 2, 3, 4, 5].map((value) => `<button type="button" class="${ui.chip}" data-rating="${value}" role="radio" aria-checked="${myReview?.rating === value}" aria-pressed="${myReview?.rating === value}">${'★'.repeat(value)}</button>`).join('')}</div>
          <textarea class="${ui.textarea}" name="comment" maxlength="1000" placeholder="How was your experience buying from this seller?">${escapeHtml(myReview?.comment ?? '')}</textarea>
          <span class="${ui.hint}">You can rate sellers you've messaged about a listing.</span>
          <div><button type="submit" class="${ui.btn} ${ui.primary}">Submit rating</button></div>
        </form>`}
        ${reviews.length ? reviews.map((review) => `<div class="${ui.card} ${ui.pad}">
          <div class="${ui.spread}"><strong>${escapeHtml(review.reviewerName)}</strong><span class="${ui.muted}">${escapeHtml(timeAgo(review.createdAt))}</span></div>
          <div class="${ui.stars}">${stars(review.rating)}</div>
          ${review.comment ? `<p style="margin-top:6px">${escapeHtml(review.comment)}</p>` : ''}
        </div>`).join('') : `<div class="${ui.card} ${ui.state}">No reviews yet.</div>`}
      </div>`;

    applyWidgetEditorSettings(this);
    this.$('[data-back]')?.addEventListener('click', (event) => { event.preventDefault(); go(PAGES.browse); });
    this.bindReviewForm(sellerId, myReview?.rating ?? 0);
    await this.loadListings(sellerId, profile.activeCount); // Sold items are archived, so only active ones are listed.
  }

  private bindReviewForm(sellerId: string, initialRating: number) {
    const form = this.$('[data-review-form]') as HTMLFormElement | null;
    if (!form) return;
    let rating = initialRating;
    form.querySelectorAll<HTMLButtonElement>('[data-rating]').forEach((button) => button.addEventListener('click', () => {
      rating = Number(button.dataset.rating);
      form.querySelectorAll('[data-rating]').forEach((other) => { const selected = other === button; other.setAttribute('aria-pressed', String(selected)); other.setAttribute('aria-checked', String(selected)); });
    }));
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!rating) return this.setStatus('Choose a star rating first.', 'error');
      const comment = (form.elements.namedItem('comment') as HTMLTextAreaElement).value;
      try {
        await withSignIn(() => api('/api/reviews', { method: 'POST', body: { sellerId, rating, comment } }));
        await this.render();
        this.setStatus('Thanks for your rating!', 'success');
      } catch (error) { this.setStatus(errorMessage(error, 'Unable to save your rating.'), 'error'); }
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
      grid.innerHTML = data.listings.length ? '' : `<div class="${ui.state}">No listings right now.</div>`;
      this.appendListings(grid, data, total);
    } catch (error) { grid.innerHTML = `<div class="${ui.state}">${escapeHtml(errorMessage(error, 'Listings are unavailable.'))}</div>`; }
  }

  private async loadMoreListings(sellerId: string, total: number, request: number) {
    const grid = this.$('[data-listings]'), more = this.$('[data-more-listings]') as HTMLButtonElement | null;
    if (!grid || !more || more.disabled) return;
    more.disabled = true; more.textContent = 'Loading…';
    try {
      const data = await this.fetchListings(sellerId);
      if (request === this.listingRequest) this.appendListings(grid, data, total);
    } catch (error) {
      this.setStatus(errorMessage(error, 'Unable to load more listings.'), 'error');
      more.textContent = 'Try again';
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
    if (more) more.textContent = remaining > 0 ? `Show more listings (${remaining} more)` : 'Show more listings';
  }
}

export default SellerProfileWidget;
