import type { APIRoute } from 'astro';
import { assertMemberActive, cleanText, currentMemberId, handleError, json, readJson } from '../../lib/server';
import { contextDb } from '../../lib/stripe-server';
import { listSavedSearches, removeSavedSearch, saveSearch, updateSavedSearch } from '../../lib/saved-searches-server';
import type { SavedSearchParams } from '../../lib/saved-searches';

/** The member's saved searches, newest first. */
export const GET: APIRoute = async () => {
  try { return json({ searches: await listSavedSearches(contextDb, await currentMemberId()) }); }
  catch (error) { return handleError(error); }
};

/** Saves the browse filters: `{ name, params, alerts }`. Saving the same filters again returns the existing search. */
export const POST: APIRoute = async ({ request }) => {
  try {
    const memberId = await currentMemberId(); await assertMemberActive(memberId);
    const body = await readJson<{ name: string; params: Partial<Record<keyof SavedSearchParams, unknown>>; alerts: boolean }>(request);
    return json({ search: await saveSearch(contextDb, memberId, body) }, 201);
  } catch (error) { return handleError(error); }
};

/** Turns alerts on or off, or renames: `{ id, alerts, name }`. */
export const PATCH: APIRoute = async ({ request }) => {
  try {
    const memberId = await currentMemberId();
    const body = await readJson<{ id: string; alerts: boolean; name: string }>(request);
    return json({ search: await updateSavedSearch(contextDb, memberId, cleanText(body.id, 100), body) });
  } catch (error) { return handleError(error); }
};

/** `?id=` */
export const DELETE: APIRoute = async ({ url }) => {
  try {
    const memberId = await currentMemberId();
    await removeSavedSearch(contextDb, memberId, cleanText(url.searchParams.get('id'), 100));
    return json({ ok: true });
  } catch (error) { return handleError(error); }
};
