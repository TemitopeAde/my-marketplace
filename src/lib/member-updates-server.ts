/** In-app updates (the account's "Updates" tab) and their emails, for buyers and sellers alike. */
import { COLLECTIONS, translatorFor } from './server';
import type { AppOps } from './stripe-server';
import { emailSeller } from './seller-email-server';
import { sellerUpdateText, type SellerUpdateDetails } from './seller-notifications';
import { formatMoney } from './i18n/core';
import { MARKETPLACE_SELLER_ID } from './commerce';

export interface MemberUpdateOptions {
  listingId?: string;
  /** Also email the member (important updates only). */
  email?: boolean;
  /** An amount for the text, formatted here in the marketplace language. */
  money?: { amount: number; currency: string };
}

/**
 * Leaves an update for a member and, with `email`, emails them too. Best effort: a failure is
 * logged and never undoes the change that caused it.
 */
export async function notifyMember(ops: AppOps, memberId: string, details: SellerUpdateDetails, options: MemberUpdateOptions = {}): Promise<void> {
  // The Marketplace team isn't a member: what it needs to act on shows in the dashboard's Orders instead.
  if (!memberId || memberId === MARKETPLACE_SELLER_ID) return;
  try {
    const settings = (await ops.db.find(COLLECTIONS.settings))[0];
    const translator = await translatorFor(settings?.language);
    const full: SellerUpdateDetails = options.money
      ? { ...details, amount: formatMoney(translator.locale, options.money.amount, options.money.currency, translator.t('price.free')) }
      : details;
    const { title, message } = sellerUpdateText(full, translator.t);
    await ops.db.insert(COLLECTIONS.notifications, {
      memberId, listingId: options.listingId ?? '', kind: full.kind, listingTitle: full.listingTitle ?? '', reason: full.reason ?? '',
      amount: full.amount ?? '', search: full.search ?? '', title, message, read: false, createdAt: new Date(),
    }).catch((error) => console.error('[updates] Unable to add an update', full.kind, error));
    if (options.email) await emailSeller(ops, translator, memberId, full).catch((error) => console.error('[updates] Unable to email the member', full.kind, error));
  } catch (error) { console.error('[updates] Unable to notify the member', details.kind, error); }
}
