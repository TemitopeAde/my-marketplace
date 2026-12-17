/** Saved searches: what a member saved from the browse page, and whether a listing matches it. Shared by site and backend. */
import { distanceKm, isValidCoordinates } from './geo';
import { keysMatch, listingSearchKeys, normalizeSearchText, queryWords } from './search-index';

export const MAX_SAVED_SEARCHES = 25;
export const SAVED_SEARCH_NAME_MAX = 80;
const CONDITIONS = ['NEW', 'LIKE_NEW', 'GOOD', 'FAIR', 'FOR_PARTS'];

/** The browse filters a saved search keeps. Empty strings and nulls mean "any". */
export interface SavedSearchParams {
  search: string; categoryId: string; subcategoryId: string; city: string; condition: string;
  minPrice: number | null; maxPrice: number | null;
  /** A radius search: the centre, how far, and the place name shown. */
  lat: number | null; lng: number | null; radiusKm: number; place: string;
}

export interface SavedSearchView { _id: string; name: string; params: SavedSearchParams; alerts: boolean; createdAt: string | null }

const text = (value: unknown, max: number) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const amount = (value: unknown): number | null => {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
};
const coordinate = (value: unknown): number | null => {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

/** The filters from untrusted input, with anything invalid left out. */
export function cleanSearchParams(input: Partial<Record<keyof SavedSearchParams, unknown>> | null | undefined): SavedSearchParams {
  const source = input ?? {};
  const lat = coordinate(source.lat), lng = coordinate(source.lng);
  const centred = isValidCoordinates({ latitude: lat, longitude: lng });
  const radiusKm = centred ? Math.min(Math.max(Number(source.radiusKm) || 0, 0), 1000) : 0;
  const condition = text(source.condition, 20);
  return {
    search: text(source.search, 100), categoryId: text(source.categoryId, 100), subcategoryId: text(source.subcategoryId, 100),
    city: radiusKm ? '' : text(source.city, 100), condition: CONDITIONS.includes(condition) ? condition : '',
    minPrice: amount(source.minPrice), maxPrice: amount(source.maxPrice),
    lat: radiusKm ? lat : null, lng: radiusKm ? lng : null, radiusKm, place: radiusKm ? text(source.place, 100) : '',
  };
}

/** Whether a search narrows anything at all: saving "everything" isn't useful. */
export const hasCriteria = (params: SavedSearchParams) =>
  Boolean(params.search || params.categoryId || params.city || params.condition || params.minPrice !== null || params.maxPrice !== null || params.radiusKm);

/** Whether a live listing matches a saved search. */
export function listingMatches(listing: Record<string, unknown>, params: SavedSearchParams): boolean {
  if (params.categoryId && listing.categoryId !== params.categoryId) return false;
  if (params.subcategoryId && listing.subcategoryId !== params.subcategoryId) return false;
  if (params.condition && listing.condition !== params.condition) return false;
  const price = Number(listing.price) || 0;
  if (params.minPrice !== null && price < params.minPrice) return false;
  if (params.maxPrice !== null && price > params.maxPrice) return false;
  if (params.city) {
    const wanted = normalizeSearchText(params.city);
    if (!normalizeSearchText(`${listing.city ?? ''} ${listing.location ?? ''}`).includes(wanted)) return false;
  }
  if (params.radiusKm && params.lat !== null && params.lng !== null) {
    const point = { latitude: Number(listing.latitude), longitude: Number(listing.longitude) };
    if (!isValidCoordinates(point) || distanceKm({ latitude: params.lat, longitude: params.lng }, point) > params.radiusKm) return false;
  }
  const words = queryWords(params.search);
  if (words.length) {
    const keys = Array.isArray(listing.searchKeys) && listing.searchKeys.length ? listing.searchKeys as string[] : listingSearchKeys(listing);
    if (!keysMatch(keys, words)) return false;
  }
  return true;
}

/** The browse page's URL parameters for a saved search. */
export function searchQueryString(params: SavedSearchParams): string {
  const query = new URLSearchParams();
  if (params.search) query.set('q', params.search);
  if (params.categoryId) query.set('category', params.categoryId);
  if (params.subcategoryId) query.set('subcategory', params.subcategoryId);
  if (params.city) query.set('city', params.city);
  if (params.condition) query.set('condition', params.condition);
  if (params.minPrice !== null) query.set('min', String(params.minPrice));
  if (params.maxPrice !== null) query.set('max', String(params.maxPrice));
  if (params.radiusKm && params.lat !== null && params.lng !== null) {
    query.set('area', `${params.lat},${params.lng},${params.radiusKm}`);
    if (params.place) query.set('place', params.place);
  }
  return query.toString();
}
