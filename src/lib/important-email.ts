import { httpClient } from '@wix/essentials';
import { appUrl } from './app-url';

/**
 * Seller notifications important enough to also go out by email (Wix Email Transmissions).
 * Everything else stays in-app only, in the member's "Updates" tab.
 */
export const IMPORTANT_EMAIL_KINDS = ['LISTING_APPROVED', 'LISTING_REJECTED', 'SELLER_SUSPENDED', 'SELLER_REINSTATED', 'VENDOR_APPROVED', 'VENDOR_REJECTED', 'ITEM_SOLD'] as const;
export type ImportantEmailKind = typeof IMPORTANT_EMAIL_KINDS[number];

export interface ImportantEmailInput {
  kind: ImportantEmailKind;
  /** Member ID of the seller to email. */
  memberId: string;
  listingTitle?: string;
  /** Rejection reason, or the admin's feedback on a seller application. */
  reason?: string;
}

/**
 * Asks the backend to email a seller. Called from the dashboard: sending an email
 * transmission needs the app identity, which only backend code can elevate to.
 */
export async function sendImportantEmail(input: ImportantEmailInput): Promise<void> {
  const response = await httpClient.fetchWithAuth(appUrl('/api/important-email'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({})) as { error?: string };
    throw new Error(data.error ?? `Email request failed (${response.status})`);
  }
}
