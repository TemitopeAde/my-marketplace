import enSite from './catalog/en/site';
import { createTranslator, formatDate as formatDateIn, formatList as formatListIn, formatMoney, formatNumber as formatNumberIn, formatTimeAgo, type Catalog, type Params } from './core';
import { DEFAULT_LOCALE, textDirection, toLocale, type Locale } from './locales';
import type { MessageKey } from './types';

export { LOCALES, DEFAULT_LOCALE, isLocale, textDirection, type Locale } from './locales';
export { escapeHtml, type Params } from './core';
export type { MessageKey, SiteKey, DashboardKey } from './types';

/**
 * The language the current page (dashboard, widget, panel or editor preview) is shown in.
 * Everything that reads `t()` uses the current language. React code re-renders through `useLocale()`.
 */

type CatalogLoader = (locale: Locale) => Promise<Catalog | null>;
type CatalogSource = { english: Catalog; load: CatalogLoader };

/** Translations other than English are loaded on demand, so a visitor downloads one language. */
const siteFiles = import.meta.glob<Catalog>(['./catalog/*/site.ts', '!./catalog/en/site.ts'], { import: 'default' });

export const siteCatalogSource: CatalogSource = {
  english: enSite,
  load: (locale) => siteFiles[`./catalog/${locale}/site.ts`]?.() ?? Promise.resolve(null),
};

let translator = createTranslator<MessageKey>(DEFAULT_LOCALE, [enSite]);
let request = 0;
const listeners = new Set<() => void>();

/** Applies translations that are already available, with English site strings as a fallback. */
export function applyLanguage(locale: Locale, catalogs: Catalog[]): void {
  request += 1;
  translator = createTranslator<MessageKey>(locale, [...catalogs, enSite]);
  listeners.forEach((listener) => listener());
}

/** Loads site translations on demand. A newer switch wins over an older one still loading. */
export async function setLanguage(value: unknown): Promise<Locale> {
  const locale = toLocale(value), current = ++request;
  const translated = locale === DEFAULT_LOCALE ? null : await siteCatalogSource.load(locale).catch((error: unknown) => {
    console.warn(`Unable to load the ${locale} translations; using English`, error);
    return null;
  });
  if (current !== request) return translator.locale;
  applyLanguage(locale, translated ? [translated] : []);
  return locale;
}

export const getLocale = (): Locale => translator.locale;
export const getDirection = () => textDirection(translator.locale);

/** Called whenever the language changes. Returns an unsubscribe function. */
export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Text in the current language. */
export const t = (key: MessageKey, params?: Params): string => translator.t(key, params);
/** HTML-escaped text in the current language, for innerHTML templates. */
export const th = (key: MessageKey, params?: Params): string => translator.th(key, params);
export const isMessageKey = (value: unknown): value is MessageKey => typeof value === 'string' && translator.has(value);
/** Translates `value` when it is a message key (e.g. a validation message), else returns it unchanged. */
export const translateKey = (value: string, params?: Params): string => (isMessageKey(value) ? t(value, params) : value);

export const formatNumber = (value: number, options?: Intl.NumberFormatOptions) => formatNumberIn(translator.locale, value, options);
export const formatList = (values: string[]) => formatListIn(translator.locale, values);
export const formatDate = (value: Date | string | number | null | undefined, options?: Intl.DateTimeFormatOptions) => formatDateIn(translator.locale, value, options);
export const timeAgo = (value: Date | string | number | null | undefined) => formatTimeAgo(translator.locale, value, t('time.justNow'));
export const formatPrice = (price?: number | null, currency?: string | null) => formatMoney(translator.locale, price, currency, t('price.free'));
/** Clicks as a share of impressions, e.g. "3.2%"; a dash when there were none. */
export const clickRate = (clicks: number, impressions: number) => (impressions ? formatNumber(clicks / impressions, { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 }) : '—');

/** Sets `lang` and `dir` on an element so text and layout follow the language. */
export function applyLanguageTo(element: HTMLElement): void {
  element.lang = translator.locale;
  element.dir = textDirection(translator.locale);
}
