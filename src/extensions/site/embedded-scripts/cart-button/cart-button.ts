import { httpClient } from '@wix/essentials';
import { openCartSidebar } from '../../../../lib/cart-sidebar';
// The build links embed CSS with a site-relative href that misses the statics host, so ship the drawer styles inline.
import drawerStyles from '../../../../lib/marketplace-ui.module.css?inline';

type CartItem = { quantity?: number };
type CartResponse = { items?: CartItem[] };

const config = document.getElementById('marketplace-cart-button-config');
if (!config || config.dataset.enabled !== 'true') throw new Error('Cart button is disabled');

const cartUrl = new URL('/api/cart', new URL(import.meta.url).origin).href;

async function initializeCartButton() {
  if (document.getElementById('marketplace-cart-button-host')) return;

  const host = document.createElement('div');
  host.id = 'marketplace-cart-button-host';
  document.body.append(host);

  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
    <style>
      :host { all: initial; }
      .button {
        position: fixed; z-index: 2147483000; inset-inline-end: 20px; bottom: 84px;
        display: grid; place-items: center; width: 54px; height: 54px; padding: 0;
        border: 0; border-radius: 50%; background: #fff; color: #18181b;
        box-shadow: 0 2px 6px #18181b14, 0 8px 24px #18181b26; cursor: pointer;
        transition: transform .18s ease, box-shadow .18s ease; text-decoration: none;
      }
      .button:hover { transform: translateY(-2px); box-shadow: 0 6px 22px #18181b33; }
      .button:focus-visible { outline: 3px solid #27272a; outline-offset: 4px; }
      .button:active { transform: scale(.92); }
      .count {
        position: absolute; inset-block-start: 2px; inset-inline-end: 2px;
        display: grid; place-items: center; min-width: 18px; height: 18px; padding: 0 4px;
        border: 2px solid #fff; border-radius: 999px; background: #e11d48; color: #fff;
        font: 700 10px/1 system-ui, sans-serif;
      }
      @media (max-width: 520px) { .button { inset-inline-end: 12px; bottom: 76px; } }
      @media (prefers-reduced-motion: reduce) { .button { transition-duration: .01ms; } }
    </style>
    <button class="button" type="button" aria-label="Open cart">
      <svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
        <path d="M3 3h2l2.2 11.2a2 2 0 0 0 2 1.6h8.6a2 2 0 0 0 2-1.6L21 8H6"/>
        <circle cx="10" cy="20" r="1"/><circle cx="18" cy="20" r="1"/>
      </svg>
      <span class="count" aria-hidden="true">0</span>
    </button>`;

  const button = root.querySelector<HTMLButtonElement>('.button')!;
  button.addEventListener('click', () => {
    if (!document.getElementById('marketplace-cart-drawer-styles')) {
      const style = document.createElement('style');
      style.id = 'marketplace-cart-drawer-styles';
      style.textContent = drawerStyles;
      document.head.append(style);
    }
    // Open inside a visible widget to keep its theme; a hidden one would hide the drawer too.
    const widget = Array.from(document.querySelectorAll<HTMLElement>('[data-widget-root]')).find(root => root.checkVisibility?.() ?? true);
    void openCartSidebar(widget ?? document.body);
  });
  const badge = root.querySelector<HTMLSpanElement>('.count')!;
  let cartChangedSinceLoad = false;

  function setCount(count: number) {
    const safeCount = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
    badge.textContent = safeCount > 99 ? '99+' : String(safeCount);
    button.setAttribute('aria-label', `Open cart (${safeCount} ${safeCount === 1 ? 'item' : 'items'})`);
  }

  window.addEventListener('marketplace:cart-changed', (event) => {
    cartChangedSinceLoad = true;
    setCount(Number((event as CustomEvent<number>).detail) || 0);
  });

  try {
    const response = await httpClient.fetchWithAuth(cartUrl);
    if (!response.ok) return;
    const cart = await response.json() as CartResponse;
    if (cartChangedSinceLoad) return;
    setCount((cart.items ?? []).reduce((total, item) => total + (Number(item.quantity) || 0), 0));
  } catch {
    // Keep the button available if the visitor is signed out or the cart is temporarily unavailable.
  }
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => void initializeCartButton(), { once: true });
else void initializeCartButton();
