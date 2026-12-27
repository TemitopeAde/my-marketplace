import { httpClient } from '@wix/essentials';
import { setLanguage } from './index';
import { appUrl } from '../app-url';

let loading: Promise<void> | null = null;

/**
 * Loads the language the site admin chose in the dashboard (saved on the marketplace settings)
 * and applies it to this bundle. Site widgets, editor previews and widget panels await this
 * before rendering. Fetched once per page; on failure the page stays in English.
 */
export function loadSiteLanguage(): Promise<void> {
  if (loading) {
    console.info('[i18n] Reusing the in-flight language request.');
    return loading;
  }
  const endpoint = appUrl('/api/language');
  console.info('[i18n] Requesting the marketplace language from', endpoint);
  loading = (async () => {
    try {
      const response = await httpClient.fetchWithAuth(endpoint);
      console.info('[i18n] Language API response status:', response.status);
      if (!response.ok) throw new Error(`Language API request failed (${response.status})`);
      const data = await response.json() as { language?: string };
      await setLanguage(data.language);
      console.info('[i18n] Marketplace language applied:', data.language ?? 'en');
    } catch (error) {
      console.error('[i18n] Unable to load the marketplace language; showing English.', error);
      loading = null; // Try again next time.
    }
  })();
  return loading;
}
