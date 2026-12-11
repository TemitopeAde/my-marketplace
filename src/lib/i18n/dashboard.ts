import enDashboard from './catalog/en/dashboard';
import { applyLanguage, applyLanguageTo } from './index';
import type { Catalog } from './core';
import { DEFAULT_LOCALE, toLocale } from './locales';

// Keep the dashboard's eager imports separate from the storefront's per-language chunks.
const catalogs = import.meta.glob<Catalog>(['./catalog/*/{dashboard,site}.ts', '!./catalog/en/*.ts'], {
  eager: true,
  import: 'default',
  query: '?dashboard',
});

applyLanguage(DEFAULT_LOCALE, [enDashboard]);

const STORAGE_KEY = 'marketplace-dashboard:language';

/** The language this browser last showed the dashboard in, used until the saved setting loads. */
export function rememberedLanguage(): string | null {
  try { return window.localStorage.getItem(STORAGE_KEY); } catch { return null; }
}

/** Applies the selected language immediately and remembers it for the next visit. */
export function setDashboardLanguage(value: unknown): void {
  const locale = toLocale(value);
  const dashboard = catalogs[`./catalog/${locale}/dashboard.ts`];
  const site = catalogs[`./catalog/${locale}/site.ts`];
  applyLanguage(locale, [dashboard ?? {}, site ?? {}, enDashboard]);
  try { window.localStorage.setItem(STORAGE_KEY, locale); } catch { /* storage unavailable */ }
  if (typeof document !== 'undefined') applyLanguageTo(document.documentElement);
}
