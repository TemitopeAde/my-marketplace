import slugify from 'slugify';

/**
 * Readable, stable URL slugs for listing detail links, such as `mid-century-lounge-chair-k3x9qz`.
 * Created once, when the listing is created, and kept when the title changes so shared links
 * never break. The random suffix keeps two "iPhone 13" listings apart. Safe in browser and
 * server code: callers supply how to check whether a slug is already taken.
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

/** A slug for `title` that `isTaken` reports as free. */
export async function uniqueListingSlug(title: string, isTaken: (slug: string) => Promise<boolean>): Promise<string> {
  const base = slugBase(title);
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const slug = `${base}-${randomSuffix()}`;
    if (!(await isTaken(slug))) return slug;
  }
  return `${base}-${randomSuffix(10)}`;
}
