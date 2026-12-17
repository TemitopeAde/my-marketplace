/** Sellers' own settings on their public profile: away mode. */
import { COLLECTIONS, HttpError, cleanText } from './server';
import type { PaymentsDb } from './stripe-server';

export const AWAY_MESSAGE_MAX = 200;

/** Sellers among `sellerIds` in away mode, with their note to buyers. */
export async function awaySellers(db: PaymentsDb, sellerIds: string[]): Promise<Map<string, string>> {
  const ids = [...new Set(sellerIds.filter(Boolean))];
  if (!ids.length) return new Map();
  const rows = await db.find(COLLECTIONS.profiles, { memberId: { $in: ids }, away: true }, ids.length);
  return new Map(rows.map((row) => [String(row.memberId), String(row.awayMessage ?? '')]));
}

export interface SellerSettings { away: boolean; awayMessage: string }

export async function getSellerSettings(db: PaymentsDb, memberId: string): Promise<SellerSettings> {
  const row = (await db.find(COLLECTIONS.profiles, { memberId }, 1, true))[0];
  return { away: row?.away === true, awayMessage: String(row?.awayMessage ?? '') };
}

/** Turns away mode on or off. The member's profile exists once they've listed or signed in to sell. */
export async function saveSellerSettings(db: PaymentsDb, memberId: string, input: Partial<SellerSettings>): Promise<SellerSettings> {
  const row = (await db.find(COLLECTIONS.profiles, { memberId }, 1, true))[0];
  if (!row) throw new HttpError(404, 'api.sellerNotFound');
  const fields = { away: input.away === true, awayMessage: cleanText(input.awayMessage, AWAY_MESSAGE_MAX) };
  await db.set(COLLECTIONS.profiles, row._id, fields);
  return fields;
}
