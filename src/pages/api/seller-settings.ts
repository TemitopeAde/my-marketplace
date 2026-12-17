import type { APIRoute } from 'astro';
import { assertMemberActive, currentMember, currentMemberId, ensureProfile, handleError, json, readJson } from '../../lib/server';
import { contextDb } from '../../lib/stripe-server';
import { getSellerSettings, saveSellerSettings, type SellerSettings } from '../../lib/seller-profile-server';

/** The seller's away mode: `{ away, awayMessage }`. */
export const GET: APIRoute = async () => {
  try { return json(await getSellerSettings(contextDb, await currentMemberId())); }
  catch (error) { return handleError(error); }
};

/** Turns away mode on or off. While away, buyers can't add the seller's items to their cart or make offers. */
export const PATCH: APIRoute = async ({ request }) => {
  try {
    const member = await currentMember(); await assertMemberActive(member.id);
    const body = await readJson<SellerSettings>(request);
    await ensureProfile(member);
    return json(await saveSellerSettings(contextDb, member.id, body));
  } catch (error) { return handleError(error); }
};
