import { canCheckout, cartDiscounts } from './cart-discounts';
import ui from './marketplace-ui.module.css';
import { api, ApiClientError, escapeHtml, formatPrice, openCheckout, PAGES, siteUrl, go, errorMessage, promptSignIn } from './site-client';
import { fromMinorUnits, toMinorUnits, type CartItemView, type CartResponse } from './commerce';
import { icon } from './icons';
import { applyLanguageTo, formatNumber, t, th } from './i18n';

const money = (value: number, currency: string) => escapeHtml(formatPrice(value, currency));
const units = (cart: CartResponse) => cart.items.reduce((sum, item) => sum + item.quantity, 0);

function cartRow(item: CartItemView) {
  const { price, currency, quantity, availableQuantity, reason } = item;
  const amount = fromMinorUnits(toMinorUnits(price, currency) * quantity - toMinorUnits(item.discount, currency), currency);
  const title = escapeHtml(item.title || t('listing.untitled'));
  const editable = !reason || reason === 'OUT_OF_STOCK';
  const step = (delta: number, disabled: boolean) => {
    const sign = delta > 0 ? '+' : '−';
    return `<button type="button" data-step="${delta}" aria-label="${th('inventory.quantity')} ${sign} 1 · ${title}" ${disabled ? 'disabled' : ''}>${sign}</button>`;
  };
  return `<article class="${ui.cartDrawerRow}">
    <div class="${ui.cartPhoto}">${item.image ? `<img src="${escapeHtml(item.image)}" alt=""/>` : icon('cart')}</div>
    <div class="${ui.cartDetails}">
      <div class="${ui.cartLine}"><h3>${title}</h3><strong>${money(amount, currency)}</strong></div>
      ${item.option ? `<span>${escapeHtml(item.optionName)}: ${escapeHtml(item.option)}</span>` : ''}
      <span>${money(price, currency)} × ${formatNumber(quantity)} · ${th(`delivery.${item.delivery}`)}</span>
      ${reason ? `<p role="note">${th(`cart.reason.${reason}`, { currency })}</p>` : ''}
      <div class="${ui.cartActions}">
        ${editable && availableQuantity > 0 && (availableQuantity > 1 || quantity > 1)
          ? `<div class="${ui.cartStepper}">${step(-1, quantity <= 1)}<b>${formatNumber(quantity)}</b>${step(1, quantity >= availableQuantity)}</div>` : ''}
        <button type="button" data-remove aria-label="${th('cart.remove')} · ${title}">${icon('trash')}${th('cart.remove')}</button>
      </div>
    </div>
  </article>`;
}

function summary(cart: CartResponse) {
  const price = (value: number) => money(value, cart.currency);
  return `<footer class="${ui.cartDrawerSummary}">
    ${cartDiscounts(cart)}
    <div class="${ui.cartLine}"><span>${th('cart.subtotal')}</span><span>${price(cart.subtotal)}</span></div>
    ${cart.discount > 0 ? `<div class="${ui.cartLine}" data-saving><span>${th('cart.discount')}</span><span>−${price(cart.discount)}</span></div>` : ''}
    <div class="${ui.cartLine}"><span>${th('cart.shipping')}</span><span>${cart.shipping > 0 ? price(cart.shipping) : th('cart.freeShipping')}</span></div>
    <div class="${ui.cartLine} ${ui.cartDrawerTotal}"><strong>${th('cart.total')}</strong><strong>${price(cart.total)}</strong></div>
    ${cart.livemode ? '' : `<small>${th('payouts.testMode')} · ${th('cart.testModeHint')}</small>`}
    <button type="button" class="${ui.btn} ${ui.primary}" data-checkout ${canCheckout(cart) ? '' : 'disabled'}>${th('cart.checkout')}</button>
    <small>${icon('shield')}${th('cart.secureNote')}</small>
  </footer>`;
}

export async function openCartSidebar(source: HTMLElement): Promise<void> {
  // Keep Wix's scoped widget styles. showModal still places the drawer in the browser's top layer.
  const host = source.closest<HTMLElement>('[data-widget-root]') ?? source.querySelector<HTMLElement>('[data-widget-root]') ?? source;
  if (!host.isConnected || host.querySelector('dialog[data-marketplace-cart][open]')) return;
  const drawer = document.createElement('dialog');
  applyLanguageTo(drawer);
  drawer.dataset.marketplaceCart = '';
  drawer.className = ui.cartDrawerBackdrop;
  drawer.setAttribute('aria-label', t('account.tab.cart'));
  drawer.innerHTML = `<section class="${ui.mpRoot} ${ui.cartDrawer}">
    <header class="${ui.cartDrawerHead}">
      <h2>${icon('cart')}${th('account.tab.cart')}<span data-count aria-live="polite"></span></h2>
      <button class="${ui.btn} ${ui.iconOnly} ${ui.ghost}" type="button" autofocus data-cart-close aria-label="${th('common.close')}">${icon('x')}</button>
    </header>
    <p class="${ui.cartDrawerError}" role="alert"></p>
    <div class="${ui.cartDrawerBody}" data-cart-content></div>
  </section>`;
  const content = drawer.querySelector<HTMLElement>('[data-cart-content]')!;
  const alert = drawer.querySelector<HTMLElement>('[role="alert"]')!;
  const close = drawer.querySelector<HTMLButtonElement>('[data-cart-close]')!;
  close.onclick = () => drawer.close();
  drawer.onclick = event => { if (event.target === drawer) drawer.close(); };
  drawer.onclose = () => drawer.remove();
  host.append(drawer);
  drawer.showModal();

  async function load() {
    alert.textContent = '';
    content.innerHTML = `<div class="${ui.cartLoading}" role="status" aria-label="${th('common.loading')}">${`<div class="${ui.skeleton}"></div>`.repeat(3)}</div>`;
    try {
      const cart = await api<CartResponse>('/api/cart');
      if (drawer.open) render(cart);
    } catch (error) {
      if (!drawer.open) return;
      if (error instanceof ApiClientError && error.needsSignIn) {
        content.innerHTML = `<div class="${ui.cartDrawerEmpty}"><h3>${th('account.signInTitle')}</h3><button class="${ui.btn} ${ui.primary}">${th('common.signIn')}</button></div>`;
        content.querySelector('button')!.onclick = async () => {
          drawer.close();
          if (await promptSignIn()) await openCartSidebar(host);
        };
        return;
      }
      alert.textContent = errorMessage(error);
      content.innerHTML = `<div class="${ui.cartDrawerEmpty}"><button class="${ui.btn}">${th('common.tryAgain')}</button></div>`;
      content.querySelector('button')!.onclick = load;
    }
  }

  function render(cart: CartResponse) {
    drawer.querySelector('[data-count]')!.textContent = formatNumber(units(cart));
    if (!cart.items.length) {
      content.innerHTML = `<div class="${ui.cartDrawerEmpty}">${icon('cart')}<h3>${th('cart.emptyTitle')}</h3><span>${th('cart.emptyMessage')}</span>
        <button class="${ui.btn} ${ui.primary}">${th('common.browseMarketplace')}</button></div>`;
      content.querySelector('button')!.onclick = () => { drawer.close(); go(PAGES.browse); };
      return;
    }
    const scroll = content.firstElementChild?.scrollTop ?? 0;
    content.innerHTML = `<div class="${ui.cartDrawerItems}">${cart.items.map(cartRow).join('')}</div>${summary(cart)}`;
    content.firstElementChild!.scrollTop = scroll;
    content.querySelectorAll('article').forEach((row, index) => {
      const item = cart.items[index];
      row.querySelectorAll('button').forEach(button => button.onclick = async () => {
        const { listingId, option } = item;
        const step = Number(button.dataset.step);
        const quantity = Math.min(item.availableQuantity, item.quantity + step);
        const controls = content.querySelectorAll<HTMLButtonElement>('button:enabled');
        controls.forEach(control => control.disabled = true);
        alert.textContent = '';
        row.setAttribute('aria-busy', 'true');
        try {
          const updated = step
            ? await api<CartResponse>('/api/cart', { method: 'POST', body: { listingId, option, quantity } })
            : await api<CartResponse>(`/api/cart?${new URLSearchParams({ listingId, option })}`, { method: 'DELETE' });
          window.dispatchEvent(new CustomEvent('marketplace:cart-changed', { detail: units(updated) }));
          if (!drawer.open) return;
          render(updated);
          const rows = content.querySelectorAll('article');
          const next = rows[Math.min(index, rows.length - 1)];
          const target = next?.querySelector<HTMLButtonElement>(step ? `[data-step="${step}"]:enabled` : '[data-remove]');
          const fallback = next?.querySelector<HTMLButtonElement>('button:enabled') ?? close;
          (target ?? fallback).focus({ preventScroll: true });
        } catch (error) {
          alert.textContent = errorMessage(error);
          row.removeAttribute('aria-busy');
          controls.forEach(control => control.disabled = false);
          button.focus();
        }
      });
    });
    async function changeDiscount(sellerId?: string) {
      if (content.inert || content.querySelector('[aria-busy="true"]')) return;
      const input = content.querySelector<HTMLInputElement>('[name="code"]')!;
      content.inert = true;
      alert.textContent = '';
      try {
        const updated = sellerId
          ? await api<CartResponse>(`/api/cart?discountSeller=${encodeURIComponent(sellerId)}`, { method: 'DELETE' })
          : await api<CartResponse>('/api/cart', { method: 'POST', body: { code: input.value.trim() } });
        render(updated);
        window.dispatchEvent(new CustomEvent('marketplace:cart-changed', { detail: units(updated) }));
      } catch (error) {
        alert.textContent = errorMessage(error);
      } finally {
        content.inert = false;
        content.querySelector<HTMLInputElement>('[name="code"]')?.focus({ preventScroll: true });
      }
    }
    content.querySelector('form[data-discount-form]')?.addEventListener('submit', event => {
      event.preventDefault();
      void changeDiscount();
    });
    content.querySelectorAll<HTMLButtonElement>('[data-discount-remove]').forEach(button => {
      button.onclick = () => void changeDiscount(button.dataset.discountRemove);
    });
    const checkout = content.querySelector<HTMLButtonElement>('[data-checkout]')!;
    checkout.onclick = async () => {
      alert.textContent = '';
      content.inert = true;
      checkout.disabled = true;
      checkout.setAttribute('aria-busy', 'true');
      checkout.insertAdjacentHTML('afterbegin', `<span class="${ui.spinner}" aria-hidden="true"></span>`);
      try { await openCheckout(await siteUrl(PAGES.account), cart.discounts.find(entry => entry.couponVersion)?.couponVersion); }
      catch (error) {
        content.inert = false;
        checkout.querySelector(`.${ui.spinner}`)?.remove();
        checkout.disabled = false;
        checkout.removeAttribute('aria-busy');
        alert.textContent = errorMessage(error, t('cart.checkoutFailed'));
        if (cart.discounts.length) {
          const updated = await api<CartResponse>('/api/cart').catch(() => null);
          if (updated && drawer.open) render(updated);
        }
        content.querySelector<HTMLButtonElement>('[data-checkout]:enabled, [data-discount-remove]')?.focus();
      }
    };
  }
  await load();
}
