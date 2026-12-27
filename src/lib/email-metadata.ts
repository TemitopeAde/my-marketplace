/**
 * Wix Email Transmissions only accepts metadata values of 1-50 letters, digits or hyphens.
 * Turns a kind such as `VENDOR_APPROVED` into `vendor-approved`.
 */
export function emailMetadataValue(value: string): string {
  const cleaned = value.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/-{2,}/g, '-').replace(/^-|-$/g, '').slice(0, 50).replace(/-$/, '');
  return cleaned || 'email';
}
