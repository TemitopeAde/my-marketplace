/**
 * Search that forgives typos and accents. Each listing stores `searchKeys`: the words of its title
 * and location, their beginnings (marked "^", so "iph" finds "iPhone") and the word with any one
 * letter left out (marked "~"). A search word matches a listing when one of its own variants is among
 * those keys, which catches one wrong, missing, extra or swapped letter ("iphnoe"). Words of eight
 * letters or more also store variants with up to two letters left out (marked "="), which catches two
 * mistakes ("furnitrue" is one, "fernitrue" two), and words of six or more their letters in alphabetical
 * order (marked "@"), which catches letters in the wrong places ("bycicle"). Both need the first and
 * last letter to be right; shorter words would match too many unrelated ones. Description words of five letters or more
 * allow one mistake. Scripts written without spaces (Chinese, Japanese) are split into pairs of
 * characters.
 *
 * Shared by the site, the backend and the dashboard: no server imports.
 */

const MAX_KEYS = 1500;
const MAX_DESCRIPTION_WORDS = 300;
const MIN_PREFIX = 3;
const MIN_FUZZY = 4;
const MIN_FUZZY_DESCRIPTION = 5;
const MIN_SCRAMBLED = 6;
const MIN_DOUBLE = 8;
const MAX_DOUBLE = 16;
const MAX_QUERY_WORDS = 8;
const FUZZY = '~';
const PREFIX = '^';
const DOUBLE = '=';
const SCRAMBLED = '@';
/** Stored with every listing's keys. Change it whenever the keys change, so older ones get rebuilt. */
const VERSION = '#2';
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

/** Lowercase, without accents, with anything that isn't a letter or digit turned into a space. */
export function normalizeSearchText(value: unknown): string {
  return String(value ?? '').normalize('NFKD').replace(/\p{M}+/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

/** Text without markup, for descriptions saved as rich text. */
const plainText = (value: unknown) => String(value ?? '').replace(/<[^>]*>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ');

/** The words of a text. Runs of characters from unspaced scripts become overlapping pairs. */
export function searchWords(value: unknown): string[] {
  const words: string[] = [];
  for (const word of normalizeSearchText(value).split(' ')) {
    if (!word) continue;
    if (!UNSPACED.test(word)) { words.push(word); continue; }
    const chars = [...word];
    if (chars.length === 1) words.push(word);
    for (let index = 0; index + 1 < chars.length; index++) words.push(chars[index] + chars[index + 1]);
  }
  return words;
}

function deletions(word: string): string[] {
  const chars = [...word], result = new Set<string>();
  for (let index = 0; index < chars.length; index++) result.add(chars.slice(0, index).join('') + chars.slice(index + 1).join(''));
  return [...result];
}

const length = (word: string) => [...word].length;

/**
 * Marked variants that allow two mistakes in a long word: up to two letters left out, and all letters
 * in alphabetical order. The first and last letter always stay in place.
 */
function twoMistakeKeys(word: string): string[] {
  const chars = [...word], size = chars.length;
  if (size < MIN_SCRAMBLED || size > MAX_DOUBLE) return [];
  const first = chars[0], last = chars[size - 1], middle = chars.slice(1, -1);
  const result = new Set([SCRAMBLED + first + [...middle].sort().join('') + last]);
  if (size >= MIN_DOUBLE) {
    result.add(DOUBLE + word);
    for (const once of deletions(middle.join(''))) {
      result.add(DOUBLE + first + once + last);
      for (const twice of deletions(once)) result.add(DOUBLE + first + twice + last);
    }
  }
  return [...result];
}

/** The text fields search reads. A whole listing record works too. */
export type ListingText = { title?: unknown; location?: unknown; city?: unknown; description?: unknown } | Record<string, unknown>;

/** The keys stored on a listing for search, most useful first: a very long text loses only typo variants. */
export function listingSearchKeys(listing: ListingText): string[] {
  const keys = new Set<string>();
  const add = (key: string) => { if (keys.size < MAX_KEYS && key) keys.add(key); };
  add(VERSION);
  const main = new Set([...searchWords(listing.title), ...searchWords(listing.city), ...searchWords(listing.location)]);
  for (const word of main) add(word);
  for (const word of main) {
    const chars = [...word];
    for (let size = MIN_PREFIX; size < chars.length; size++) add(PREFIX + chars.slice(0, size).join(''));
  }
  for (const word of main) if (length(word) >= MIN_FUZZY) for (const variant of deletions(word)) add(FUZZY + variant);
  const described = [...new Set(searchWords(plainText(listing.description)))].slice(0, MAX_DESCRIPTION_WORDS);
  for (const word of described) add(word);
  for (const word of main) for (const key of twoMistakeKeys(word)) add(key);
  for (const word of described) if (length(word) >= MIN_FUZZY_DESCRIPTION) for (const variant of deletions(word)) add(FUZZY + variant);
  return [...keys];
}

/** Whether a listing's stored keys exist and were made by this version of the search. */
export function hasCurrentSearchKeys(listing: Record<string, unknown>): boolean {
  return Array.isArray(listing.searchKeys) && listing.searchKeys.includes(VERSION);
}

/** The words of a search, at most a few, each at least two characters (or one unspaced character). */
export function queryWords(search: unknown): string[] {
  return [...new Set(searchWords(search))].filter((word) => length(word) >= 2 || UNSPACED.test(word)).slice(0, MAX_QUERY_WORDS);
}

/** The keys any of which a listing must have to match one search word. */
export function queryKeyOptions(word: string): string[] {
  const options = new Set([word]);
  if (length(word) >= MIN_PREFIX) options.add(PREFIX + word);
  if (length(word) >= MIN_FUZZY) {
    options.add(FUZZY + word);
    for (const variant of deletions(word)) { options.add(FUZZY + variant); if (length(variant) >= MIN_FUZZY - 1) options.add(variant); }
  }
  for (const key of twoMistakeKeys(word)) options.add(key);
  return [...options];
}

/** Whether a listing's keys match every word of a search. */
export function keysMatch(keys: readonly string[], words: readonly string[]): boolean {
  const set = new Set(keys);
  return words.every((word) => queryKeyOptions(word).some((option) => set.has(option)));
}

/**
 * How well a listing matches a search, for sorting by relevance: whole words in the title count
 * most, then word beginnings, then near spellings; the location and description count less, and a
 * near spelling found only in the description adds nothing.
 */
export function relevanceScore(listing: ListingText, words: readonly string[]): number {
  if (!words.length) return 0;
  const title = searchWords(listing.title), place = [...searchWords(listing.city), ...searchWords(listing.location)];
  const description = new Set(searchWords(plainText(listing.description)));
  const titleKeys = new Set(listingSearchKeys({ title: listing.title })), placeKeys = new Set(listingSearchKeys({ location: listing.location, city: listing.city }));
  let score = 0;
  for (const word of words) {
    if (title.includes(word)) score += 10;
    else if (title.some((each) => each.startsWith(word))) score += 6;
    else if (queryKeyOptions(word).some((option) => titleKeys.has(option))) score += 4;
    else if (place.includes(word)) score += 3;
    else if (queryKeyOptions(word).some((option) => placeKeys.has(option))) score += 2;
    else if (description.has(word)) score += 1;
  }
  // The whole search, as typed, in the title.
  if (words.length > 1 && normalizeSearchText(listing.title).includes(words.join(' '))) score += 5;
  return score;
}
