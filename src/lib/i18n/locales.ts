/**
 * Languages the marketplace can be shown in. The site admin picks one in the dashboard sidebar;
 * it is saved on the marketplace settings row and drives the dashboard, every site widget and
 * every editor component. Safe to import from browser and server code.
 *
 * To add a language: add it here, then add `catalog/<code>/site.ts` and `catalog/<code>/dashboard.ts`
 * (run `npm run i18n:check` to find missing or broken strings).
 */
export const LOCALES = [
  { code: 'en', name: 'English', englishName: 'English' },
  { code: 'zh', name: '中文（简体）', englishName: 'Chinese (Simplified)', intl: 'zh-CN' },
  { code: 'es', name: 'Español', englishName: 'Spanish' },
  { code: 'hi', name: 'हिन्दी', englishName: 'Hindi' },
  { code: 'ar', name: 'العربية', englishName: 'Arabic', rtl: true },
  { code: 'pt', name: 'Português', englishName: 'Portuguese' },
  { code: 'fr', name: 'Français', englishName: 'French' },
  { code: 'bn', name: 'বাংলা', englishName: 'Bengali' },
  { code: 'ru', name: 'Русский', englishName: 'Russian' },
  { code: 'ja', name: '日本語', englishName: 'Japanese' },
  { code: 'pa', name: 'ਪੰਜਾਬੀ', englishName: 'Punjabi' },
  { code: 'de', name: 'Deutsch', englishName: 'German' },
  { code: 'jv', name: 'Basa Jawa', englishName: 'Javanese' },
  { code: 'ko', name: '한국어', englishName: 'Korean' },
  { code: 'vi', name: 'Tiếng Việt', englishName: 'Vietnamese' },
  { code: 'te', name: 'తెలుగు', englishName: 'Telugu' },
  { code: 'tr', name: 'Türkçe', englishName: 'Turkish' },
  { code: 'mr', name: 'मराठी', englishName: 'Marathi' },
  { code: 'ta', name: 'தமிழ்', englishName: 'Tamil' },
  { code: 'ur', name: 'اردو', englishName: 'Urdu', rtl: true },
] as const satisfies readonly { code: string; name: string; englishName: string; intl?: string; rtl?: boolean }[];

export type Locale = typeof LOCALES[number]['code'];

export const DEFAULT_LOCALE: Locale = 'en';

const byCode = new Map<string, typeof LOCALES[number]>(LOCALES.map((locale) => [locale.code, locale]));

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && byCode.has(value);
}

/** The stored value if it names a supported language, else English. */
export function toLocale(value: unknown): Locale {
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

/** BCP 47 tag for Intl formatters (number, date, plural rules). */
export function intlTag(locale: Locale): string {
  const entry = byCode.get(locale);
  return entry && 'intl' in entry ? entry.intl : locale;
}

export function textDirection(locale: Locale): 'ltr' | 'rtl' {
  const entry = byCode.get(locale);
  return entry && 'rtl' in entry && entry.rtl ? 'rtl' : 'ltr';
}
