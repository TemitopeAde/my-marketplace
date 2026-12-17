/** Paid listing promotions: what the site widgets and the API share. */

/** Return-URL parameters after Stripe Checkout: `promotion=success|cancel` and the promotion's id. */
export const PROMOTION_PARAM = 'promotion';
export const PROMOTION_ID_PARAM = 'promo';

/** What sellers see before promoting: whether they can, and what it costs for how long. */
export interface PromotionOffer { enabled: boolean; price: number; currency: string; days: number }

/** Whether a listing's promotion is running now. */
export const isPromoted = (listing: { promotedUntil?: string | Date | null }, now = Date.now()) =>
  Boolean(listing.promotedUntil && new Date(listing.promotedUntil).getTime() > now);

/** How long one promotion lasts, as the site owner may set it. */
export const PROMOTION_DAYS = { min: 1, max: 90, default: 7 };
export const toPromotionDays = (value: unknown): number =>
  (typeof value === 'number' && Number.isInteger(value) && value >= PROMOTION_DAYS.min && value <= PROMOTION_DAYS.max ? value : PROMOTION_DAYS.default);
