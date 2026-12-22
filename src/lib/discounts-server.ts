/**
 * Sellers' percentage discount codes. A buyer applies a code in their cart; it takes a percentage
 * off that seller's items (not shipping). Uses are counted
 * when an order is paid.
 */
import { COLLECTIONS, HttpError } from './server';
import { COUPON_OWNER } from './coupons';
import type { PaymentsDb } from './stripe-server';

/* eslint-disable @typescript-eslint/no-explicit-any -- Wix Data items are schemaless records */
type DataItem = Record<string, any> & { _id: string };

export const MAX_PERCENT_OFF = 90;
const CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]{2,19}$/;

export const normalizeCode = (value: unknown): string => String(value ?? '').trim().toUpperCase();
export const isCodeFormat = (code: string) => CODE_PATTERN.test(code);

const time = (value: unknown) => (value ? new Date(value as string).getTime() : 0);

/** A code a buyer can use now. */
export function codeIsUsable(row: DataItem | undefined, now = Date.now()): boolean {
  if (!row || row.active === false) return false;
  const percent = Number(row.percentOff);
  if (!(percent >= 1 && percent <= MAX_PERCENT_OFF)) return false;
  if (row.expiresAt && time(row.expiresAt) < now) return false;
  const max = Number(row.maxUses) || 0;
  return !max || (Number(row.uses) || 0) < max;
}

/** The code rows for these (sellerId, code) pairs, keyed by seller. */
export async function codesFor(db: PaymentsDb, wanted: { sellerId: string; code: string }[]): Promise<Map<string, DataItem>> {
  const pairs = wanted.filter((entry) => entry.sellerId && entry.code);
  if (!pairs.length) return new Map();
  const rows = await db.find(COLLECTIONS.discountCodes, { sellerId: { $in: [...new Set(pairs.map((entry) => entry.sellerId))] }, code: { $in: [...new Set(pairs.map((entry) => entry.code))] } }, 100, true);
  const result = new Map<string, DataItem>();
  for (const { sellerId, code } of pairs) {
    const row = rows.find((entry) => entry.sellerId === sellerId && entry.code === code);
    if (row) result.set(sellerId, row);
  }
  return result;
}

/** Counts one use of each code an order used. Best effort: a failed count never undoes the sale. */
export async function countUses(codes: { sellerId: string; code: string }[], db: PaymentsDb): Promise<void> {
  const rows = await codesFor(db, codes).catch(() => new Map<string, DataItem>());
  for (const row of rows.values()) {
    await db.increment(COLLECTIONS.discountCodes, row._id, 'uses', 1).catch((error) => console.error('[discounts] Unable to count a use', row.code, error));
  }
}

// ---------------------------------------------------------------------------------------------
// The seller's own codes

export interface DiscountCodeInput { code: string; percentOff: number; expiresAt?: string | null; maxUses?: number | null }

export async function listCodes(db: PaymentsDb, sellerId: string): Promise<DataItem[]> {
  const rows = await db.find(COLLECTIONS.discountCodes, { sellerId }, 100, true);
  return rows.sort((a, b) => time(b.createdAt) - time(a.createdAt));
}

export async function createCode(db: PaymentsDb, sellerId: string, input: Partial<DiscountCodeInput>): Promise<DataItem> {
  const code = normalizeCode(input.code);
  if (!isCodeFormat(code)) throw new HttpError(400, 'api.discountCodeFormat');
  const percentOff = Number(input.percentOff);
  if (!Number.isInteger(percentOff) || percentOff < 1 || percentOff > MAX_PERCENT_OFF) throw new HttpError(400, 'api.discountPercent', { max: MAX_PERCENT_OFF });
  const maxUses = input.maxUses == null || input.maxUses === 0 ? 0 : Number(input.maxUses);
  if (!Number.isInteger(maxUses) || maxUses < 0 || maxUses > 100000) throw new HttpError(400, 'api.discountMaxUses');
  const expires = input.expiresAt ? new Date(`${String(input.expiresAt).slice(0, 10)}T23:59:59Z`) : null;
  if (expires && Number.isNaN(expires.getTime())) throw new HttpError(400, 'api.discountExpiry');
  if ((await db.find(COLLECTIONS.discountCodes, { sellerId: { $in: [sellerId, COUPON_OWNER] }, code }, 1, true)).length) throw new HttpError(409, 'api.discountExists');
  if ((await db.find(COLLECTIONS.discountCodes, { sellerId }, 100, true)).length >= 50) throw new HttpError(409, 'api.discountTooMany', { max: 50 });
  return db.insert(COLLECTIONS.discountCodes, { sellerId, code, percentOff, expiresAt: expires, maxUses, uses: 0, active: true, createdAt: new Date() });
}

async function ownCode(db: PaymentsDb, sellerId: string, id: string): Promise<DataItem> {
  const row = (await db.find(COLLECTIONS.discountCodes, { _id: id, sellerId }, 1, true))[0];
  if (!row) throw new HttpError(404, 'api.discountNotFound');
  return row;
}

export async function setCodeActive(db: PaymentsDb, sellerId: string, id: string, active: boolean): Promise<DataItem> {
  const row = await ownCode(db, sellerId, id);
  return db.set(COLLECTIONS.discountCodes, row._id, { active });
}

export async function removeCode(db: PaymentsDb, sellerId: string, id: string): Promise<void> {
  const row = await ownCode(db, sellerId, id);
  await db.remove(COLLECTIONS.discountCodes, row._id);
}
