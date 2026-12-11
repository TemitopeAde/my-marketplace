import type { APIRoute } from 'astro';
import { currentMember, getSettings, handleError, json } from '../../lib/server';
import { unreadTotal } from '../../lib/messaging';
import { getSellerAccess } from '../../lib/vendor-server';
import { cartCount } from '../../lib/commerce-server';
import { contextDb, platformRow, summarize } from '../../lib/stripe-server';

/** Who is signed in, the unread message and cart badge counts, and whether they may sell. Visitors get signedIn: false. */
export const GET: APIRoute = async () => {
  try {
    const [member, settings, platform] = await Promise.all([currentMember().catch(() => null), getSettings(), platformRow(contextDb).catch(() => null)]);
    // checkout: the site owner connected Stripe, so buyers can pay through the marketplace.
    const marketplace = {
      defaultCurrency: settings.defaultCurrency, siteCurrency: settings.siteCurrency, requireApproval: settings.requireApproval,
      requireSellerApproval: settings.requireSellerApproval, checkout: summarize(platform).configured,
    };
    if (!member) return json({ signedIn: false, unread: 0, marketplace });
    const [unread, seller, cart] = await Promise.all([unreadTotal(member.id), getSellerAccess(member.id), cartCount(member.id).catch(() => 0)]);
    return json({ signedIn: true, memberId: member.id, name: member.name, photo: member.photo, unread, marketplace, seller, cartCount: cart });
  } catch (error) { return handleError(error); }
};
