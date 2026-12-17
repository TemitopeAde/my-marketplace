import type { APIRoute } from 'astro';
import { assertMemberActive, cleanText, currentMemberId, handleError, json, readJson } from '../../lib/server';
import { contextDb } from '../../lib/stripe-server';
import { createCode, listCodes, removeCode, setCodeActive, type DiscountCodeInput } from '../../lib/discounts-server';

/* eslint-disable @typescript-eslint/no-explicit-any -- Wix Data items are schemaless records */
const toView = (row: Record<string, any>) => ({
  _id: String(row._id), code: String(row.code ?? ''), percentOff: Number(row.percentOff) || 0, maxUses: Number(row.maxUses) || 0,
  uses: Number(row.uses) || 0, active: row.active !== false, expiresAt: row.expiresAt ? new Date(row.expiresAt).toISOString() : null,
});

/** The seller's discount codes. */
export const GET: APIRoute = async () => {
  try { return json({ codes: (await listCodes(contextDb, await currentMemberId())).map(toView) }); }
  catch (error) { return handleError(error); }
};

/** A new code: `{ code, percentOff, maxUses, expiresAt }` (maxUses 0 = unlimited; expiresAt a date). */
export const POST: APIRoute = async ({ request }) => {
  try {
    const sellerId = await currentMemberId(); await assertMemberActive(sellerId);
    return json({ code: toView(await createCode(contextDb, sellerId, await readJson<DiscountCodeInput>(request))) }, 201);
  } catch (error) { return handleError(error); }
};

/** Pauses or resumes a code: `{ id, active }`. */
export const PATCH: APIRoute = async ({ request }) => {
  try {
    const sellerId = await currentMemberId();
    const body = await readJson<{ id: string; active: boolean }>(request);
    return json({ code: toView(await setCodeActive(contextDb, sellerId, cleanText(body.id, 100), body.active === true)) });
  } catch (error) { return handleError(error); }
};

/** `?id=` */
export const DELETE: APIRoute = async ({ url }) => {
  try {
    await removeCode(contextDb, await currentMemberId(), cleanText(url.searchParams.get('id'), 100));
    return json({ ok: true });
  } catch (error) { return handleError(error); }
};
