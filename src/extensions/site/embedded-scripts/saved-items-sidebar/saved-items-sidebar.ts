import { httpClient } from '@wix/essentials';

type Listing = {
  _id: string;
  slug?: string;
  title?: string;
  coverImage?: string;
  images?: string[];
  image?: string;
  currency?: string;
  price?: number;
  city?: string;
  country?: string;
};

const PAGE_SIZE = 12;
type SavedPage = { listings: Listing[]; hasMore: boolean; nextOffset: number };
type SavedItemsClient = { page(offset: number, limit: number): Promise<SavedPage>; remove(id: string): Promise<unknown> };
const widgetClient = () => (window as Window & { marketplaceSavedItems?: SavedItemsClient }).marketplaceSavedItems;

async function loadListings(offset: number): Promise<SavedPage> {
  const client = widgetClient();
  if (client?.page) return client.page(offset, PAGE_SIZE);
  const response = await httpClient.fetchWithAuth(`${favoritesExpandedUrl}&limit=${PAGE_SIZE}&offset=${offset}`);
  if (!response.ok) throw Object.assign(new Error('Saved items unavailable'), { status: response.status });
  const data = await response.json() as SavedPage;
  if (!Array.isArray(data.listings)) throw new Error('Missing saved listing details');
  return data;
}

const config = document.getElementById('marketplace-saved-items-config');
if (!config || config.dataset.enabled !== 'true') throw new Error('Saved items sidebar is disabled');

// Resolve against the app origin so Vite doesn't rewrite the API path as a script asset.
const appOrigin = new URL(import.meta.url).origin;
const favoritesUrl = new URL('/api/favorites', appOrigin).href;
const favoritesExpandedUrl = favoritesUrl + '?expand=1';
const favoritesCountUrl = favoritesUrl + '?expand=0';

async function initializeSavedItems() {
  if (document.getElementById('marketplace-saved-items-host')) return;

  const host = document.createElement('div');
  host.id = 'marketplace-saved-items-host';
  host.dir = document.documentElement.dir === 'rtl' ? 'rtl' : 'ltr';
  document.body.append(host);
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
    <style>
      :host { all: initial; }
      * { box-sizing: border-box; }
      .toggle {
        position: fixed; z-index: 2147483000; inset-inline-end: 20px; bottom: 20px;
        display: grid; place-items: center; width: 54px; height: 54px; padding: 0;
        border: 0; border-radius: 50%; background: #fff; color: #e11d48;
        box-shadow: 0 2px 6px #18181b14, 0 8px 24px #18181b26; cursor: pointer;
        transition: transform .18s ease, box-shadow .18s ease;
      }
      .toggle:hover { transform: translateY(-2px); box-shadow: 0 6px 22px #e11d4833; }
      .toggle:focus-visible { outline: 3px solid #be123c; outline-offset: 4px; }
      .toggle:active { transform: scale(.92); }
      .heart { fill: transparent; transition: fill .2s ease; }
      .toggle[data-saved="true"] .heart { fill: currentColor; }
      .count { position: absolute; inset-block-start: 2px; inset-inline-end: 2px; display: grid; place-items: center; min-width: 18px; height: 18px; padding: 0 4px; border: 2px solid #fff; border-radius: 999px; background: #e11d48; color: #fff; font: 700 10px/1 system-ui, sans-serif; }
      @media (prefers-reduced-motion: no-preference) {
        .toggle:is(:hover, :focus-visible) .heart { animation: heartbeat .55s ease-out; }
        @keyframes heartbeat {
          25% { transform: scale(1.24); }
          48% { transform: scale(.94); }
          72% { transform: scale(1.12); }
        }
      }
      .backdrop { position: fixed; z-index: 2147483001; inset: 0; background: #0006; opacity: 0; visibility: hidden; transition: opacity .2s, visibility .2s; }
      .backdrop[data-open="true"] { opacity: 1; visibility: visible; }
      .drawer { position: absolute; inset-block: 0; inset-inline-end: 0; display: flex; flex-direction: column; width: min(420px, calc(100vw - 24px)); background: #fff; color: #18181b; box-shadow: 0 0 32px #0002; transform: translateX(105%); transition: transform .22s ease; font: 14px/1.45 system-ui, sans-serif; }
      .backdrop[data-open="true"] .drawer { transform: translateX(0); }
      :host([dir="rtl"]) .drawer { transform: translateX(-105%); }
      :host([dir="rtl"]) .backdrop[data-open="true"] .drawer { transform: translateX(0); }
      .header { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 20px; border-bottom: 1px solid #e4e4e7; }
      .title { margin: 0; font-size: 18px; font-weight: 700; }
      .close { width: 36px; height: 36px; border: 0; border-radius: 8px; background: transparent; color: #52525b; font-size: 24px; cursor: pointer; }
      .close:hover { background: #f4f4f5; }
      .content { flex: 1; overflow: auto; padding: 16px; }
      .message { padding: 24px 12px; color: #71717a; text-align: center; }
      .item { display: grid; grid-template-columns: 76px minmax(0, 1fr) auto; align-items: center; gap: 12px; padding: 12px 0; border-bottom: 1px solid #f0f0f1; }
      .image { width: 76px; height: 68px; border-radius: 8px; background: #f4f4f5; object-fit: cover; }
      .skeleton span { display: block; background: #e4e4e7; }
      .skeleton .line { height: 12px; width: 85%; border-radius: 6px; }
      .skeleton .line + .line { width: 44%; height: 10px; margin-top: 10px; }
      .skeleton .action { width: 46px; height: 10px; margin: 8px; border-radius: 5px; }
      @media (prefers-reduced-motion: no-preference) {
        .skeleton span { animation: pulse 1.4s ease-in-out infinite; }
        @keyframes pulse { 50% { opacity: .45; } }
      }
      .info { min-width: 0; }
      .name { display: block; overflow: hidden; color: #18181b; font-weight: 600; text-decoration: none; text-overflow: ellipsis; white-space: nowrap; }
      .name:hover { text-decoration: underline; }
      .price { margin-top: 4px; color: #52525b; }
      .remove { border: 0; padding: 8px; background: transparent; color: #71717a; font-size: 12px; cursor: pointer; }
      .remove:hover { color: #be123c; }
      .signin { display: inline-block; margin-top: 12px; color: #18181b; font-weight: 600; }
      @media (max-width: 520px) { .toggle { inset-inline-end: 12px; bottom: 12px; } }
      @media (prefers-reduced-motion: reduce) { *, *::before, *::after { transition-duration: .01ms !important; } }
    </style>
    <button class="toggle" type="button" aria-label="Open saved items" aria-expanded="false">
      <svg class="heart" aria-hidden="true" width="27" height="27" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round">
        <path d="M12 21 3.7 12.8a5.8 5.8 0 0 1 8.3-8.1 5.8 5.8 0 0 1 8.3 8.1Z"/>
      </svg>
      <span class="count" aria-hidden="true">0</span>
    </button>
    <div class="backdrop" data-open="false" aria-hidden="true">
      <aside class="drawer" role="dialog" aria-modal="true" aria-label="Saved items">
        <header class="header"><h2 class="title">Saved items</h2><button type="button" class="close" aria-label="Close saved items">×</button></header>
        <div class="content"></div>
      </aside>
    </div>`;

  const toggle = root.querySelector<HTMLButtonElement>('.toggle')!;
  const backdrop = root.querySelector<HTMLDivElement>('.backdrop')!;
  const content = root.querySelector<HTMLDivElement>('.content')!;
  const heart = root.querySelector<SVGSVGElement>('.heart')!;
  const countBadge = root.querySelector<HTMLSpanElement>('.count')!;
  let savedCount = 0;
  function updateHeart(total: number, complete = true) {
    toggle.dataset.saved = String(total > 0);
    toggle.setAttribute('aria-label', complete ? 'Open saved items (' + total + ')' : 'Open saved items');
    countBadge.textContent = total > 99 ? '99+' : String(total);
    if (total > 0 && !savedCount && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      heart.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.3)' }, { transform: 'scale(.9)' }, { transform: 'scale(1)' }],
        { duration: 450, easing: 'ease-out' });
    }
    savedCount = total;
  }
  const close = root.querySelector<HTMLButtonElement>('.close')!;
  const skeletonRows = `
    <div class="item skeleton" aria-hidden="true">
      <span class="image"></span>
      <div class="info"><span class="line"></span><span class="line"></span></div>
      <span class="action"></span>
    </div>`.repeat(4);
  let loading = false;
  let requestId = 0;
  const escapeHtml = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character] ?? '');
  const listingHref = (listing: Listing) => '/listing-detail?' + (listing.slug ? 'slug=' + encodeURIComponent(listing.slug) : 'id=' + encodeURIComponent(listing._id));
  const showMessage = (text: string, signIn = false) => {
    content.innerHTML = `<p class="message">${escapeHtml(text)}${signIn ? ' <a class="signin" href="/my-marketplace?tab=saved">Sign in</a>' : ''}</p>`;
  };

  async function refreshSavedCount() {
    try {
      const response = await httpClient.fetchWithAuth(favoritesCountUrl);
      if (!response.ok) return;
      const data = await response.json() as { favorites?: unknown[] };
      if (Array.isArray(data.favorites)) updateHeart(data.favorites.length);
    } catch { /* Keep the last known count if the request is temporarily unavailable. */ }
  }

  let displayed: Listing[] = [];
  let nextOffset = 0;
  let hasMore = false;
  let retryAppend: boolean | null = null;

  function loadNearEnd() {
    if (backdrop.dataset.open !== 'true' || loading || !hasMore || retryAppend !== null) return;
    if (content.scrollHeight - content.scrollTop - content.clientHeight < 240) void refresh(true);
  }
  content.addEventListener('scroll', loadNearEnd, { passive: true });
  window.addEventListener('resize', loadNearEnd);

  function listingRows(items: Listing[]) {
    return items.map((listing) => {
      const title = escapeHtml(listing.title || 'Untitled listing');
      const image = listing.coverImage || listing.images?.[0] || listing.image;
      const place = [listing.city, listing.country].filter(Boolean).join(', ');
      const price = [listing.currency, listing.price].filter((part) => part != null && part !== '').join(' ');
      return `<article class="item">
        ${image ? `<img class="image" src="${escapeHtml(image)}" alt=""/>` : '<span class="image" aria-hidden="true"></span>'}
        <div class="info">
          <a class="name" href="${escapeHtml(listingHref(listing))}">${title}</a>
          <div class="price">${escapeHtml(price)}</div>
          ${place ? `<small>${escapeHtml(place)}</small>` : ''}
        </div>
        <button class="remove" type="button" data-remove="${escapeHtml(listing._id)}" aria-label="Remove ${title} from saved items">Remove</button>
      </article>`;
    }).join('');
  }

  function renderListings(items: Listing[]) {
    displayed = items;
    if (!items.length) { showMessage('You have no saved items yet. Tap a heart on a listing to save it.'); return; }
    content.innerHTML = listingRows(items);
  }

  async function refresh(append = false) {
    if (append && loading) return;
    retryAppend = null;
    content.querySelector('[data-page-error]')?.remove();
    content.querySelector('[data-loading]')?.remove();
    const id = ++requestId;
    loading = true;
    content.setAttribute('aria-busy', 'true');
    if (!content.querySelector('article')) content.innerHTML = '';
    if (append || !displayed.length) content.insertAdjacentHTML('beforeend', '<div data-loading>' + skeletonRows + '</div>');
    // Wix authentication can stall before fetch starts, so bound the whole operation.
    let timeout: number | undefined;
    try {
      const deadline = new Promise<never>((_, reject) => {
        timeout = window.setTimeout(() => reject(new Error('Saved items timed out')), 15000);
      });
      let offset = append ? nextOffset : 0;
      const seen = new Set(append ? displayed.map((item) => item._id) : []);
      // Skip batches containing only unavailable or already displayed listings.
      while (true) {
        const page = await Promise.race([loadListings(offset), deadline]);
        if (id !== requestId) return;
        if (page.hasMore && !(page.nextOffset > offset)) throw new Error('Invalid saved items page');
        offset = page.nextOffset;
        const items = page.listings.filter((item) => !seen.has(item._id));
        if (!items.length && page.hasMore) continue;
        nextOffset = offset;
        hasMore = page.hasMore;
        content.querySelector('[data-loading]')?.remove();
        if (append) {
          displayed.push(...items);
          content.insertAdjacentHTML('beforeend', listingRows(items));
          updateHeart(displayed.length, !hasMore);
        } else {
          renderListings(items);
        }
        break;
      }
    } catch (error) {
      if (id !== requestId) return;
      if ((error as { status?: number })?.status === 401) {
        hasMore = false;
        displayed = [];
        updateHeart(0);
        showMessage('Sign in to view your saved items.', true);
        return;
      }
      retryAppend = append;
      content.insertAdjacentHTML('beforeend', '<div class="message" data-page-error role="alert">Could not load saved items. <button class="remove" type="button" data-retry>Try again</button></div>');
    } finally {
      window.clearTimeout(timeout);
      if (id === requestId) {
        content.querySelector('[data-loading]')?.remove();
        loading = false;
        requestAnimationFrame(loadNearEnd);
        content.setAttribute('aria-busy', 'false');
      }
    }
  }

  function setOpen(open: boolean) {
    backdrop.dataset.open = String(open);
    backdrop.setAttribute('aria-hidden', String(!open));
    toggle.setAttribute('aria-expanded', String(open));
    if (open) {
      content.scrollTop = 0;
      if (!loading) void refresh();
      close.focus();
    }
    else toggle.focus();
  }

  toggle.addEventListener('click', () => setOpen(backdrop.dataset.open !== 'true'));
  close.addEventListener('click', () => setOpen(false));
  backdrop.addEventListener('click', (event) => { if (event.target === backdrop) setOpen(false); });
  root.addEventListener('keydown', (event) => { if (event instanceof KeyboardEvent && event.key === 'Escape' && backdrop.dataset.open === 'true') setOpen(false); });
  content.addEventListener('click', async (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (target.closest('[data-retry]')) { void refresh(retryAppend === true); return; }
    const button = target.closest<HTMLButtonElement>('[data-remove]');
    if (!button) return;
    button.disabled = true;
    try {
      const client = widgetClient();
      const listingId = button.dataset.remove!;
      if (client) {
        await client.remove(listingId); // The widget emits favorites-changed on success.
      } else {
        const response = await httpClient.fetchWithAuth(favoritesUrl, {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ listingId }),
        });
        if (!response.ok) throw new Error('Unable to remove saved item');
        window.dispatchEvent(new CustomEvent('marketplace:favorites-changed', { detail: { removedId: listingId } }));
      }
      window.dispatchEvent(new CustomEvent('marketplace:sidebar-removed', { detail: listingId }));
    } catch { button.disabled = false; }
  });
  if (!widgetClient()) window.addEventListener('marketplace:favorites-ready', () => { void refresh(); }, { once: true });
  window.addEventListener('marketplace:favorites-changed', (event) => {
    const change = (event as CustomEvent<{ listing?: Listing; removedId?: string }>).detail;
    const added = change?.listing;
    if (added?._id) renderListings([added, ...displayed.filter((item) => item._id !== added._id)]);
    else if (change?.removedId) {
      const remaining = displayed.filter((item) => item._id !== change.removedId);
      if (remaining.length < displayed.length && remaining.length && !loading && retryAppend === null) {
        nextOffset = Math.max(0, nextOffset - 1);
        renderListings(remaining);
        requestAnimationFrame(loadNearEnd);
        return;
      }
    }
    void refreshSavedCount();
    void refresh();
  });
  window.addEventListener('storage', (event) => {
    if (event.key === 'marketplace:favorites-changed') void refreshSavedCount();
  });
  void refreshSavedCount();
  void refresh();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => void initializeSavedItems(), { once: true });
else void initializeSavedItems();
