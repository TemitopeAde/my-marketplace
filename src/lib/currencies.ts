/** ISO 4217 currency codes with their names, e.g. { code: 'NGN', label: 'NGN – Nigerian Naira' }. */
export interface CurrencyOption { code: string; label: string }

/** Used only if the browser can't list currencies itself (Intl.supportedValuesOf, 2022+ browsers). */
const FALLBACK_CODES = ['AED', 'AUD', 'BRL', 'CAD', 'CHF', 'CNY', 'EGP', 'EUR', 'GBP', 'GHS', 'HKD', 'INR', 'JPY', 'KES', 'KRW', 'MXN', 'NGN', 'NZD', 'PLN', 'SAR', 'SEK', 'SGD', 'TRY', 'USD', 'XAF', 'XOF', 'ZAR'];

let cached: CurrencyOption[] | null = null;

export function currencyOptions(): CurrencyOption[] {
  if (cached) return cached;
  const intl = Intl as typeof Intl & { supportedValuesOf?: (key: 'currency') => string[] };
  let codes = FALLBACK_CODES;
  try { codes = intl.supportedValuesOf?.('currency') ?? FALLBACK_CODES; } catch { /* keep fallback */ }
  let names: Intl.DisplayNames | null = null;
  try { names = new Intl.DisplayNames(undefined, { type: 'currency' }); } catch { /* codes only */ }
  cached = codes.map((code) => {
    const name = names?.of(code);
    return { code, label: name && name !== code ? `${code} – ${name}` : code };
  });
  return cached;
}
