/** Pure geo helpers shared by the backend and the widgets. */

export interface Coordinates { latitude: number; longitude: number }

const EARTH_RADIUS_KM = 6371;
const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

export function isValidCoordinates(value: { latitude?: number | null; longitude?: number | null } | null | undefined): value is Coordinates {
  return Boolean(value) && Number.isFinite(value?.latitude) && Number.isFinite(value?.longitude)
    && Math.abs(value!.latitude!) <= 90 && Math.abs(value!.longitude!) <= 180;
}

/**
 * Listings only store an approximate position (about 1 km), so a seller's exact address is never
 * saved or shown — the same privacy trade-off as showing "approximate location" on a map.
 */
export function approximate(coordinates: Coordinates): Coordinates {
  return { latitude: Math.round(coordinates.latitude * 100) / 100, longitude: Math.round(coordinates.longitude * 100) / 100 };
}

export function distanceKm(a: Coordinates, b: Coordinates): number {
  const dLat = toRadians(b.latitude - a.latitude), dLng = toRadians(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRadians(a.latitude)) * Math.cos(toRadians(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** A lat/lng box that contains the whole radius; used as a cheap database pre-filter before exact distances. */
export function boundingBox(center: Coordinates, radiusKm: number) {
  const latDelta = radiusKm / 111.32;
  const lngDelta = radiusKm / (111.32 * Math.max(Math.cos(toRadians(center.latitude)), 0.01));
  return {
    minLat: Math.max(-90, center.latitude - latDelta), maxLat: Math.min(90, center.latitude + latDelta),
    minLng: center.longitude - lngDelta, maxLng: center.longitude + lngDelta,
  };
}

export const RADIUS_OPTIONS_KM = [2, 5, 10, 20, 40, 60, 100, 250, 500];
