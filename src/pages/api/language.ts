import type { APIRoute } from 'astro';
import { getLanguage, json } from '../../lib/server';

/**
 * The language the site admin chose in the dashboard. Public: site widgets, editor components and
 * widget panels read it before rendering so every visitor sees the marketplace in that language.
 */
export const GET: APIRoute = async ({ request }) => {
  const startedAt = Date.now();
  console.info('[api/language] GET started', request.url);
  try {
    const language = await getLanguage({ fresh: true });
    console.info('[api/language] GET completed', { language, durationMs: Date.now() - startedAt });
    return json({ language });
  } catch (error) {
    console.error('[api/language] GET failed', { durationMs: Date.now() - startedAt, error });
    return json({ error: 'Unable to load marketplace language' }, 500);
  }
};
