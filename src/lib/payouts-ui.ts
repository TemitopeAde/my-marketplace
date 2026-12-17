/** Stripe payout pieces the site widgets share: status badges, country names and the links to Stripe. */
import ui from './marketplace-ui.module.css';
import { api, pageUrl } from './site-client';
import { getLocale, th } from './i18n';
import type { PayoutStatus } from './stripe';

/** A country's name in the marketplace language, from its two-letter code. */
export function countryName(code: string): string {
  try { return new Intl.DisplayNames([getLocale()], { type: 'region' }).of(code) ?? code; } catch { return code; }
}

/** Country codes sorted by their names in the marketplace language. */
export function sortedCountries(codes: string[]): { code: string; name: string }[] {
  return codes.map((code) => ({ code, name: countryName(code) })).sort((a, b) => a.name.localeCompare(b.name, getLocale()));
}

export function payoutPill(status: PayoutStatus): string {
  const tone = status === 'ACTIVE' ? ui.pillActive : status === 'ACTION_REQUIRED' ? ui.pillRejected : status === 'NOT_STARTED' ? '' : ui.pillPending;
  return `<span class="${ui.pill} ${tone}">${th(`payouts.status.${status}`)}</span>`;
}

/** Shown while the site owner uses Stripe test keys: nothing real is charged or paid out. */
export const testModePill = (livemode: boolean): string =>
  (livemode ? '' : `<span class="${ui.pill} ${ui.pillPending}" title="${th('payouts.testModeHint')}">${th('payouts.testMode')}</span>`);

/** Sends the seller to Stripe onboarding; Stripe brings them back to this page. */
export async function openOnboarding(country: string, livemode: boolean): Promise<void> {
  const { url } = await api<{ url: string }>('/api/stripe/account', { method: 'POST', body: { country, livemode, returnUrl: await pageUrl() } });
  window.location.assign(url);
}

/** Opens the seller's Stripe Express dashboard in a new tab. */
export async function openStripeDashboard(): Promise<void> {
  // Open the tab during the click so pop-up blockers allow it, then point it at Stripe.
  const tab = window.open('', '_blank');
  try {
    const { url } = await api<{ url: string }>('/api/stripe/login-link', { method: 'POST' });
    if (tab) { tab.opener = null; tab.location.href = url; } else window.location.assign(url);
  } catch (error) {
    tab?.close();
    throw error;
  }
}
