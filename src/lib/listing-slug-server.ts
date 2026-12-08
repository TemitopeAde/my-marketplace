import { COLLECTIONS } from './collections';
import { uniqueListingSlug } from './listing-slug';
import { elevatedQuery } from './server';

/** Server-only: a new, unused listing slug for `title`. */
export function createListingSlug(title: string): Promise<string> {
  return uniqueListingSlug(title, async (slug) => {
    const clash = await elevatedQuery(COLLECTIONS.listings, { filter: { slug }, paging: { limit: 1 } });
    return clash.items.length > 0;
  });
}
