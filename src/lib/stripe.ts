/** Stripe Connect payouts: types shared by the site widgets, the API routes and the dashboard. */

export type StripeMode = 'test' | 'live';

export function stripeKeyMode(secretKey: string): StripeMode | undefined {
  const mode = /^(?:sk|rk)_(test|live)_[A-Za-z0-9]{10,}$/.exec(secretKey)?.[1];
  if (mode === 'test' || mode === 'live') return mode;
}

/**
 * Where a seller is in Stripe Connect onboarding.
 * NOT_STARTED: no Stripe account yet. ONBOARDING: started but hasn't submitted their details.
 * IN_REVIEW: submitted; Stripe is verifying. ACTION_REQUIRED: Stripe needs more information.
 * ACTIVE: Stripe can accept payments for them.
 */
export const PAYOUT_STATUSES = ['NOT_STARTED', 'ONBOARDING', 'IN_REVIEW', 'ACTION_REQUIRED', 'ACTIVE'] as const;
export type PayoutStatus = typeof PAYOUT_STATUSES[number];

export const isPayoutStatus = (value: unknown): value is PayoutStatus => (PAYOUT_STATUSES as readonly unknown[]).includes(value);

/** A member's payout setup, as far as selling is concerned. */
export interface PayoutAccess {
  /** The site owner connected Stripe. */
  configured: boolean;
  /** Sellers must finish Stripe onboarding before publishing. */
  required: boolean;
  status: PayoutStatus;
  /** False when the site owner connected Stripe with test keys. */
  livemode: boolean;
  /** The seller can open their Stripe Express dashboard. */
  canOpenDashboard: boolean;
}

/** GET /api/stripe/account: the member's payout setup plus what the onboarding form needs. */
export interface PayoutAccountResponse extends PayoutAccess {
  /** Two-letter codes of countries Stripe supports for this platform; empty when unknown. */
  countries: string[];
  defaultCountry: string;
  /** Country of the seller's Stripe account, once created (it can't be changed). */
  country: string;
}

/** What the dashboard sees of the site owner's Stripe connection. Never includes the keys. */
export interface StripePlatformSummary {
  configured: boolean;
  livemode: boolean;
  keyLast4: string;
  platformAccountId: string;
  platformName: string;
  platformCountry: string;
  /** Stripe sends account updates to the app automatically. */
  webhookActive: boolean;
  /** Why the webhook couldn't be set up: WEBHOOK_LOCAL_ERROR, or Stripe's own (English) message. */
  webhookError: string;
  connectedAt: string | null;
}

/** webhookError when the app runs at a local or http address, which Stripe can't call (local development). */
export const WEBHOOK_LOCAL_ERROR = 'LOCAL_ADDRESS';

/** Query parameter on the Sell page URL Stripe sends sellers back to: finished (return) or link expired (refresh). */
export const STRIPE_RETURN_PARAM = 'stripe';
export type StripeReturnValue = 'return' | 'refresh';
