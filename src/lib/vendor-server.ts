import { COLLECTIONS, HttpError, elevatedQuery, getSettings } from './server';
import { assertPayoutsReady, getPayoutAccess } from './stripe-server';
import type { SellerAccess, VendorStatus } from './vendor';

/* eslint-disable @typescript-eslint/no-explicit-any -- Wix Data items are schemaless records */
export type VendorApplicationItem = Record<string, any> & { _id: string };

export async function getVendorApplication(memberId: string): Promise<VendorApplicationItem | null> {
  const result = await elevatedQuery(COLLECTIONS.vendorApplications, { filter: { memberId }, paging: { limit: 1 } });
  return (result.items[0] as VendorApplicationItem | undefined) ?? null;
}

/**
 * Whether a member may post. When approval is required, only APPROVED applicants can sell.
 * Members who already listed before approval was introduced (no application, at least one
 * listing) are treated as approved, so turning the setting on doesn't lock out existing sellers.
 * Approved sellers must also finish Stripe onboarding when the marketplace requires it. The
 * payout status here is the stored one: this runs on every /api/me call, so it never calls Stripe.
 */
export async function getSellerAccess(memberId: string): Promise<SellerAccess> {
  const settings = await getSettings(), { requireSellerApproval } = settings;
  const [application, payouts] = await Promise.all([getVendorApplication(memberId), getPayoutAccess(memberId, { settings })]);
  let status: VendorStatus = (application?.status as VendorStatus | undefined) ?? 'NONE';
  if (status === 'NONE' && requireSellerApproval) {
    const listings = await elevatedQuery(COLLECTIONS.listings, { filter: { sellerId: memberId }, paging: { limit: 1 } });
    if (listings.items.length > 0) status = 'APPROVED';
  }
  const approved = !requireSellerApproval || status === 'APPROVED';
  return {
    required: requireSellerApproval,
    status,
    approved,
    payouts,
    canSell: approved && (!payouts.required || payouts.status === 'ACTIVE'),
    feedback: typeof application?.feedback === 'string' ? application.feedback : '',
    application: application ? {
      businessName: application.businessName ?? '', phone: application.phone ?? '', city: application.city ?? '',
      website: application.website ?? '', about: application.about ?? '',
    } : null,
  };
}

/** Throws 403 unless the member may create listings. */
export async function assertCanSell(memberId: string): Promise<void> {
  const access = await getSellerAccess(memberId);
  if (access.canSell) return;
  if (!access.approved) throw new HttpError(403, access.status === 'PENDING' ? 'api.applicationPending' : 'api.applyToSell');
  // The stored payout status may be stale (the seller just finished on Stripe): check Stripe before refusing.
  await assertPayoutsReady(memberId);
}
