/** Seller (vendor) applications: shared by the site widgets, the API routes and the dashboard. */
import type { SiteKey } from './i18n/types';
import type { PayoutAccess } from './stripe';

export type VendorStatus = 'NONE' | 'PENDING' | 'APPROVED' | 'REJECTED';

/** What a member needs to know about their right to post listings. */
export interface SellerAccess {
  /** Whether the marketplace makes members apply before posting. */
  required: boolean;
  status: VendorStatus;
  /** Passed the application step: approved, or the marketplace doesn't require applications. */
  approved: boolean;
  /** Stripe Connect payout setup. Once approved, sellers must finish it when `payouts.required`. */
  payouts: PayoutAccess;
  /** True when the member may create listings now. */
  canSell: boolean;
  /** The admin's message from the last review, shown to the applicant. */
  feedback: string;
  application: VendorApplicationInput | null;
}

export interface VendorApplicationInput {
  businessName: string; phone: string; city: string; website: string; about: string;
}

export const VENDOR_LIMITS = { businessName: 120, phone: 40, city: 100, website: 300, about: 2000 } as const;

/** Returns the first problem with an application as a message key, or null when it can be submitted. */
export function validateVendorApplication(input: Partial<VendorApplicationInput>): SiteKey | null {
  if (!input.businessName?.trim()) return 'validation.vendorBusinessName';
  if (!input.city?.trim()) return 'validation.vendorCity';
  if ((input.about?.trim().length ?? 0) < 20) return 'validation.vendorAbout';
  const website = input.website?.trim();
  if (website && !/^https?:\/\/\S+\.\S+/i.test(website)) return 'validation.vendorWebsite';
  return null;
}
