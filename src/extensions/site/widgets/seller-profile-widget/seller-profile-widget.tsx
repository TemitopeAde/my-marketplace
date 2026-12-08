import { location } from '@wix/site-location';
import ui from '../../../../lib/marketplace-ui.module.css';
import { PAGES, type ListingSummary, api, errorMessage, escapeHtml, go, pageId, stars, timeAgo, withSignIn } from '../../../../lib/site-client';
import { avatar, bindTiles, listingTile, loadSavedIds } from '../../../../lib/listing-tile';

type Profile = {
  memberId: string; displayName: string; photo: string; bio: string; city: string; memberSince: string | null;
  ratingAverage: number | null; ratingCount: number; activeCount: number; soldCount: number;
};
type Review = { _id: string; reviewerId: string; reviewerName: string; rating: number; comment: string; createdAt: string };

/** Public seller page: who they are, how buyers rate them, and what they're selling. */
class SellerProfileWidget extends HTMLElement {
  connectedCallback() {
    void this.render();
    void location.onChange(() => { if (this.isConnected) void this.render(); });
  }

  private $(selector: string) { return this.querySelector<HTMLElement>(selector); }

  private setStatus(message: string, tone: 'error' | 'success' | '' = '') {
    const status = this.$('[data-status]');
    if (status) { status.textContent = message; status.dataset.tone = tone; }
  }

  async render() {
    this.innerHTML = `<section class="${ui.root}"><div class="${ui.state}">Loading seller…</div></section>`;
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
      <div class="${ui.row}" style="margin-bottom:12px"><a href="${PAGES.browse}" data-back>← Back to Marketplace</a></div>
      <div class="${ui.card} ${ui.pad} ${ui.sellerCard}" style="margin-bottom:16px">
        ${avatar(profile.displayName, profile.photo, true)}
        <div class="${ui.stack}" style="gap:4px">
          <h1 class="${ui.title}">${escapeHtml(profile.displayName)}</h1>
          <p>${profile.ratingCount ? `<span class="${ui.stars}">${stars(profile.ratingAverage)}</span> <strong>${profile.ratingAverage}</strong> <span class="${ui.muted}">(${profile.ratingCount} rating${profile.ratingCount === 1 ? '' : 's'})</span>` : `<span class="${ui.muted}">No ratings yet</span>`}</p>
          <p class="${ui.muted}">${[profile.city && `📍 ${escapeHtml(profile.city)}`, profile.memberSince && `Joined ${escapeHtml(new Date(profile.memberSince).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }))}`, `${profile.activeCount} active`, `${profile.soldCount} sold`].filter(Boolean).join(' · ')}</p>
          ${profile.bio ? `<p>${escapeHtml(profile.bio)}</p>` : ''}
        </div>
      </div>
      <p class="${ui.status}" data-status role="status" aria-live="polite"></p>
      <h2 class="${ui.sectionTitle}">Listings</h2>
      <div class="${ui.grid}" data-listings><div class="${ui.state}">Loading listings…</div></div>
      <h2 class="${ui.sectionTitle}" style="margin-top:28px !important">Ratings & reviews</h2>
      <div class="${ui.stack}">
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

    this.$('[data-back]')?.addEventListener('click', (event) => { event.preventDefault(); go(PAGES.browse); });
    this.bindReviewForm(sellerId, myReview?.rating ?? 0);
    await this.loadListings(sellerId);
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

  private async loadListings(sellerId: string) {
    const grid = this.$('[data-listings]');
    if (!grid) return;
    try {
      const [data, saved] = await Promise.all([api<{ listings: ListingSummary[] }>(`/api/listings?seller=${encodeURIComponent(sellerId)}&limit=48`), loadSavedIds()]);
      // Available items first, sold ones after.
      const listings = [...data.listings].sort((a, b) => Number(a.status === 'SOLD') - Number(b.status === 'SOLD'));
      grid.innerHTML = listings.length ? listings.map((item) => listingTile(item, { saved: saved.has(item._id) })).join('') : `<div class="${ui.state}">No listings right now.</div>`;
      bindTiles(grid, saved, (message) => this.setStatus(message, 'error'));
    } catch (error) { grid.innerHTML = `<div class="${ui.state}">${escapeHtml(errorMessage(error, 'Listings are unavailable.'))}</div>`; }
  }
}

export default SellerProfileWidget;
