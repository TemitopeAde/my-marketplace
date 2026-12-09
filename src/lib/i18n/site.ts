import { httpClient } from '@wix/essentials';
import { setLanguage } from './index';

let loading: Promise<void> | null = null;

/**
 * Loads the language the site admin chose in the dashboard (saved on the marketplace settings)
 * and applies it to this bundle. Site widgets, editor previews and widget panels await this
 * before rendering. Fetched once per page; on failure the page stays in English.
 */
export function loadSiteLanguage(): Promise<void> {
  loading ??= (async () => {
    try {
      const response = await httpClient.fetchWithAuth(new URL('/api/language', import.meta.url).href);
      const data = (response.ok ? await response.json() : {}) as { language?: string };
      await setLanguage(data.language);
    } catch (error) {
      console.warn('Unable to load the marketplace language; showing English', error);
      loading = null; // Try again next time.
    }
  })();
  return loading;
}
