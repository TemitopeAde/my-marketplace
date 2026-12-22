import { currencyDigits, fromMinorUnits, toMinorUnits, type CartItemView } from './commerce';
import type { SiteKey } from './i18n/types';

/** A separate namespace from member sellers and the marketplace's own listings. */
export const COUPON_OWNER = 'marketplace-coupon';

export interface CouponRules {
  kind: 'PERCENT' | 'FIXED';
  value: number;
  currency: string;
  minimum: number;
  maximum: number;
  perBuyer: number;
  scope: 'ALL' | 'CATEGORY' | 'SELLER' | 'LISTING';
  target: string;
}

export interface Coupon {
  code: string;
  rules: CouponRules;
  startsAt: string | null;
  expiresAt: string | null;
  maxUses: number;
  uses: number;
  reserved: number;
  active: boolean;
  version: string;
}

export function couponStatus(coupon: Coupon, now = Date.now()) {
  if (!coupon.active) return 'paused';
  if (coupon.expiresAt && Date.parse(coupon.expiresAt) <= now) return 'expired';
  if (coupon.startsAt && Date.parse(coupon.startsAt) > now) return 'scheduled';
  if (coupon.maxUses && coupon.uses >= coupon.maxUses) return 'usedUp';
  return 'active';
}

type Category = Record<string, unknown>;

/** Allocate a single order discount proportionally in Stripe's smallest payable increments.
 * Cumulative rounding makes the line amounts sum exactly to the promised saving. */
export function distributeCoupon(coupon: Coupon, payable: CartItemView[], categories: Map<string, Category>): SiteKey | null {
  const { rules, code } = coupon;
  const currency = payable[0]?.currency;
  if (!currency || (rules.currency && rules.currency !== currency)) return 'api.discountInvalid';
  const eligible = payable.filter(item => {
    switch (rules.scope) {
      case 'ALL': return true;
      case 'SELLER': return item.sellerId === rules.target;
      case 'LISTING': return item.listingId === rules.target;
      case 'CATEGORY': {
        const listing = categories.get(item.listingId);
        return listing?.categoryId === rules.target || listing?.subcategoryId === rules.target;
      }
    }
  });
  const step = currencyDigits(currency) === 3 ? 10 : 1;
  const units = (amount: number) => toMinorUnits(amount, currency) / step;
  const lines = eligible.map(item => units(item.price) * item.quantity);
  const subtotal = lines.reduce((sum, value) => sum + value, 0);
  if (!subtotal) return 'api.discountInvalid';
  if (subtotal < units(rules.minimum)) return 'api.couponMinimum';
  const saving = rules.kind === 'FIXED' ? units(rules.value) : Math.round(subtotal * rules.value / 100);
  const total = Math.min(saving, rules.maximum ? units(rules.maximum) : subtotal);
  // Every coupon checkout must still create a paid Stripe order.
  if (total <= 0 || total >= subtotal) return 'api.couponTooLarge';
  let running = 0, allocated = 0;
  eligible.forEach((item, index) => {
    running += lines[index];
    const next = Math.round(total * running / subtotal);
    if (next > allocated) {
      item.discount = fromMinorUnits((next - allocated) * step, currency);
      item.discountCode = code;
    }
    allocated = next;
  });
  return null;
}
