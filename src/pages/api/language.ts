import type { APIRoute } from 'astro';
import { getLanguage, json } from '../../lib/server';

/**
 * The language the site admin chose in the dashboard. Public: site widgets, editor components and
 * widget panels read it before rendering so every visitor sees the marketplace in that language.
 */
export const GET: APIRoute = async () => json({ language: await getLanguage({ fresh: true }) });
