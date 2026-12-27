import type { APIRoute } from 'astro';
import type { Category } from '../../lib/categories';
import { COLLECTIONS, elevatedQuery, handleError, json } from '../../lib/server';

export const GET: APIRoute = async () => {
  try {
    const categories: Category[] = [];
    const limit = 100;
    let offset = 0;
    while (true) {
      const result = await elevatedQuery(COLLECTIONS.categories, {
        sort: [{ fieldName: 'sortOrder', order: 'ASC' }, { fieldName: '_id', order: 'ASC' }],
        paging: { limit, offset },
      });
      for (const item of result.items) {
        // Match the dashboard toggle, including older records without an enabled flag.
        if (item.enabled === false || typeof item.slug !== 'string' || !item.slug) continue;
        categories.push({
          slug: item.slug,
          title: String(item.title ?? '').trim() || item.slug,
          icon: String(item.icon ?? ''),
          sortOrder: Number(item.sortOrder ?? 0),
          ...(item.parentSlug ? { parentSlug: String(item.parentSlug) } : {}),
        });
      }
      offset += result.items.length;
      if (result.items.length < limit) break;
    }
    return json({ categories, unconfigured: offset === 0 });
  } catch (error) {
    return handleError(error);
  }
};
