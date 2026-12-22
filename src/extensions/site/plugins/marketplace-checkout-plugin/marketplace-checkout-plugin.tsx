import { window as wixWindow } from '@wix/site-window';
import ui from '../../../../lib/marketplace-ui.module.css';
import { applyWidgetEditorSettings, customCopy, EDITOR_ATTRIBUTES } from '../../../../lib/widget-editor-settings';
import { PAGES, api, errorMessage, escapeHtml, formatPrice, go, openCheckout, siteUrl } from '../../../../lib/site-client';
import { testModePill } from '../../../../lib/payouts-ui';
import { icon } from '../../../../lib/icons';
import { formatNumber, t, th, type MessageKey } from '../../../../lib/i18n';
import { loadSiteLanguage } from '../../../../lib/i18n/site';
import type { CartResponse } from '../../../../lib/commerce';
import { PLUGIN_ATTRIBUTES, TEXT_SETTINGS, TOGGLE_SETTINGS } from './settings';
import { openCartSidebar } from '../../../../lib/cart-sidebar';

type Summary = Pick<CartResponse, 'total' | 'currency' | 'payable' | 'livemode'> & { count: number; discounts?: CartResponse['discounts'] };

/** What the editor shows, so the site owner can see and set up the plugin without a cart of their own. */
const SAMPLE: Summary = { count: 2, total: 45, currency: 'USD', payable: 2, livemode: true };

/**
 * Site plugin for the Wix eCommerce Side Cart. The marketplace keeps its own cart, paid for with
 * Stripe Checkout, so this shows that cart's total and a button that opens Stripe for it. It stays
 * empty for signed-out visitors, an empty marketplace cart, or a marketplace that takes no payments.
 * The Side Cart caps this slot at 70px and adds the spacing around it.
 */
class MarketplaceCheckoutPlugin extends HTMLElement {
  static get observedAttributes() { return [...EDITOR_ATTRIBUTES, ...PLUGIN_ATTRIBUTES]; }

  attributeChangedCallback(name: string) {
    // A text or show-or-hide change redraws the plugin; colors and fonts only restyle it.
    if (PLUGIN_ATTRIBUTES.includes(name) && this.shown) this.render(this.shown.cart, this.shown.preview);
    else applyWidgetEditorSettings(this);
  }

  private loading = false;
  private shown: { cart: Summary; preview: boolean } | null = null;
  private visibility: IntersectionObserver | null = null;

  connectedCallback() {
    void this.load();
    // The Side Cart may stay mounted while closed: refresh whenever it opens again.
    this.visibility = new IntersectionObserver((entries) => { if (entries.some((entry) => entry.isIntersecting)) void this.load(); });
    this.visibility.observe(this);
  }

  disconnectedCallback() { this.visibility?.disconnect(); this.visibility = null; }

  private async load() {
    if (this.loading) return;
    this.loading = true;
    try {
      await loadSiteLanguage();
      if (await this.inEditor()) { this.render(SAMPLE, true); return; }
      const cart = await api<CartResponse>('/api/cart').catch(() => null);
      if (!cart?.enabled || !cart.items.length) { this.clear(); return; }
      this.render({ ...cart, count: cart.items.reduce((total, item) => total + item.quantity, 0) }, false);
    } finally { this.loading = false; }
  }

  private async inEditor(): Promise<boolean> {
    try { return (await wixWindow.viewMode()) !== 'Site'; } catch { return false; }
  }

  private clear() { this.shown = null; this.innerHTML = ''; }

  private show(name: keyof typeof TOGGLE_SETTINGS): boolean {
    const { attribute, default: fallback } = TOGGLE_SETTINGS[name];
    const value = this.getAttribute(attribute);
    return value === null || value === '' ? fallback : value !== 'false';
  }

  /** The site owner's text, HTML-escaped, or the default in the marketplace language. */
  private text(name: 'checkout' | 'viewCart', fallback: MessageKey): string {
    const custom = customCopy(this, TEXT_SETTINGS[name]);
    return custom ? escapeHtml(custom) : th(fallback);
  }

  private itemCount(count: number): string {
    const custom = customCopy(this, TEXT_SETTINGS.itemCount);
    return custom ? escapeHtml(custom).replace(/\{count\}/g, formatNumber(count)) : th('sideCart.items', { count });
  }

  private render(cart: Summary, preview: boolean) {
    // Nothing payable now (sold, reserved, seller not set up): the cart page explains why, if shown.
    if (!cart.payable && !this.show('unavailable')) { this.clear(); return; }
    this.shown = { cart, preview };
    const viewCart = (inRow: boolean) => `<button type="button" class="${ui.btn} ${inRow ? '' : ui.block}" data-view-cart ${inRow ? 'style="flex:1 1 0;min-width:0;white-space:normal"' : ''}>${icon('cart')}${this.text('viewCart', 'cart.viewCart')}</button>`;
    let action = viewCart(false);
    if (cart.payable && !cart.discounts?.some(entry => entry.error)) {
      const both = this.show('viewCart');
      const checkout = `<button type="button" class="${ui.btn} ${ui.primary} ${both ? '' : ui.block}" data-checkout ${both ? 'style="flex:2 1 0;min-width:0;white-space:normal"' : ''}>${icon('shield')}${this.text('checkout', 'sideCart.checkout')}</button>`;
      action = both ? `<div style="display:flex;gap:8px">${checkout}${viewCart(true)}</div>` : checkout;
    }
    const count = this.show('itemCount') ? this.itemCount(cart.count) : '';
    const total = cart.payable && this.show('total') ? `<strong style="white-space:nowrap">${escapeHtml(formatPrice(cart.total, cart.currency))}</strong>` : '';
    const pill = this.show('testMode') ? testModePill(cart.livemode) : '';
    // The line stays in the page when everything on it is hidden, to show checkout progress and errors.
    this.innerHTML = `<div class="${ui.mpRoot}" data-widget-root style="padding:0;min-height:0;display:flex;flex-direction:column;gap:6px">
      <div class="${ui.spread}" style="flex-wrap:nowrap" data-line ${count || total || pill ? '' : 'hidden'}>
        <span class="${ui.row}" style="gap:6px;flex-wrap:nowrap;min-width:0"><span class="${ui.muted}" data-feedback role="status" aria-live="polite">${count}</span>${pill}</span>
        ${total}
      </div>
      ${action}
    </div>`;
    applyWidgetEditorSettings(this);
    if (preview) return;
    this.querySelector('[data-view-cart]')?.addEventListener('click', () => void openCartSidebar(this));
    const checkout = this.querySelector<HTMLButtonElement>('[data-checkout]');
    checkout?.addEventListener('click', () => void this.checkout(checkout));
  }

  private async checkout(button: HTMLButtonElement) {
    const line = this.querySelector<HTMLElement>('[data-line]'), feedback = this.querySelector<HTMLElement>('[data-feedback]');
    const say = (message: string, error = false) => {
      if (line) line.hidden = false;
      if (feedback) { feedback.textContent = message; feedback.style.color = error ? 'var(--mp-danger)' : ''; }
    };
    button.disabled = true;
    say(t('cart.openingCheckout'));
    // Stripe returns the buyer to the account page, which settles the order or reports the cancel.
    try { await openCheckout(await siteUrl(PAGES.account), this.shown?.cart.discounts?.find(entry => entry.couponVersion)?.couponVersion); }
    catch (error) { say(errorMessage(error, t('cart.checkoutFailed')), true); button.disabled = false; }
  }
}

export default MarketplaceCheckoutPlugin;
