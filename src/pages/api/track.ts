import type { APIRoute } from 'astro';
import { cleanText, handleError, json, optionalMemberId, readJson } from '../../lib/server';
import { MAX_TRACKED_IDS, recordListingEvents } from '../../lib/listing-tracking-server';
import { runInBackground } from '../../backend/run-in-background';

const ids = (value: unknown) =>
  (Array.isArray(value) ? value : []).slice(0, MAX_TRACKED_IDS).map((id) => cleanText(id, 100)).filter(Boolean);

/**
 * Batched listing impressions and clicks from site widgets. Public: visitors need not sign in.
 * Responds at once; counting continues in the background.
 */
export const POST: APIRoute = async ({ request }) => {
  try {
    const body = await readJson<{ impressions: string[]; clicks: string[] }>(request);
    const impressions = ids(body.impressions), clicks = ids(body.clicks);
    const viewerId = await optionalMemberId();
    runInBackground('Record listing stats', () => recordListingEvents(impressions, clicks, viewerId));
    return json({ ok: true }, 202);
  } catch (error) { return handleError(error); }
};
