import ui from './marketplace-ui.module.css';
import { type ListingSummary, api, escapeHtml, formatDistance, formatPrice, go, listingImage, listingUrl, withSignIn, errorMessage } from './site-client';
import { observeListingImpressions, trackListingClick } from './listing-tracking';
import { icon } from './icons';
import { t, th } from './i18n';

const initial = (name: string) => escapeHtml((name.trim()[0] ?? '?').toUpperCase());

export function avatar(name: string, photo?: string, large = false): string {
  const className = `${ui.avatar} ${large ? ui.avatarLarge : ''}`;
  return photo ? `<img class="${className}" src="${escapeHtml(photo)}" alt=""/>` : `<span class="${className}" aria-hidden="true">${initial(name)}</span>`;
}

export function statusPill(listing: { status?: string; salePending?: boolean; stockQuantity?: number }): string {
  if (listing.status === 'SOLD') return `<span class="${ui.pill} ${ui.pillSold}">${th('pill.sold')}</span>`;
  if (listing.status === 'PENDING') return `<span class="${ui.pill} ${ui.pillPending}">${th('pill.inReview')}</span>`;
  if (listing.status === 'REJECTED') return `<span class="${ui.pill} ${ui.pillRejected}">${th('pill.notApproved')}</span>`;
  if (listing.status === 'ARCHIVED') return `<span class="${ui.pill}">${th('pill.hidden')}</span>`;
  if (listing.stockQuantity === 0) return `<span class="${ui.pill} ${ui.pillSold}">${th('inventory.outOfStock')}</span>`;
  if (listing.salePending) return `<span class="${ui.pill} ${ui.pillPending}">${th('pill.salePending')}</span>`;
  return '';
}

export function heartButton(id: string, saved: boolean): string {
  return `<button type="button" class="${ui.heart}" data-heart="${escapeHtml(id)}" aria-pressed="${saved ? 'true' : 'false'}" aria-label="${th(saved ? 'listing.removeFromSaved' : 'listing.save')}">${icon('heart')}</button>`;
}

export function listingTile(listing: ListingSummary, options: { saved?: boolean; showHeart?: boolean; promoted?: boolean } = {}): string {
  // A paid promotion is labelled so buyers can tell it from the regular results.
  const pill = statusPill(listing) || (options.promoted ? `<span class="${ui.pill} ${ui.pillPending}">${icon('sparkle')} ${th('listing.promoted')}</span>` : '');
  const meta = [listing.city, formatDistance(listing.distanceKm)].filter(Boolean).join(' · ');
  const heart = options.showHeart === false ? '' : heartButton(listing._id, Boolean(options.saved));
  const images = [listing.coverImage, ...(listing.images ?? [])].filter((image, index, all): image is string => Boolean(image) && all.indexOf(image) === index);
  return `<article class="${ui.tile}"${options.promoted ? ' data-promoted' : ''}>
    <a class="${ui.tileLink}" href="${escapeHtml(listingUrl(listing))}" data-open data-listing-id="${escapeHtml(listing._id)}">
      <span class="${ui.tileMedia}" data-carousel data-images="${escapeHtml(JSON.stringify(images))}" data-index="0">
        <img class="${ui.tileImage}" loading="lazy" src="${escapeHtml(images[0] ?? listingImage(listing))}" alt="${escapeHtml(listing.title ?? t('common.listing'))}"/>
        ${images.length > 1 ? `<button type="button" class="${ui.carouselPrev}" data-carousel-step="-1" aria-label="Previous photo">‹</button><button type="button" class="${ui.carouselNext}" data-carousel-step="1" aria-label="Next photo">›</button><span class="${ui.carouselCount}" data-carousel-count>1 / ${images.length}</span>` : ''}
        ${pill ? `<span class="${ui.tileBadge}">${pill}</span>` : ''}
      </span>
      <span class="${ui.tileBody}">
        <span class="${ui.tilePrice}">${escapeHtml(formatPrice(listing.price, listing.currency))}</span>
        <span class="${ui.tileTitle}">${escapeHtml(listing.title ?? t('listing.untitled'))}</span>
        ${meta ? `<span class="${ui.tileMeta}">${icon('pin')}<span>${escapeHtml(meta)}</span></span>` : ''}
      </span>
    </a>${heart}
  </article>`;
}

/** Placeholder tiles shown while a page of listings loads. */
export function skeletonTiles(count = 8): string {
  return Array.from({ length: count }, () => `<div class="${ui.tile} ${ui.tileSkeleton}" aria-hidden="true">
    <span class="${ui.tileMedia} ${ui.skeleton}"></span>
    <span class="${ui.tileBody}"><span class="${ui.skeleton} ${ui.skeletonLine}" style="width:40%;height:16px;margin:0"></span><span class="${ui.skeleton} ${ui.skeletonLine}" style="width:85%"></span><span class="${ui.skeleton} ${ui.skeletonLine}" style="width:55%"></span></span>
  </div>`).join('');
}

/** A friendly empty or error state with an icon. `title` is plain text; `message` is HTML (use `th`). */
export function emptyState(title: string, message = '', iconName: Parameters<typeof icon>[0] = 'search', action = ''): string {
  return `<div class="${ui.empty}"><span class="${ui.emptyIcon}">${icon(iconName)}</span><strong>${escapeHtml(title)}</strong>${message ? `<span>${message}</span>` : ''}${action}</div>`;
}

/** Keep mounted grids in sync when a listing is removed from the sidebar. */
export function onSidebarRemoval(root: HTMLElement, saved: () => Set<string>, removed?: (id: string) => void) {
  return (event: Event) => {
    const id = (event as CustomEvent<string>).detail;
    if (!saved().delete(id)) return;
    root.querySelectorAll(`[data-heart="${CSS.escape(id)}"]`).forEach((button) => {
      button.setAttribute('aria-pressed', 'false');
      button.setAttribute('aria-label', t('listing.save'));
    });
    removed?.(id);
  };
}

/**
 * Wires the tiles in `container`. Safe to call again after appending more tiles (infinite
 * scrolling): tiles that are already wired are skipped, so no click is handled twice.
 */
export function bindTiles(container: HTMLElement, saved: Set<string>, onError: (message: string) => void, onUnsave?: (id: string) => void): void {
  const unbound = <T extends Element>(selector: string) => [...container.querySelectorAll<T>(`${selector}:not([data-bound])`)].map((element) => {
    element.setAttribute('data-bound', '');
    return element;
  });
  const links = unbound<HTMLAnchorElement>('[data-open]');
  observeListingImpressions(links);
  links.forEach((link) => link.addEventListener('click', (event) => {
    event.preventDefault();
    trackListingClick(link.dataset.listingId ?? '');
    go(link.getAttribute('href') ?? '/');
  }));
  unbound<HTMLButtonElement>('[data-heart]').forEach((button) => button.addEventListener('click', async (event) => {
    event.preventDefault(); event.stopPropagation();
    const id = button.dataset.heart ?? '', wasSaved = saved.has(id);
    button.disabled = true;
    try {
      await withSignIn(() => api('/api/favorites', { method: wasSaved ? 'DELETE' : 'POST', body: { listingId: id } }));
      if (wasSaved) { saved.delete(id); onUnsave?.(id); } else saved.add(id);
      button.setAttribute('aria-pressed', String(!wasSaved));
      button.setAttribute('aria-label', t(wasSaved ? 'listing.save' : 'listing.removeFromSaved'));
    } catch (error) { onError(errorMessage(error, t('error.savedItems'))); }
    finally { button.disabled = false; }
  }));
  unbound<HTMLButtonElement>('[data-carousel-step]').forEach((button) => button.addEventListener('click', (event) => {
    event.preventDefault(); event.stopPropagation();
    const media = button.closest<HTMLElement>('[data-carousel]'); if (!media) return;
    const images = JSON.parse(media.dataset.images ?? '[]') as string[]; if (images.length < 2) return;
    const index = (Number(media.dataset.index ?? 0) + Number(button.dataset.carouselStep) + images.length) % images.length;
    media.dataset.index = String(index);
    const img = media.querySelector('img'); if (img) img.src = images[index];
    const count = media.querySelector('[data-carousel-count]'); if (count) count.textContent = `${index + 1} / ${images.length}`;
  }));
}

/** Saved listing ids for the signed-in member; empty for visitors. */
export async function loadSavedIds(): Promise<Set<string>> {
  try {
    const data = await api<{ favorites: { listingId?: string }[] }>('/api/favorites?expand=0');
    return new Set(data.favorites.map((item) => item.listingId ?? '').filter(Boolean));
  } catch { return new Set(); }
}
