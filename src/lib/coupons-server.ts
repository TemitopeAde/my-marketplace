import { COLLECTIONS, HttpError } from './server';
import type { PaymentsDb, StripePlatform } from './stripe-server';
import { COUPON_OWNER, couponStatus, type Coupon } from './coupons';
import type { SiteKey } from './i18n/types';

type Row = Awaited<ReturnType<PaymentsDb['insert']>>;
type Hold = { orderId: string; buyerId: string; until: number };
const holdsOf = (row: Row): Hold[] => row.couponHolds ?? [];
const iso = (date: string | Date | null) => date ? new Date(date).toISOString() : null;
const collection = COLLECTIONS.discountCodes;

export const couponId = (code: string) => 'coupon-' + code;
export const couponView = (row: Row): Coupon => ({
  code: row.code, rules: row.couponRules, startsAt: iso(row.startsAt), expiresAt: iso(row.expiresAt),
  maxUses: row.maxUses, uses: row.uses, reserved: holdsOf(row).length, active: row.active, version: row.couponVersion,
});

export async function findCoupon(db: PaymentsDb, code: string) {
  return (await db.find(collection, { _id: couponId(code), sellerId: COUPON_OWNER }, 1, true))[0];
}

/** Count paid orders and unsettled reservations once, even while the webhook is running. */
export async function couponUnavailable(db: PaymentsDb, row: Row, buyerId: string, preview = false): Promise<SiteKey | null> {
  const coupon = couponView(row);
  if (couponStatus(coupon) !== 'active') return 'api.couponInactive';
  const holds = holdsOf(row).filter(hold => !preview || hold.buyerId !== buyerId);
  if (coupon.maxUses && coupon.uses + holds.length >= coupon.maxUses) return 'api.couponLimit';
  const limit = coupon.rules.perBuyer;
  if (limit) {
    const paid = await db.find(COLLECTIONS.orders, { buyerId, couponId: row._id, status: { $in: ['PAID', 'REFUNDED'] } }, limit, true);
    const ids = new Set(paid.map(order => order._id));
    for (const hold of holds) if (hold.buyerId === buyerId) ids.add(hold.orderId);
    if (ids.size >= limit) return 'api.couponBuyerLimit';
  }
  return null;
}

// Serialize reservations and settlements on the same revision. Admin edits also change it.
async function updateHolds(db: PaymentsDb, id: string, decide: (row: Row) => Promise<{ couponHolds: Hold[]; uses: number } | null>) {
  for (let attempt = 0; attempt < 8; attempt++) {
    const row = (await db.find(collection, { _id: id, sellerId: COUPON_OWNER }, 1, true))[0];
    if (!row) throw new HttpError(409, 'api.discountNotFound');
    const change = await decide(row);
    if (!change) return;
    const revision = crypto.randomUUID();
    try {
      const saved = await db.set(collection, id, { ...change, revision }, { revision: row.revision });
      if (saved.revision === revision) return;
    } catch (error) {
      const current = (await db.find(collection, { _id: id }, 1, true))[0];
      if (current?.revision === revision) return;
      if (current?.revision === row.revision) throw error;
    }
  }
  throw new HttpError(409, 'api.couponChanged');
}

export async function reserveCoupon(db: PaymentsDb, order: Row, version: string) {
  await updateHolds(db, order.couponId, async row => {
    const holds = holdsOf(row);
    if (holds.some(hold => hold.orderId === order._id)) return null;
    if (row.couponVersion !== version) throw new HttpError(409, 'api.couponChanged');
    const error = await couponUnavailable(db, row, order.buyerId);
    if (error) throw new HttpError(409, error);
    const hold = { orderId: order._id, buyerId: order.buyerId, until: new Date(order.expiresAt).getTime() };
    return { couponHolds: [...holds, hold], uses: row.uses };
  });
}

/** Only the transition from reserved to paid increments uses. Webhook retries are harmless. */
export async function finishCoupon(db: PaymentsDb, order: Row, paid: boolean) {
  if (!order.couponId) return;
  await updateHolds(db, order.couponId, async row => {
    const holds = holdsOf(row);
    const remaining = holds.filter(hold => hold.orderId !== order._id);
    if (holds.length === remaining.length) return null;
    return { couponHolds: remaining, uses: row.uses + (paid ? 1 : 0) };
  });
}

/** If an expiry webhook was missed, check Stripe before reusing a slot.
 * A completed session can still be awaiting a delayed payment. */
export async function reconcileCoupon(db: PaymentsDb, row: Row, platform: () => Promise<StripePlatform>) {
  const overdue = holdsOf(row).filter(hold => hold.until < Date.now()).slice(0, 10);
  if (!overdue.length) return row;
  const orders = await db.find(COLLECTIONS.orders, { _id: { $in: overdue.map(hold => hold.orderId) } }, overdue.length, true);
  let connection: Promise<StripePlatform> | undefined;
  for (const order of orders) {
    if (order.status === 'PENDING' && order.checkoutSessionId) {
      connection ??= platform();
      const session = await connection.then(p => p.stripe.checkout.sessions.retrieve(order.checkoutSessionId)).catch(() => null);
      if (session?.status !== 'expired') continue;
    }
    // The redirect URL is returned only after the session ID is saved. An overdue
    // checkout without one couldn't have reached the buyer.
    await finishCoupon(db, order, order.status === 'PAID' || order.status === 'REFUNDED');
  }
  return findCoupon(db, row.code);
}
