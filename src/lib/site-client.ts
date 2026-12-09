import { httpClient } from '@wix/essentials';
import { location } from '@wix/site-location';
import { authentication } from '@wix/site-members';

import { friendlyErrorMessage, NETWORK_MESSAGE, SERVER_MESSAGE } from './friendly-error';
import { PAGES } from './pages';
import { defaultCategories } from './categories';

export { PAGES };

export class ApiClientError extends Error {
  constructor(public status: number, message: string, public code?: string) { super(message); }
  get needsSignIn() { return this.status === 401; }
}

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  let response: Response;
  try {
    response = await httpClient.fetchWithAuth(new URL(path, import.meta.url).href, {
      method: init.method ?? 'GET',
      headers: init.body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch (error) {
    // The request never reached the server (offline, blocked, DNS, CORS): status 0.
    console.error(`Request to ${path} failed`, error);
    throw new ApiClientError(0, NETWORK_MESSAGE, 'NETWORK_ERROR');
  }
  const data = await response.json().catch(() => ({})) as T & { error?: string; code?: string };
  if (!response.ok) {
    const message = response.status >= 500 ? SERVER_MESSAGE : friendlyErrorMessage(new ApiClientError(response.status, data.error ?? ''));
    throw new ApiClientError(response.status, message, data.code);
  }
  return data;
}

/** Opens the Wix login dialog. Resolves true once the visitor is signed in. */
export async function promptSignIn(): Promise<boolean> {
  try { await authentication.promptLogin({ mode: 'login' }); return true; } catch { return false; }
}

/** Runs an action; when it fails because the visitor is signed out, asks them to sign in and retries once. */
export async function withSignIn<T>(action: () => Promise<T>): Promise<T> {
  try { return await action(); } catch (error) {
    if (error instanceof ApiClientError && error.needsSignIn && await promptSignIn()) return action();
    throw error;
  }
}

export const go = (path: string) => void location.to(path);

/**
 * Sends clicks on internal links inside `root` through Wix location (`go`) instead of a full
 * browser page load. Links whose own handler already navigated (preventDefault) are skipped,
 * as are new-tab clicks and external links. Call once per widget element.
 */
export function routeLinksThroughWix(root: HTMLElement): void {
  if (root.dataset.wixLinks) return;
  root.dataset.wixLinks = 'true';
  root.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = (event.target as Element | null)?.closest?.('a[href]');
    if (!link || !root.contains(link) || link.hasAttribute('target') || link.hasAttribute('download')) return;
    const href = link.getAttribute('href') ?? '';
    if (!href.startsWith('/') || href.startsWith('//')) return;
    event.preventDefault();
    go(href);
  });
}
/** Listing detail link: by slug when the listing has one, otherwise by ID (both resolve). */
export const listingUrl = (listing: string | { _id: string; slug?: string }) => {
  if (typeof listing !== 'string' && listing.slug) return `${PAGES.listing}?slug=${encodeURIComponent(listing.slug)}`;
  return `${PAGES.listing}?id=${encodeURIComponent(typeof listing === 'string' ? listing : listing._id)}`;
};
export const sellerUrl = (id: string) => `${PAGES.seller}?id=${encodeURIComponent(id)}`;
export const accountUrl = (tab: 'inbox' | 'selling' | 'saved', conversationId?: string) => `${PAGES.account}?tab=${tab}${conversationId ? `&c=${encodeURIComponent(conversationId)}` : ''}`;

export async function queryParam(name: string): Promise<string> {
  try {
    const query = await location.query() as Record<string, unknown>;
    const value = query[name];
    return typeof value === 'string' ? value : '';
  } catch { return ''; }
}

/** Reads an id from ?id=… or from a /<prefix>/<id> path. */
export async function pageId(prefix: string): Promise<string> {
  const fromQuery = await queryParam('id');
  if (fromQuery) return fromQuery;
  try {
    const segments = (await location.path()).map((segment) => segment.trim()).filter(Boolean);
    const index = segments.findIndex((segment) => segment.toLowerCase() === prefix);
    return index >= 0 && segments[index + 1] ? decodeURIComponent(segments[index + 1]) : '';
  } catch { return ''; }
}

export async function pageUrl(): Promise<string> {
  try { return await location.url(); } catch { return window.location.href; }
}

export function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>'"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[character] ?? character);
}

/** Price in its listing's currency. A listing without one shows the plain amount rather than a guessed currency. */
export function formatPrice(price?: number, currency?: string): string {
  if (!price) return 'Free';
  const digits = { maximumFractionDigits: price % 1 ? 2 : 0 };
  if (!currency) return new Intl.NumberFormat(undefined, digits).format(price);
  try { return new Intl.NumberFormat(undefined, { style: 'currency', currency, ...digits }).format(price); }
  catch { return `${currency} ${price}`; }
}

export function timeAgo(value?: string | Date | null): string {
  if (!value) return '';
  const seconds = Math.max(0, (Date.now() - new Date(value).getTime()) / 1000);
  const units: [number, string][] = [[31536000, 'year'], [2592000, 'month'], [604800, 'week'], [86400, 'day'], [3600, 'hour'], [60, 'minute']];
  for (const [size, unit] of units) if (seconds >= size) { const count = Math.floor(seconds / size); return `${count} ${unit}${count > 1 ? 's' : ''} ago`; }
  return 'just now';
}

export const CONDITION_LABELS: Record<string, string> = { NEW: 'New', LIKE_NEW: 'Used – like new', GOOD: 'Used – good', FAIR: 'Used – fair', FOR_PARTS: 'For parts' };
export const DELIVERY_LABELS: Record<string, string> = { PICKUP: 'Local pickup', SHIPPING: 'Shipping', BOTH: 'Pickup or shipping' };

export function stars(rating: number | null | undefined): string {
  const value = Math.round(rating ?? 0);
  return '★★★★★'.slice(0, value) + '☆☆☆☆☆'.slice(0, 5 - value);
}

export interface Category { slug: string; title: string; icon: string; parentSlug?: string }
let categoriesPromise: Promise<Category[]> | null = null;
export function loadCategories(): Promise<Category[]> {
  // Fall back to the built-in categories so listing forms always have something to choose from.
  categoriesPromise ??= api<{ categories: Category[] }>('/api/categories')
    .then((data) => (data.categories?.length ? data.categories : defaultCategories))
    .catch((error) => { console.warn('Unable to load categories', error); categoriesPromise = null; return defaultCategories; });
  return categoriesPromise;
}

export interface ListingSummary {
  _id: string; slug?: string; title?: string; price?: number; currency?: string; city?: string; coverImage?: string; images?: string[];
  status?: string; salePending?: boolean; distanceKm?: number;
}

export function listingImage(listing: { coverImage?: string; images?: string[] }): string {
  return listing.coverImage || listing.images?.[0] || '';
}

/** A message safe to show visitors: never raw browser text such as "Failed to fetch". */
export function errorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  return friendlyErrorMessage(error, fallback);
}

// ───────────────────────────── Location ─────────────────────────────

export interface Place { latitude: number; longitude: number; label: string }

/** The device's position, if the visitor allows it. */
export function currentPosition(): Promise<Place> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('Location is not supported on this device.'));
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({ latitude: position.coords.latitude, longitude: position.coords.longitude, label: 'Current location' }),
      (error) => reject(new Error(error.code === error.PERMISSION_DENIED ? 'Allow location access to search near you.' : 'Unable to find your location.')),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 },
    );
  });
}

const GEOCODE_CACHE_KEY = 'mp-geocode-cache';

/**
 * Turns a typed place ("Yaba, Lagos") into coordinates using OpenStreetMap's Nominatim service.
 * Called only on an explicit action (search / publish), never per keystroke, and cached per browser,
 * per Nominatim's usage policy. Returns null when nothing matches.
 */
export async function geocode(query: string): Promise<Place | null> {
  const key = query.trim().toLowerCase();
  if (key.length < 2) return null;
  let cache: Record<string, Place | null> = {};
  try { cache = JSON.parse(localStorage.getItem(GEOCODE_CACHE_KEY) ?? '{}'); } catch { /* start fresh */ }
  if (key in cache) return cache[key];
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(query.trim())}`;
  const response = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error('Location search is unavailable right now.');
  const [match] = await response.json() as { lat: string; lon: string; display_name: string }[];
  const place = match ? { latitude: Number(match.lat), longitude: Number(match.lon), label: match.display_name.split(',').slice(0, 2).join(',').trim() } : null;
  try { localStorage.setItem(GEOCODE_CACHE_KEY, JSON.stringify({ ...cache, [key]: place })); } catch { /* storage full or blocked */ }
  return place;
}

const SAVED_AREA_KEY = 'mp-search-area';
export interface SearchArea extends Place { radiusKm: number }
export function loadSearchArea(): SearchArea | null {
  try { const area = JSON.parse(localStorage.getItem(SAVED_AREA_KEY) ?? 'null') as SearchArea | null; return area && Number.isFinite(area.latitude) ? area : null; } catch { return null; }
}
export function saveSearchArea(area: SearchArea | null): void {
  try { if (area) localStorage.setItem(SAVED_AREA_KEY, JSON.stringify(area)); else localStorage.removeItem(SAVED_AREA_KEY); } catch { /* storage blocked */ }
}

export function formatDistance(km?: number): string {
  if (km === undefined || km === null || !Number.isFinite(km)) return '';
  return km < 1 ? '< 1 km away' : `${km < 10 ? km.toFixed(1) : Math.round(km)} km away`;
}

/** OpenStreetMap embed of the area around an approximate position, with no pin on the exact spot. */
export function mapEmbedUrl(latitude: number, longitude: number, spanDegrees = 0.03): string {
  const bbox = [longitude - spanDegrees, latitude - spanDegrees * 0.6, longitude + spanDegrees, latitude + spanDegrees * 0.6].map((value) => value.toFixed(4)).join(',');
  return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik`;
}

// ──────────────────────── In-browser message alerts ────────────────────────

const UNREAD_POLL_MS = 30000;
const LAST_UNREAD_KEY = 'mp-last-unread';

export const browserAlertsSupported = () => typeof Notification !== 'undefined';
export const browserAlertsEnabled = () => browserAlertsSupported() && Notification.permission === 'granted';

export async function enableBrowserAlerts(): Promise<boolean> {
  if (!browserAlertsSupported()) return false;
  return (await Notification.requestPermission()) === 'granted';
}

/**
 * Polls the signed-in member's unread count while the page is open. Calls onCount with every value and,
 * when it goes up and alerts are allowed, shows a browser notification. The last count is shared
 * between tabs and widgets so one new message alerts once. Returns a function that stops polling.
 */
export function watchUnread(onCount: (unread: number) => void): () => void {
  let stopped = false;
  const check = async () => {
    if (stopped) return;
    try {
      const me = await api<{ signedIn: boolean; unread: number }>('/api/me');
      if (stopped || !me.signedIn) return;
      onCount(me.unread);
      const previous = Number(localStorage.getItem(LAST_UNREAD_KEY) ?? '0');
      localStorage.setItem(LAST_UNREAD_KEY, String(me.unread));
      if (me.unread > previous && browserAlertsEnabled()) {
        const notification = new Notification('New Marketplace message', { body: `You have ${me.unread} unread message${me.unread === 1 ? '' : 's'}.`, tag: 'marketplace-unread' });
        notification.onclick = () => { window.focus(); go(accountUrl('inbox')); notification.close(); };
      }
    } catch { /* try again on the next tick */ }
  };
  void check();
  const timer = window.setInterval(() => void check(), UNREAD_POLL_MS);
  return () => { stopped = true; window.clearInterval(timer); };
}
