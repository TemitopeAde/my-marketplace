import slugify from 'slugify';
import { COLLECTIONS } from './collections';
import { elevatedQuery } from './server';

/**
 * Server-only: readable, stable URL slugs for listing detail links, such as
 * `mid-century-lounge-chair-k3x9qz`. The random suffix keeps two "iPhone 13" listings apart;
 * the slug is set once and kept when the title changes, so shared links never break.
 */

const MAX_BASE_LENGTH = 60;
const SUFFIX_ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789';

function randomSuffix(length = 6): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (byte) => SUFFIX_ALPHABET[byte % SUFFIX_ALPHABET.length]).join('');
}

export function slugBase(title: string): string {
  const base = slugify(title, { lower: true, strict: true, trim: true }).slice(0, MAX_BASE_LENGTH).replace(/-+$/, '');
  return base || 'listing';
}

/** A slug no other listing uses. */
export async function uniqueListingSlug(title: string): Promise<string> {
  const base = slugBase(title);
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const slug = `${base}-${randomSuffix()}`;
    const clash = await elevatedQuery(COLLECTIONS.listings, { filter: { slug }, paging: { limit: 1 } });
    if (!clash.items.length) return slug;
  }
  return `${base}-${randomSuffix(10)}`;
}
