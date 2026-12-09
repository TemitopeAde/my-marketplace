import { useEffect, useSyncExternalStore } from 'react';
import { getLocale, subscribe, textDirection } from './index';
import { loadSiteLanguage } from './site';

/**
 * Re-renders the component when the language changes. The translation helpers themselves
 * (`t`, `formatDate`, …) are imported from `@/lib/i18n` and always use the current language.
 */
export function useLocale() {
  const locale = useSyncExternalStore(subscribe, getLocale, getLocale);
  return { locale, dir: textDirection(locale) };
}

/** For editor previews and widget panels: loads the site's language, then re-renders in it. */
export function useSiteLocale() {
  useEffect(() => { void loadSiteLanguage(); }, []);
  return useLocale();
}
