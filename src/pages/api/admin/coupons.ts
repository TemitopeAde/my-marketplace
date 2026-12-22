import type { APIRoute } from 'astro';
import { z } from 'zod';
import { assertSiteAdmin, COLLECTIONS, handleError, HttpError, json, readJson } from '../../../lib/server';
import { contextDb as db } from '../../../lib/stripe-server';
import { isCodeFormat, normalizeCode } from '../../../lib/discounts-server';
import { couponId, couponView, findCoupon } from '../../../lib/coupons-server';
import { COUPON_OWNER } from '../../../lib/coupons';
import { fromMinorUnits, MARKETPLACE_SELLER_ID, toMinorUnits } from '../../../lib/commerce';

const collection = COLLECTIONS.discountCodes;
const money = z.number().min(0).max(10000000);
const schema = z.object({
  code: z.string().transform(normalizeCode).refine(isCodeFormat),
  version: z.string(),
  active: z.boolean(),
  maxUses: z.number().int().min(0).max(100000),
  startsAt: z.iso.date().nullable(),
  expiresAt: z.iso.date().nullable(),
  rules: z.object({
    kind: z.enum(['PERCENT', 'FIXED']), value: money.positive(),
    minimum: money, maximum: money, currency: z.string(),
    perBuyer: z.number().int().min(0).max(100),
    scope: z.enum(['ALL', 'CATEGORY', 'SELLER', 'LISTING']), target: z.string().max(150),
  }),
});

async function validateRules(rules: z.infer<typeof schema>['rules'], active: boolean) {
  const { kind, value, currency, minimum, maximum, scope, target } = rules;
  if (kind === 'PERCENT' && (!Number.isInteger(value) || value > 90)) throw new HttpError(400, 'api.discountPercent', { max: 90 });
  if (kind === 'FIXED' && maximum) throw new HttpError(400, 'api.couponRules');
  if (currency || minimum || maximum || kind === 'FIXED') {
    const amounts = [minimum, maximum, kind === 'FIXED' ? value : 0];
    if (!/^[A-Z]{3}$/.test(currency) || amounts.some(n => fromMinorUnits(toMinorUnits(n, currency), currency) !== n)) {
      throw new HttpError(400, 'api.couponCurrency');
    }
  }
  if (scope === 'ALL') { rules.target = ''; return; }
  if (!target) throw new HttpError(400, 'api.couponTarget');
  // Pausing must still work if a listing or category was removed.
  if (!active || (scope === 'SELLER' && target === MARKETPLACE_SELLER_ID)) return;
  const matches = scope === 'CATEGORY'
    ? await db.find(COLLECTIONS.categories, { slug: target }, 1, true)
    : await db.find(COLLECTIONS.listings, scope === 'LISTING' ? { _id: target } : { sellerId: target }, 1, true);
  if (!matches.length) throw new HttpError(400, 'api.couponTarget');
}

export const GET: APIRoute = async () => {
  try {
    await assertSiteAdmin();
    const rows = await db.find(collection, { sellerId: COUPON_OWNER }, 1000, true);
    return json({ coupons: rows.map(couponView) });
  } catch (error) { return handleError(error); }
};

export const POST: APIRoute = async ({ request }) => {
  try {
    await assertSiteAdmin();
    const parsed = schema.safeParse(await readJson(request));
    if (!parsed.success) throw new HttpError(400, 'api.couponRules');
    const { code, rules, maxUses, active, version, startsAt, expiresAt } = parsed.data;
    const start = startsAt ? new Date(startsAt + 'T00:00:00Z') : null;
    const end = expiresAt ? new Date(expiresAt + 'T23:59:59.999Z') : null;
    if (end && ((start && end <= start) || (active && end.getTime() <= Date.now()))) throw new HttpError(400, 'api.discountExpiry');
    const existing = await findCoupon(db, code);
    if (!version && (existing || (await db.find(collection, { code }, 1, true)).length)) throw new HttpError(409, 'api.couponExists');
    if (version && (!existing || existing.couponVersion !== version)) throw new HttpError(409, 'api.couponChanged');
    await validateRules(rules, active);
    const fields = {
      couponRules: rules, startsAt: start, expiresAt: end, active, maxUses,
      couponVersion: crypto.randomUUID(), revision: crypto.randomUUID(),
    };
    if (!existing) {
      if ((await db.find(collection, { sellerId: COUPON_OWNER }, 1000, true)).length >= 1000) throw new HttpError(409, 'api.discountTooMany', { max: 1000 });
      const created = await db.insert(collection, {
        _id: couponId(code), sellerId: COUPON_OWNER, code, createdAt: new Date(), uses: 0, couponHolds: [], ...fields,
      });
      return json({ coupon: couponView(created) }, 201);
    }
    const saved = await db.set(collection, existing._id, fields, { revision: existing.revision }).catch(async error => {
      if ((await findCoupon(db, code))?.revision !== existing.revision) throw new HttpError(409, 'api.couponChanged');
      throw error;
    });
    if (saved.revision !== fields.revision) throw new HttpError(409, 'api.couponChanged');
    return json({ coupon: couponView(saved) });
  } catch (error) { return handleError(error); }
};
