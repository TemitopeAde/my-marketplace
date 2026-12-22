import type { APIRoute } from 'astro';
import { assertSiteAdmin, currentMember, getSettings, handleError, json } from '../../lib/server';
import { getSellerAccess } from '../../lib/vendor-server';
import { cartSummary } from '../../lib/commerce-server';
import { contextDb, platformRow, summarize } from '../../lib/stripe-server';
import { getPlanState } from '../../lib/app-plan';

/** Who is signed in, the cart count and listings in it, and whether they may sell. Visitors get signedIn: false. */
export const GET: APIRoute = async ({ url }) => {
  try {
    if (url.searchParams.get('view') === 'plan') {
      await assertSiteAdmin();
      return json({ plan: await getPlanState() });
    }
    const [member, settings, platform] = await Promise.all([currentMember().catch(() => null), getSettings(), platformRow(contextDb).catch(() => null)]);
    // checkout: the site owner connected Stripe, so buyers can pay through the marketplace.
    const marketplace = {
      defaultCurrency: settings.defaultCurrency, siteCurrency: settings.siteCurrency, requireApproval: settings.requireApproval,
      requireSellerApproval: settings.requireSellerApproval, checkout: summarize(platform).configured,
    };
    if (!member) return json({ signedIn: false, marketplace });
    const [seller, cart] = await Promise.all([getSellerAccess(member.id), cartSummary(member.id).catch(() => ({ count: 0, listingIds: [] }))]);
    return json({ signedIn: true, memberId: member.id, name: member.name, photo: member.photo, marketplace, seller, cartCount: cart.count, cartListingIds: cart.listingIds });
  } catch (error) { return handleError(error); }
};
