import type { APIRoute } from 'astro';
import { COLLECTIONS, elevatedQuery, handleError, json } from '../../lib/server';
import { defaultCategories } from '../../lib/categories';

export const GET: APIRoute = async () => {
  try {
    const result = await elevatedQuery(COLLECTIONS.categories, { filter: { enabled: true }, sort: [{ fieldName: 'sortOrder', order: 'ASC' }], paging: { limit: 200 } });
    const categories = result.items
      .filter((item) => typeof item.slug === 'string' && item.slug)
      .map((item) => ({ slug: item.slug as string, title: String(item.title ?? item.slug), icon: String(item.icon ?? ''), sortOrder: Number(item.sortOrder ?? 0) }));
    return json({ categories: categories.length ? categories : defaultCategories });
  } catch (error) { return handleError(error); }
};
