import type { CartResponse } from './commerce';
import { COUPON_OWNER } from './coupons';
import { escapeHtml, formatNumber, formatPrice, t, th } from './i18n';
import { icon } from './icons';
import ui from './marketplace-ui.module.css';

export function cartDiscounts(cart: CartResponse) {
  const codes = cart.discounts.map(entry => {
    const saving = entry.sellerId === COUPON_OWNER
      ? '−' + escapeHtml(formatPrice(cart.discount, cart.currency))
      : th('cart.discountFrom', { name: entry.sellerName || t('common.seller'), percent: formatNumber(entry.percentOff) });
    return `<div class="${ui.spread}" style="font-size:.9em">
      <span><strong style="font-family:monospace">${escapeHtml(entry.code)}</strong> · ${entry.valid ? saving : `<span style="color:var(--mp-warning)">${th(entry.error ?? 'cart.discountNotValid')}</span>`}</span>
      <button type="button" class="${ui.btn} ${ui.small} ${ui.ghost}" data-discount-remove="${escapeHtml(entry.sellerId)}" aria-label="${th('cart.removeDiscount', { code: entry.code })}">${icon('x')}</button>
    </div>`;
  }).join('');
  return `<form class="${ui.row}" data-discount-form style="flex-wrap:nowrap">
    <input class="${ui.input}" name="code" required maxlength="20" autocomplete="off" placeholder="${th('cart.discountCode')}" aria-label="${th('cart.discountCode')}" style="text-transform:uppercase;min-width:0;flex:1"/>
    <button type="submit" class="${ui.btn}">${th('cart.applyDiscount')}</button>
  </form>${codes}`;
}

export const canCheckout = (cart: CartResponse) => cart.payable > 0 && !cart.discounts.some(entry => entry.error);
