export const MAX_STOCK_QUANTITY = 9999;

export function isStockQuantity(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= MAX_STOCK_QUANTITY;
}

export function stockQuantity(listing: { stockQuantity?: unknown; status?: unknown } | Record<string, unknown>): number {
  return isStockQuantity(listing.stockQuantity) ? listing.stockQuantity : listing.status === 'SOLD' ? 0 : 1;
}

export function orderQuantity(value: unknown): number {
  return isStockQuantity(value) && value > 0 ? value : 1;
}

/** A checkout's hold on units. `option` is the option value it holds, when the listing has options. */
type InventoryHold = { token: string; quantity: number; until: number; outcome?: 'FULFILLED' | 'REFUNDED'; option?: string };

/** Same checkout and same option value. */
export const sameHold = (hold: { token: string; option?: string }, token: string, option?: string | null) =>
  hold.token === token && (hold.option ?? '') === (option ?? '');

/**
 * One choice buyers make (e.g. Size), each value with its own stock. The listing's
 * `stockQuantity` is the sum of the values' stock.
 */
export interface ListingOptions { name: string; values: { label: string; stock: number }[] }
export const MAX_OPTION_VALUES = 30;
export const MAX_OPTION_TEXT = 40;

/** The listing's options when they're well formed, else null (no options). */
export function listingOptions(listing: { options?: unknown } | Record<string, unknown>): ListingOptions | null {
  const value = listing.options as { name?: unknown; values?: unknown } | null | undefined;
  if (!value || typeof value.name !== 'string' || !value.name.trim() || !Array.isArray(value.values) || !value.values.length) return null;
  const values = value.values
    .filter((entry): entry is { label: string; stock: number } => typeof entry?.label === 'string' && Boolean(entry.label.trim()) && isStockQuantity(entry.stock))
    .map((entry) => ({ label: entry.label.trim(), stock: entry.stock }));
  return values.length ? { name: value.name.trim(), values } : null;
}

/** Stock of one option value; 0 for a value the listing doesn't have. */
export function optionStock(options: ListingOptions, label: string): number {
  return options.values.find((entry) => entry.label === label)?.stock ?? 0;
}

/** How an option choice reads on carts, orders and Stripe receipts. */
export const optionText = (name: string, value: string) => (value ? `${name}: ${value}` : '');
type InventoryFields = { inventoryHolds?: unknown; inventoryRevision?: unknown; reservedBy?: unknown; reservedUntil?: unknown } | Record<string, unknown>;

export const inventoryHolds = (listing: InventoryFields): InventoryHold[] => Array.isArray(listing.inventoryHolds) ? listing.inventoryHolds : [];
export const holdIsActive = (hold: InventoryHold, now: number): boolean => !hold.outcome && hold.until > now;
export function hasLegacyHold(listing: InventoryFields, now: number): boolean {
  const until = listing.reservedUntil;
  const expires = until instanceof Date ? until.getTime() : typeof until === 'string' ? Date.parse(until) : 0;
  return Boolean(listing.reservedBy) && expires > now;
}
export const inventoryFieldMatch = (value: unknown) => value == null ? { $exists: false } : value;

/** Null while a checkout still owns units or is saving the result of a payment. */
export function inventoryRemovalCondition(listing: InventoryFields & { _id: string }): Record<string, unknown> | null {
  const now = Date.now();
  if (inventoryHolds(listing).some((hold) => hold.outcome || holdIsActive(hold, now)) || hasLegacyHold(listing, now)) return null;
  return { inventoryRevision: inventoryFieldMatch(listing.inventoryRevision), reservedBy: inventoryFieldMatch(listing.reservedBy) };
}
