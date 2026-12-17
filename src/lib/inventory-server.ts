import { COLLECTIONS, HttpError } from './server';
import { hasLegacyHold, holdIsActive, inventoryFieldMatch, inventoryHolds, isStockQuantity, listingOptions, optionStock, sameHold, stockQuantity, type ListingOptions } from './inventory';
import type { PaymentsDb } from './stripe-server';

type ListingRow = Awaited<ReturnType<PaymentsDb['find']>>[number];
type Hold = ReturnType<typeof inventoryHolds>[number];

/**
 * Units that can be bought now: stock minus other checkouts' holds. With `option`, only that
 * option value's stock and holds count (and never more than the listing's total).
 */
export function availableStock(listing: ListingRow, now: number, ownTokens?: ReadonlySet<string>, memberId?: string | null, option?: string | null): number {
  const holds = inventoryHolds(listing).filter((hold) => holdIsActive(hold, now) && !ownTokens?.has(hold.token));
  const held = holds.reduce((count, hold) => count + hold.quantity, 0);
  const legacy = hasLegacyHold(listing, now) && (!memberId || listing.reservedFor !== memberId) ? 1 : 0;
  const total = Math.max(0, stockQuantity(listing) - held - legacy);
  const options = listingOptions(listing);
  if (!options || !option) return total;
  const heldForOption = holds.filter((hold) => hold.option === option).reduce((count, hold) => count + hold.quantity, 0);
  return Math.min(total, Math.max(0, optionStock(options, option) - heldForOption));
}

/** Each option value with what can be bought now. */
export function optionAvailability(listing: ListingRow, now: number, ownTokens?: ReadonlySet<string>, memberId?: string | null) {
  const options = listingOptions(listing);
  return options ? { name: options.name, values: options.values.map((entry) => ({ label: entry.label, available: availableStock(listing, now, ownTokens, memberId, entry.label) })) } : null;
}

const unsetLegacy = { reservedBy: '', reservedFor: '', reservedUntil: null };
const snapshotFields = ['inventoryRevision', 'stockQuantity', 'status', 'salePending', 'reservedBy', 'soldOrderId'] as const;
const sameSnapshot = (a: ListingRow, b: ListingRow) => snapshotFields.every((field) => (a[field] ?? null) === (b[field] ?? null));

async function readListing(db: PaymentsDb, id: string): Promise<ListingRow | undefined> {
  return (await db.find(COLLECTIONS.listings, { _id: id }, 1, true))[0];
}

/** The inventory revision serializes stock edits, holds and payment settlement on each listing. */
async function updateInventory(db: PaymentsDb, listing: ListingRow, fields: Record<string, unknown>): Promise<ListingRow | null> {
  const revision = crypto.randomUUID();
  const condition = Object.fromEntries(snapshotFields.map((field) => [field, inventoryFieldMatch(listing[field])]));
  try {
    const updated = await db.set(COLLECTIONS.listings, listing._id, { ...fields, inventoryRevision: revision }, condition);
    return updated?.inventoryRevision === revision ? updated : null;
  } catch (error) {
    // A failed condition can surface as an error. Confirm the row changed before retrying.
    const current = await readListing(db, listing._id);
    if (current?.inventoryRevision === revision) return current;
    if (!current || !sameSnapshot(current, listing)) return null;
    throw error;
  }
}

async function mutateInventory(db: PaymentsDb, id: string, decide: (listing: ListingRow) => { fields: Record<string, unknown>; result: boolean } | boolean): Promise<boolean> {
  for (let attempt = 0; attempt < 8; attempt++) {
    const listing = await readListing(db, id);
    if (!listing) return false;
    const change = decide(listing);
    if (typeof change === 'boolean') return change;
    if (await updateInventory(db, listing, change.fields)) return change.result;
  }
  throw new HttpError(409, 'api.inventoryChanged');
}

/**
 * Saves a new stock count (and, with options, each value's stock: `quantity` is then their sum).
 * Refuses less stock than open checkouts hold, overall or for any option value.
 */
export async function saveStock(db: PaymentsDb, listing: ListingRow, fields: Record<string, unknown>, quantity: number, expected?: number, options?: ListingOptions | null): Promise<ListingRow> {
  const now = Date.now();
  const active = inventoryHolds(listing).filter((hold) => holdIsActive(hold, now));
  const held = active.reduce((count, hold) => count + hold.quantity, 0) + Number(hasLegacyHold(listing, now));
  if (expected !== undefined && expected !== stockQuantity(listing)) throw new HttpError(409, 'api.inventoryChanged');
  if (quantity < held) throw new HttpError(409, 'api.stockHeld', { count: held });
  for (const entry of options?.values ?? []) {
    const heldForOption = active.filter((hold) => hold.option === entry.label).reduce((count, hold) => count + hold.quantity, 0);
    if (entry.stock < heldForOption) throw new HttpError(409, 'api.stockHeld', { count: heldForOption });
  }
  const saved = await updateInventory(db, listing, { ...fields, stockQuantity: quantity, ...(options !== undefined ? { options } : {}) });
  if (!saved) throw new HttpError(409, 'api.inventoryChanged');
  return saved;
}

export function reserveStock(db: PaymentsDb, id: string, hold: Hold): Promise<boolean> {
  return mutateInventory(db, id, (listing) => {
    const now = Date.now(), holds = inventoryHolds(listing);
    if (holds.some((entry) => sameHold(entry, hold.token, hold.option))) return true;
    if (listingOptions(listing) && !hold.option) return false;
    if (listing.status !== 'ACTIVE' || listing.salePending || availableStock(listing, now, undefined, undefined, hold.option) < hold.quantity) return false;
    return { fields: { inventoryHolds: [...holds.filter((entry) => entry.outcome || holdIsActive(entry, now)), hold] }, result: true };
  });
}

export function releaseStock(db: PaymentsDb, id: string, orderId: string, token: string, settled = false): Promise<boolean> {
  return mutateInventory(db, id, (listing) => {
    const holds = inventoryHolds(listing);
    const remaining = holds.filter((hold) => hold.token !== token || (hold.outcome && !settled));
    const legacy = listing.reservedBy === orderId;
    if (remaining.length === holds.length && !legacy) return true;
    return { fields: { inventoryHolds: remaining, ...(legacy ? unsetLegacy : {}) }, result: true };
  });
}

/** Only the order holding the units can consume them. Keep its marker until the order is saved. */
export function consumeStock(db: PaymentsDb, id: string, orderId: string, token: string, quantity: number, legacy: boolean, option?: string): Promise<boolean> {
  return mutateInventory(db, id, (listing) => {
    const holds = inventoryHolds(listing), ownHold = holds.find((hold) => sameHold(hold, token, option));
    if (ownHold?.outcome) return ownHold.outcome === 'FULFILLED';
    if (legacy && listing.soldOrderId === orderId) return true;
    if (!legacy && ownHold?.quantity !== quantity) return false;
    const now = new Date();
    const legacyReservation = listing.reservedBy === orderId;
    const options = listingOptions(listing);
    // This checkout's own holds (any option value) don't count against it.
    const own = new Set([token]);
    const optionAvailable = options && option ? availableStock({ ...listing, inventoryHolds: holds.filter((hold) => !sameHold(hold, token, option)) }, now.getTime(), undefined, null, option) : Infinity;
    const canFulfill = listing.status === 'ACTIVE' && (!options || Boolean(option)) && optionAvailable >= quantity
      && availableStock(listing, now.getTime(), own, legacyReservation ? listing.reservedFor : null) >= quantity;
    const remaining = stockQuantity(listing) - quantity;
    const outcome = canFulfill ? 'FULFILLED' : 'REFUNDED';
    const nextHolds = [...holds.filter((hold) => !sameHold(hold, token, option)), { token, quantity, until: 0, outcome, ...(option ? { option } : {}) } satisfies Hold];
    const nextOptions = options && option ? { ...options, values: options.values.map((entry) => (entry.label === option ? { ...entry, stock: Math.max(0, entry.stock - quantity) } : entry)) } : undefined;
    return { fields: {
      ...(canFulfill ? (isStockQuantity(listing.stockQuantity)
        ? { stockQuantity: remaining, ...(nextOptions ? { options: nextOptions } : {}) }
        : { status: 'SOLD', soldAt: now, salePending: false, soldOrderId: orderId }) : {}),
      inventoryHolds: nextHolds,
      ...(legacyReservation ? unsetLegacy : {}),
      updatedAt: now,
    }, result: canFulfill };
  });
}
