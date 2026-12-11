import type { APIRoute } from 'astro';
import { auth } from '@wix/essentials';
import { members } from '@wix/members';
import { HttpError, assertMemberActive, cleanText, currentMember, currentMemberId, handleError, json, readJson } from '../../../lib/server';
import { getSellerAccess, getVendorApplication } from '../../../lib/vendor-server';
import {
  currentInstanceId, ensureWebhook, getPayoutAccess, getSellerCountry, requirePlatform, startOnboarding, supportedCountries, webhookUrlFor,
} from '../../../lib/stripe-server';
import { STRIPE_RETURN_PARAM, type PayoutAccountResponse, type StripeReturnValue } from '../../../lib/stripe';

const elevatedGetMember = auth.elevate(members.getMember);

/** The signed-in member's payout setup, refreshed from Stripe when it may have changed. */
export const GET: APIRoute = async ({ url }) => {
  try {
    const memberId = await currentMemberId();
    const instanceId = await currentInstanceId().catch(() => '');
    await ensureWebhook(webhookUrlFor(url, instanceId), instanceId).catch((error) => console.error('[stripe] Webhook check failed', error));
    const access = await getPayoutAccess(memberId, { sync: true });
    const response: PayoutAccountResponse = { ...access, countries: [], defaultCountry: '', country: '' };
    if (access.configured) {
      const platform = await requirePlatform();
      [response.countries, response.country] = await Promise.all([supportedCountries(platform), getSellerCountry(memberId, platform)]);
      response.defaultCountry = platform.summary.platformCountry;
    }
    return json(response);
  } catch (error) { return handleError(error); }
};

/**
 * Where Stripe sends the seller back: the page they started from (the Sell page), marked so the
 * widget knows whether onboarding finished or the link expired. Must be on the caller's own site.
 */
function stripeReturnUrls(value: unknown, origin: string | null): { returnUrl: string; refreshUrl: string } {
  let target: URL;
  try { target = new URL(String(value ?? '')); } catch { throw new HttpError(400, 'api.stripeReturnUrl'); }
  const local = target.hostname === 'localhost' || target.hostname === '127.0.0.1';
  if (target.protocol !== 'https:' && !(local && target.protocol === 'http:')) throw new HttpError(400, 'api.stripeReturnUrl');
  if (origin && origin !== 'null' && origin !== target.origin) throw new HttpError(400, 'api.stripeReturnUrl');
  target.hash = '';
  target.searchParams.delete(STRIPE_RETURN_PARAM);
  const withParam = (state: StripeReturnValue) => { const next = new URL(target); next.searchParams.set(STRIPE_RETURN_PARAM, state); return next.href; };
  return { returnUrl: withParam('return'), refreshUrl: withParam('refresh') };
}

/**
 * Starts or resumes Stripe onboarding: creates the seller's Express account on first use and
 * returns a single-use Stripe link to open. Only for members past the application step.
 */
export const POST: APIRoute = async ({ request }) => {
  try {
    const member = await currentMember(); await assertMemberActive(member.id);
    const body = await readJson<{ country: string; returnUrl: string }>(request);
    const access = await getSellerAccess(member.id);
    if (!access.approved) throw new HttpError(403, access.status === 'PENDING' ? 'api.applicationPending' : 'api.applyToSell');
    if (!access.payouts.configured) throw new HttpError(409, 'api.stripeNotConfigured');
    const urls = stripeReturnUrls(body.returnUrl, request.headers.get('origin'));

    const application = await getVendorApplication(member.id);
    const email = typeof application?.email === 'string' && application.email
      ? application.email
      : await elevatedGetMember(member.id, { fieldsets: ['FULL'] }).then((full) => full.loginEmail ?? '').catch(() => '');
    const url = await startOnboarding({
      memberId: member.id, email, businessName: typeof application?.businessName === 'string' ? application.businessName : '',
      country: cleanText(body.country, 2), ...urls,
    });
    return json({ url });
  } catch (error) { return handleError(error); }
};
