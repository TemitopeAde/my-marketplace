import type { APIRoute } from 'astro';

const COUNTRIES_NOW_BASE_URL = 'https://countriesnow.space/api/v0.1';
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: {
    'Content-Type': 'application/json',
    'Cache-Control': status === 200 ? 'public, max-age=3600, s-maxage=86400' : 'no-store',
  },
});
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const text = (value: unknown) => typeof value === 'string' ? value.trim() : '';

async function upstream<T>(path: string, init?: RequestInit): Promise<{ data?: T; error?: unknown; msg?: unknown }> {
  const response = await fetch(`${COUNTRIES_NOW_BASE_URL}${path}`, {
    ...init,
    headers: { Accept: 'application/json', ...(init?.headers ?? {}) },
  });
  const raw = await response.text();
  let payload: unknown;
  try { payload = JSON.parse(raw); }
  catch { throw new Error('Location service returned invalid JSON'); }
  if (!response.ok || !isRecord(payload) || payload.error === true) {
    throw new Error(`Location service request failed: ${text(isRecord(payload) ? payload.msg : '') || response.status}`);
  }
  return payload as { data?: T; error?: unknown; msg?: unknown };
}

type Country = { name: string; iso2: string };
type State = { name: string; iso2: string };
type City = { name: string };
/** Lists already fetched, so repeated lookups don't run into the location service's rate limit. */
const cache = new Map<string, Promise<unknown>>();
function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const existing = cache.get(key) as Promise<T> | undefined;
  if (existing) return existing;
  const loading = load().catch((error) => { cache.delete(key); throw error; });
  cache.set(key, loading);
  return loading;
}

const countries = () => cached('countries', loadCountries);
const states = (countryCode: string) => cached(`states:${countryCode.toUpperCase()}`, () => loadStates(countryCode));
const cities = (countryCode: string, stateCode: string) => cached(`cities:${countryCode}:${stateCode}`.toUpperCase(), () => loadCities(countryCode, stateCode));

async function loadCountries(): Promise<Country[]> {
  const response = await upstream<unknown>('/countries/iso');
  if (!Array.isArray(response.data)) throw new Error('Location service returned no countries');
  return response.data.map((item) => ({
    name: text(isRecord(item) ? item.name : ''),
    iso2: text(isRecord(item) ? item.Iso2 || item.iso2 : '').toUpperCase(),
  })).filter((item) => item.name && /^[A-Z]{2}$/.test(item.iso2));
}

async function countryName(code: string): Promise<string> {
  const match = (await countries()).find((item) => item.iso2 === code.toUpperCase());
  if (!match) throw new Error('Country not found');
  return match.name;
}

async function loadStates(countryCode: string): Promise<State[]> {
  const name = await countryName(countryCode);
  const response = await upstream<{ states?: unknown }>(`/countries/states/q?country=${encodeURIComponent(name)}`);
  const entries = isRecord(response.data) ? response.data.states : undefined;
  if (!Array.isArray(entries)) throw new Error('Location service returned no states');
  return entries.map((item) => ({
    name: text(isRecord(item) ? item.name : ''),
    iso2: text(isRecord(item) ? item.state_code : '').toUpperCase(),
  })).filter((item) => item.name && item.iso2);
}

async function loadCities(countryCode: string, stateCode: string): Promise<City[]> {
  const name = await countryName(countryCode);
  const state = (await states(countryCode)).find((item) => item.iso2 === stateCode.toUpperCase());
  if (!state) throw new Error('State not found');
  const response = await upstream<unknown>('/countries/state/cities', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ country: name, state: state.name }),
  });
  if (!Array.isArray(response.data)) throw new Error('Location service returned no cities');
  return response.data.map((item) => ({ name: text(isRecord(item) ? item.name : item) })).filter((item) => item.name);
}

export const GET: APIRoute = async ({ request }) => {
  const url = new URL(request.url);
  const type = url.searchParams.get('type');
  const country = text(url.searchParams.get('country'));
  const state = text(url.searchParams.get('state'));
  try {
    if (type === 'countries') return json(await countries());
    if (type === 'states' && /^[A-Za-z]{2}$/.test(country)) return json(await states(country));
    if (type === 'cities' && /^[A-Za-z]{2}$/.test(country) && /^[A-Za-z0-9-]{1,8}$/.test(state)) return json(await cities(country, state));
    return json({ error: 'Invalid location lookup parameters' }, 400);
  } catch (error) {
    console.error('[location] CountriesNow request failed:', error);
    return json({ error: error instanceof Error ? error.message : 'Location lookup failed' }, 502);
  }
};
