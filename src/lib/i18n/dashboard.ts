import enDashboard from './catalog/en/dashboard';
import { registerCatalog, setLanguage, textDirection, type Locale } from './index';
import type { Catalog } from './core';

/** The dashboard's own strings, loaded on demand like the site's. */
const dashboardFiles = import.meta.glob<Catalog>(['./catalog/*/dashboard.ts', '!./catalog/en/dashboard.ts'], { import: 'default' });

registerCatalog({
  english: enDashboard,
  load: (locale) => dashboardFiles[`./catalog/${locale}/dashboard.ts`]?.() ?? Promise.resolve(null),
});

const STORAGE_KEY = 'marketplace-dashboard:language';

/** The language this browser last showed the dashboard in, used until the saved setting loads. */
export function rememberedLanguage(): string | null {
  try { return window.localStorage.getItem(STORAGE_KEY); } catch { return null; }
}

/** Shows the dashboard in `locale` (and remembers it for the next visit). */
export async function setDashboardLanguage(locale: unknown): Promise<Locale> {
  const applied = await setLanguage(locale);
  try { window.localStorage.setItem(STORAGE_KEY, applied); } catch { /* storage unavailable */ }
  document.documentElement.lang = applied;
  document.documentElement.dir = textDirection(applied);
  return applied;
}
