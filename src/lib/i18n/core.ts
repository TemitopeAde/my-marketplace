import { intlTag, type Locale } from './locales';

/**
 * Message formatting shared by the dashboard, the site widgets, the editor and the backend.
 *
 * A message is a string with `{name}` placeholders, or, for text that depends on a number, an
 * object of CLDR plural forms (`one`, `few`, `many`, `other`, …) chosen with `params.count`.
 * Numbers passed as params are formatted for the language; pass years and IDs as strings.
 */
export type PluralForms = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };
export type Message = string | PluralForms;
export type Catalog = Record<string, Message>;

/** `{ html }` is inserted unescaped by `th()`; use it only for markup the code itself built. */
export type ParamValue = string | number | { html: string };
export type Params = Record<string, ParamValue>;

export function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>'"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[character] ?? character);
}

const cache = new Map<string, Intl.PluralRules | Intl.NumberFormat | Intl.DateTimeFormat | Intl.RelativeTimeFormat>();
function cached<T extends Intl.PluralRules | Intl.NumberFormat | Intl.DateTimeFormat | Intl.RelativeTimeFormat>(key: string, create: () => T): T {
  let value = cache.get(key) as T | undefined;
  if (!value) { value = create(); cache.set(key, value); }
  return value;
}

function pluralRules(locale: Locale): Intl.PluralRules {
  return cached(`plural:${locale}`, () => {
    try { return new Intl.PluralRules(intlTag(locale)); } catch { return new Intl.PluralRules('en'); }
  });
}

export function formatNumber(locale: Locale, value: number, options?: Intl.NumberFormatOptions): string {
  const key = `number:${locale}:${JSON.stringify(options ?? {})}`;
  try { return cached(key, () => new Intl.NumberFormat(intlTag(locale), options)).format(value); }
  catch { return String(value); }
}

export function formatDate(locale: Locale, value: Date | string | number | null | undefined, options: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'short', day: 'numeric' }): string {
  if (value === null || value === undefined || value === '') return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const key = `date:${locale}:${JSON.stringify(options)}`;
  try { return cached(key, () => new Intl.DateTimeFormat(intlTag(locale), options)).format(date); }
  catch { return date.toISOString().slice(0, 10); }
}

/** "3 days ago", "yesterday", in the language. `justNow` covers anything under a minute. */
export function formatTimeAgo(locale: Locale, value: Date | string | number | null | undefined, justNow: string): string {
  if (value === null || value === undefined || value === '') return '';
  const time = new Date(value).getTime();
  if (Number.isNaN(time)) return '';
  const seconds = Math.max(0, (Date.now() - time) / 1000);
  const units: [number, Intl.RelativeTimeFormatUnit][] = [[31536000, 'year'], [2592000, 'month'], [604800, 'week'], [86400, 'day'], [3600, 'hour'], [60, 'minute']];
  for (const [size, unit] of units) {
    if (seconds < size) continue;
    const count = Math.floor(seconds / size);
    try { return cached(`relative:${locale}`, () => new Intl.RelativeTimeFormat(intlTag(locale), { numeric: 'auto' })).format(-count, unit); }
    catch { return `${count} ${unit}`; }
  }
  return justNow;
}

/** "a, b and c" in the language. */
export function formatList(locale: Locale, values: string[]): string {
  try { return new Intl.ListFormat(intlTag(locale), { style: 'long', type: 'conjunction' }).format(values); }
  catch { return values.join(', '); }
}

/** A price in its currency, or `free` for 0. Without a currency, the plain amount. */
export function formatMoney(locale: Locale, price: number | null | undefined, currency: string | null | undefined, free: string): string {
  if (!price) return free;
  const digits = { maximumFractionDigits: price % 1 ? 2 : 0 };
  if (!currency) return formatNumber(locale, price, digits);
  try { return cached(`money:${locale}:${currency}:${digits.maximumFractionDigits}`, () => new Intl.NumberFormat(intlTag(locale), { style: 'currency', currency, ...digits })).format(price); }
  catch { return `${currency} ${price}`; }
}

/** Replaces `{name}` placeholders. With `escape`, the text and plain params are HTML-escaped. */
export function formatMessage(locale: Locale, message: Message, params: Params | undefined, escape?: (value: string) => string): string {
  const template = typeof message === 'string'
    ? message
    : message[pluralRules(locale).select(Number(params?.count ?? 0))] ?? message.other;
  return template.split(/(\{\w+\})/).map((part, index) => {
    if (index % 2 === 0) return escape ? escape(part) : part;
    const name = part.slice(1, -1), value = params?.[name];
    if (value === undefined) return escape ? escape(part) : part;
    if (typeof value === 'object') return value.html;
    const text = typeof value === 'number' ? formatNumber(locale, value) : value;
    return escape ? escape(text) : text;
  }).join('');
}

export interface Translator<K extends string = string> {
  readonly locale: Locale;
  /** Plain text, for textContent, attributes (escape them) and React. */
  t(key: K, params?: Params): string;
  /** HTML-escaped text for innerHTML templates; `{ html }` params are inserted as-is. */
  th(key: K, params?: Params): string;
  has(key: string): key is K;
}

/** Looks keys up in `catalogs` in order (the language first, English last); unknown keys print as-is. */
export function createTranslator<K extends string>(locale: Locale, catalogs: Catalog[]): Translator<K> {
  const find = (key: string): Message | undefined => {
    for (const catalog of catalogs) if (Object.prototype.hasOwnProperty.call(catalog, key)) return catalog[key];
    return undefined;
  };
  return {
    locale,
    t: (key, params) => formatMessage(locale, find(key) ?? key, params),
    th: (key, params) => formatMessage(locale, find(key) ?? key, params, escapeHtml),
    has: (key): key is K => find(key) !== undefined,
  };
}
