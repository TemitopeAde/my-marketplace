/** Seller (vendor) applications: shared by the site widgets, the API routes and the dashboard. */

export type VendorStatus = 'NONE' | 'PENDING' | 'APPROVED' | 'REJECTED';

/** What a member needs to know about their right to post listings. */
export interface SellerAccess {
  /** Whether the marketplace makes members apply before posting. */
  required: boolean;
  status: VendorStatus;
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

/** Returns the first problem with an application, or null when it can be submitted. */
export function validateVendorApplication(input: Partial<VendorApplicationInput>): string | null {
  if (!input.businessName?.trim()) return 'Add your business or seller name';
  if (!input.city?.trim()) return 'Add the city you sell from';
  if ((input.about?.trim().length ?? 0) < 20) return 'Tell us what you plan to sell (at least 20 characters)';
  const website = input.website?.trim();
  if (website && !/^https?:\/\/\S+\.\S+/i.test(website)) return 'Website must start with http:// or https://';
  return null;
}
