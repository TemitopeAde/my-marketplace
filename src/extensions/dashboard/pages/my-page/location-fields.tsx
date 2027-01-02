import { useEffect, useState } from 'react';
import { t } from '@/lib/i18n';
import { adminApi } from './data';
import { Field, SearchSelect, TextInput } from './ui';

type Place = { name: string; iso2?: string };
export type LocationValue = { country: string; state: string; city: string };

const same = (a: string, b: string) => a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();
/** Finds a saved place: older listings may hold a code instead of a name. */
const find = (places: Place[], value: string) => (value ? places.find(({ name, iso2 }) => same(name, value) || (iso2 && same(iso2, value))) : undefined);

/** The places a lookup returns; nothing is requested while `query` is empty. A failed lookup gives an empty list. */
function usePlaces(query: string) {
  const [result, setResult] = useState<{ query: string; places: Place[]; failed: boolean }>({ query: '', places: [], failed: false });
  useEffect(() => {
    if (!query) return;
    let current = true;
    adminApi<Place[]>(`/api/location?${query}`)
      .then((places) => { if (current) setResult({ query, places: Array.isArray(places) ? places : [], failed: false }); })
      .catch((error) => {
        console.error('Unable to load location options', error);
        if (current) setResult({ query, places: [], failed: true });
      });
    return () => { current = false; };
  }, [query]);
  const loaded = Boolean(query) && result.query === query;
  return { places: loaded ? result.places : [], loaded, loading: Boolean(query) && !loaded, failed: loaded && result.failed };
}

function PlaceField({ label, error, hint, places, value, onChange, placeholder, loading, disabled, typed }: {
  label: string; error?: string; hint?: string; places: Place[]; value: string; onChange: (value: string) => void;
  placeholder: string; loading: boolean; disabled?: boolean; typed: boolean;
}) {
  const selected = find(places, value)?.name ?? value;
  // The same name can be listed twice; a saved value the list doesn't have stays selectable.
  const names = [...new Set([...(selected ? [selected] : []), ...places.map(({ name }) => name)])];
  if (places.length) names.sort((a, b) => a.localeCompare(b));
  return (
    <Field error={error} hint={hint} label={label}>
      {typed
        ? <TextInput maxLength={100} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} value={value} />
        : <SearchSelect disabled={disabled || loading} onValueChange={onChange} options={names} placeholder={loading ? t('sell.locationLoading') : placeholder} value={loading ? '' : selected} />}
    </Field>
  );
}

/**
 * Country, then state, then city, each chosen from the list the previous one gives. Where there is
 * no list (the lookup failed, or knows no places there), the field is typed instead. Values are names.
 */
export function LocationFields({ value, onChange, errors }: {
  value: LocationValue; onChange: (value: LocationValue) => void; errors: Partial<Record<keyof LocationValue, string>>;
}) {
  const countries = usePlaces('type=countries');
  const countryCode = find(countries.places, value.country)?.iso2 ?? '';
  const states = usePlaces(countryCode ? `type=states&country=${encodeURIComponent(countryCode)}` : '');
  const stateCode = find(states.places, value.state)?.iso2 ?? '';
  const cities = usePlaces(countryCode && stateCode ? `type=cities&country=${encodeURIComponent(countryCode)}&state=${encodeURIComponent(stateCode)}` : '');

  const countryTyped = countries.loaded && !countries.places.length;
  const unlistedCountry = countries.loaded && Boolean(value.country) && !countryCode;
  const stateTyped = countryTyped || unlistedCountry || (states.loaded && !states.places.length);
  const unlistedState = states.loaded && Boolean(value.state) && !stateCode;
  const cityTyped = stateTyped || unlistedState || (cities.loaded && !cities.places.length);
  const typeIt = t('sell.locationTypeIt');

  return (
    <>
      <PlaceField
        error={errors.country} hint={countries.failed ? typeIt : undefined} label={t('sell.country')} loading={countries.loading}
        onChange={(country) => {
          if (countryTyped) onChange({ ...value, country });
          else if (country !== value.country) onChange({ country, state: '', city: '' });
        }}
        placeholder={t('sell.countryPlaceholder')} places={countries.places} typed={countryTyped} value={value.country}
      />
      <PlaceField
        disabled={!countryCode} error={errors.state} hint={states.failed ? typeIt : undefined} label={t('sell.state')} loading={states.loading}
        onChange={(state) => {
          if (stateTyped) onChange({ ...value, state });
          else if (state !== value.state) onChange({ ...value, state, city: '' });
        }}
        placeholder={t('sell.statePlaceholder')} places={states.places} typed={stateTyped} value={value.state}
      />
      <PlaceField
        disabled={!stateCode} error={errors.city} hint={cities.failed ? typeIt : undefined} label={t('sell.city')} loading={cities.loading}
        onChange={(city) => onChange({ ...value, city })}
        placeholder={t('sell.cityPlaceholder')} places={cities.places} typed={cityTyped} value={value.city}
      />
    </>
  );
}
