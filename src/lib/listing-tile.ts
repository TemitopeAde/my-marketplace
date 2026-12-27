import ui from './marketplace-ui.module.css';
import { type ListingSummary, api, escapeHtml, formatDistance, formatPrice, go, listingImage, listingUrl, withSignIn, errorMessage } from './site-client';
import { openCartSidebar } from './cart-sidebar';
import { observeListingImpressions, trackListingClick } from './listing-tracking';
import { listingOptions } from './inventory';
import { icon } from './icons';
import { t, th } from './i18n';
import type { CartResponse } from './commerce';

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

/** Why a card has no Add to cart button at all: the listing isn't live (its status pill says so). For the console. */
function cartSkipReason(listing: ListingSummary): string | null {
  if (listing.status !== 'ACTIVE') return `status is ${listing.status ?? 'missing'}`;
  if (listing.salePending) return 'sale pending';
  if (listing.stockQuantity === 0) return 'out of stock';
  return null;
}

/** Why a live listing can't be bought online whatever the checkout: no price or no currency. For the console. */
function notForSaleReason(listing: ListingSummary): string | null {
  if (!((listing.price ?? 0) > 0)) return 'no price';
  if (!listing.currency) return 'no currency';
  return null;
}

/**
 * The card's Add to cart button, on every live listing. It starts disabled: `bindTiles` turns it
 * on once it knows the marketplace takes payments and the listing has a price and currency, keeps
 * it disabled with the reason otherwise (Stripe not connected yet, or not for sale online), and
 * removes it from the viewer's own listings. The server still has the final say (seller payouts,
 * away mode, units on hold). A listing with options opens its page, where the buyer picks one.
 */
function cartButton(listing: ListingSummary): string {
  const choose = Boolean(listingOptions(listing)), label = th(choose ? 'cart.chooseOptions' : 'cart.add');
  const notForSale = notForSaleReason(listing);
  return `<button type="button" class="${ui.tileCart}" data-add-cart="${escapeHtml(listing._id)}" data-seller="${escapeHtml(listing.sellerId ?? '')}"${choose ? ` data-choose="${escapeHtml(listingUrl(listing))}"` : ''}${notForSale ? ` data-not-for-sale="${escapeHtml(notForSale)}"` : ''} aria-disabled="true">${icon('cart')}<span data-cart-label>${label}</span></button>`;
}

export function listingTile(listing: ListingSummary, options: { saved?: boolean; showHeart?: boolean; promoted?: boolean } = {}): string {
  // A paid promotion is labelled so buyers can tell it from the regular results.
  const pill = statusPill(listing) || (options.promoted ? `<span class="${ui.pill} ${ui.pillPending}">${icon('sparkle')} ${th('listing.promoted')}</span>` : '');
  const meta = [listing.city, formatDistance(listing.distanceKm)].filter(Boolean).join(' · ');
  const heart = options.showHeart === false ? '' : heartButton(listing._id, Boolean(options.saved));
  const images = [listing.coverImage, ...(listing.images ?? [])].filter((image, index, all): image is string => Boolean(image) && all.indexOf(image) === index);
  // `data-cart` makes room in the card text for the button; `data-cart-skip` says why there is none.
  const skip = cartSkipReason(listing);
  return `<article class="${ui.tile}"${options.promoted ? ' data-promoted' : ''}${skip ? ` data-cart-skip="${escapeHtml(skip)}"` : ' data-cart'}>
    <div class="${ui.tileMedia}" data-carousel data-images="${escapeHtml(JSON.stringify(images))}" data-index="0">
        <img class="${ui.tileImage}" loading="lazy" src="${escapeHtml(images[0] ?? listingImage(listing))}" alt="${escapeHtml(listing.title ?? t('common.listing'))}"/>
        ${images.length > 1 ? `<button type="button" class="${ui.carouselPrev}" data-carousel-step="-1" aria-label="${th('common.previousPhoto')}">‹</button><button type="button" class="${ui.carouselNext}" data-carousel-step="1" aria-label="${th('common.nextPhoto')}">›</button><span class="${ui.carouselCount}" data-carousel-count>1 / ${images.length}</span>` : ''}
        ${pill ? `<span class="${ui.tileBadge}">${pill}</span>` : ''}
      </div>
      <a class="${ui.tileLink}" href="${escapeHtml(listingUrl(listing))}" data-open data-listing-id="${escapeHtml(listing._id)}">
      <span class="${ui.tileBody}">
        <span class="${ui.tilePrice}">${escapeHtml(formatPrice(listing.price, listing.currency))}</span>
        <span class="${ui.tileTitle}">${escapeHtml(listing.title ?? t('listing.untitled'))}</span>
        ${meta ? `<span class="${ui.tileMeta}">${icon('pin')}<span>${escapeHtml(meta)}</span></span>` : ''}
      </span>
    </a>${heart}${skip ? '' : cartButton(listing)}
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
  // The photo sits outside the card's link, so a click anywhere else on the card (not on one of
  // its own buttons or links) opens the listing too, through the same link and its click tracking.
  links.forEach((link) => link.closest('article')?.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0) return;
    const target = event.target as Element | null;
    if (!target || target.closest('a, button, input, select, textarea, label')) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey) { window.open(link.href, '_blank', 'noopener'); return; }
    link.click();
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
  const carts = unbound<HTMLButtonElement>('[data-add-cart]');
  const skipped = unbound<HTMLElement>('[data-cart-skip]');
  if (carts.length || skipped.length) void bindCartButtons(carts, skipped, onError);
}

// ───────────────────────────── Add to cart ─────────────────────────────

/**
 * Notes for whoever runs the site, in the browser console, on why Add to cart is off or missing.
 * Filter the console by `marketplace:cart`. Buyers see the disabled button and its reason instead.
 */
export function cartLog(level: 'info' | 'warn', message: string, ...details: unknown[]): void {
  console[level](`[marketplace:cart] ${message}`, ...details);
}

/** Where the site owner turns checkout on. */
export const CHECKOUT_SETUP_HINT = 'Online checkout is off because Stripe isn’t connected yet. Connect it in the site dashboard: Marketplace → Settings → Payments (Stripe). Add to cart stays disabled until then.';

type CartContext = { checkout: boolean; memberId: string | null; inCart: Set<string>; failed?: boolean };
let cartContext: Promise<CartContext> | null = null;
let checkoutOffLogged = false;

/** Whether the marketplace takes payments, who is viewing, and which listings are in their cart: loaded once per page. */
function loadCartContext(): Promise<CartContext> {
  cartContext ??= api<{ memberId?: string; cartListingIds?: string[]; marketplace?: { checkout?: boolean } }>('/api/me')
    .then((me) => ({ checkout: Boolean(me.marketplace?.checkout), memberId: me.memberId ?? null, inCart: new Set(me.cartListingIds ?? []) }))
    .catch((error): CartContext => {
      cartContext = null;
      cartLog('warn', 'Couldn’t load /api/me, so Add to cart stays disabled on these cards. It is tried again when more cards load.', error);
      return { checkout: false, memberId: null, inCart: new Set(), failed: true };
    });
  return cartContext;
}

/** The disabled look and its reason, read out by screen readers and shown as a tooltip. */
function setCartUnavailable(button: HTMLButtonElement, reasonKey: 'api.checkoutUnavailable' | 'cart.reason.NOT_FOR_SALE') {
  const reason = t(reasonKey);
  button.setAttribute('aria-disabled', 'true');
  button.setAttribute('aria-label', `${t(button.dataset.choose === undefined ? 'cart.add' : 'cart.chooseOptions')} · ${reason}`);
  button.title = reason;
}

/** Once a listing is in the cart, its button shows a check and "In your cart", and opens the cart. */
function setCartState(button: HTMLButtonElement, inCart: boolean) {
  button.toggleAttribute('data-in-cart', inCart);
  if (inCart) button.setAttribute('aria-label', `${t('cart.inCart')} · ${t('cart.viewCart')}`);
  else button.removeAttribute('aria-label');
  button.title = inCart ? t('cart.viewCart') : '';
  button.innerHTML = `${icon(inCart ? 'check' : 'cart')}<span data-cart-label>${escapeHtml(t(inCart ? 'cart.inCart' : 'cart.add'))}</span>`;
}

/** A card whose Add to cart is off or missing, for the console table. */
type CardNote = { listing: string; title: string; button: 'disabled' | 'none'; reason: string };
const cardNote = (card: Element | null, button: CardNote['button'], reason: string): CardNote => ({
  listing: card?.querySelector<HTMLElement>('[data-listing-id]')?.dataset.listingId ?? '',
  title: card?.getElementsByClassName(ui.tileTitle)[0]?.textContent?.trim() ?? '',
  button, reason,
});

/**
 * One console summary per batch of cards: how many buttons work, are disabled or are missing, and
 * a table of the cards with a reason of their own (Stripe not connected is said once, not per card).
 */
function logCartCards(context: CartContext | null, total: number, enabled: number, disabled: number, notes: CardNote[]) {
  const none = notes.filter((note) => note.button === 'none').length;
  cartLog('info', `${total} listing cards: ${enabled} with Add to cart on, ${disabled} disabled, ${none} without a button. Checkout ${context ? (context.checkout ? 'on' : 'off') : 'not checked'}${context ? `, viewer ${context.memberId ?? 'signed out'}` : ''}.`);
  if (context && !context.checkout && !context.failed && !checkoutOffLogged) { checkoutOffLogged = true; cartLog('warn', CHECKOUT_SETUP_HINT); }
  if (notes.length) console.table(notes);
}

async function bindCartButtons(buttons: HTMLButtonElement[], skipped: HTMLElement[], onError: (message: string) => void) {
  // Cards without a button need nothing from the server.
  const context = buttons.length ? await loadCartContext() : null;
  const notes = skipped.map((card) => cardNote(card, 'none', card.dataset.cartSkip ?? ''));
  let enabled = 0, disabled = 0;
  for (const button of buttons) {
    const id = button.dataset.addCart ?? '', choose = button.dataset.choose, notForSale = button.dataset.notForSale;
    const card = button.closest('article');
    if (context?.memberId && button.dataset.seller === context.memberId) {
      notes.push(cardNote(card, 'none', 'your own listing'));
      card?.removeAttribute('data-cart');
      button.remove();
      continue;
    }
    if (context?.checkout && !notForSale) {
      enabled++;
      button.removeAttribute('aria-disabled');
      if (choose === undefined && context.inCart.has(id)) setCartState(button, true);
    } else {
      disabled++;
      // While Stripe isn't connected that is the reason on every card; after, only a missing price or currency.
      setCartUnavailable(button, context?.checkout ? 'cart.reason.NOT_FOR_SALE' : 'api.checkoutUnavailable');
      if (notForSale) notes.push(cardNote(card, 'disabled', `${notForSale}: can’t be bought online, even once Stripe is connected`));
    }
    button.addEventListener('click', async (event) => {
      event.preventDefault(); event.stopPropagation();
      // Disabled with `aria-disabled`, not `disabled`, so the reason stays reachable by keyboard and tooltip.
      if (button.getAttribute('aria-disabled') === 'true') {
        const why = !context?.checkout ? (context?.failed ? 'The checkout setting couldn’t be loaded.' : CHECKOUT_SETUP_HINT) : `It has ${notForSale}, so it can’t be bought online.`;
        cartLog('info', `Add to cart clicked on listing ${id} while disabled. ${why}`);
        return;
      }
      if (choose !== undefined) { trackListingClick(id); go(choose); return; }
      if (button.hasAttribute('data-in-cart')) { void openCartSidebar(button.closest<HTMLElement>('[data-widget-root]') ?? document.body); return; }
      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
      button.innerHTML = `<span class="${ui.spinner}" aria-hidden="true"></span><span data-cart-label>${escapeHtml(t('cart.add'))}</span>`;
      try {
        // No quantity or delivery: one unit, or what is already in the cart; delivery can be changed in the cart.
        const cart = await withSignIn(() => api<CartResponse>('/api/cart', { method: 'POST', body: { listingId: id } }));
        context?.inCart.add(id);
        cartLog('info', `Added listing ${id} to the cart.`);
        setCartState(button, true);
        cartToast(button.closest<HTMLElement>('[data-widget-root]') ?? document.body)();
        window.dispatchEvent(new CustomEvent('marketplace:cart-changed', { detail: cart.items.reduce((total, item) => total + item.quantity, 0) }));
      } catch (error) {
        cartLog('warn', `Adding listing ${id} to the cart failed. The server decides last (seller payouts, away mode, stock on hold).`, error);
        setCartState(button, false);
        onError(errorMessage(error, t('cart.addFailed')));
      } finally {
        button.disabled = false;
        button.removeAttribute('aria-busy');
      }
    });
  }
  logCartCards(context, buttons.length + skipped.length, enabled, disabled, notes);
}

const cartToasts = new WeakMap<HTMLElement, { toast: HTMLElement; show: () => void }>();

/**
 * "Added to your cart" with a View cart button, at the bottom of the screen. It lives in the
 * widget's root so it takes the widget's design settings, and stays while hovered or focused.
 */
function cartToast(root: HTMLElement): () => void {
  const existing = cartToasts.get(root);
  if (existing?.toast.isConnected) return existing.show;
  const toast = document.createElement('div');
  toast.className = ui.cartToast;
  toast.hidden = true;
  toast.innerHTML = `${icon('check')}<span role="status" data-toast-message></span>
    <button type="button" class="${ui.btn} ${ui.small} ${ui.primary}" data-toast-view>${icon('cart')}${th('cart.viewCart')}</button>
    <button type="button" class="${ui.btn} ${ui.small} ${ui.ghost} ${ui.iconOnly}" data-toast-close aria-label="${th('common.close')}">${icon('x')}</button>`;
  // In the top layer where supported, so no transform or stacking in the site's layout can clip it.
  const popover = typeof toast.showPopover === 'function';
  if (popover) toast.popover = 'manual';
  root.append(toast);
  const message = toast.querySelector<HTMLElement>('[data-toast-message]')!;
  let timer = 0;
  const hide = () => {
    window.clearTimeout(timer);
    if (popover && toast.matches(':popover-open')) toast.hidePopover();
    toast.hidden = true;
  };
  const schedule = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => { if (!toast.matches(':hover, :focus-within')) hide(); }, 6000);
  };
  toast.addEventListener('mouseleave', schedule);
  toast.addEventListener('focusout', schedule);
  toast.addEventListener('keydown', (event) => { if (event.key === 'Escape') hide(); });
  toast.querySelector('[data-toast-close]')?.addEventListener('click', hide);
  toast.querySelector('[data-toast-view]')?.addEventListener('click', () => { hide(); void openCartSidebar(root); });
  const show = () => {
    toast.hidden = false;
    if (popover && !toast.matches(':popover-open')) toast.showPopover();
    // Cleared, then set once visible, so screen readers announce every add.
    message.textContent = '';
    window.setTimeout(() => { message.textContent = t('cart.added'); }, 60);
    schedule();
  };
  cartToasts.set(root, { toast, show });
  return show;
}

/** Saved listing ids for the signed-in member; empty for visitors. */
export async function loadSavedIds(): Promise<Set<string>> {
  try {
    const data = await api<{ favorites: { listingId?: string }[] }>('/api/favorites?expand=0');
    return new Set(data.favorites.map((item) => item.listingId ?? '').filter(Boolean));
  } catch { return new Set(); }
}
