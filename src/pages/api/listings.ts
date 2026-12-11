import type { APIRoute } from 'astro';
import { COLLECTIONS, PUBLIC_STATUSES, assertMemberActive, cleanText, currentMember, currentMemberId, elevatedInsert, elevatedQuery, ensureProfile, getSettings, handleError, json, publicListing, readJson, validateListing, apiError } from '../../lib/server';
import { runInBackground } from '../../backend/run-in-background';
import type { ListingInput } from '../../lib/types';
import { approximate, boundingBox, distanceKm, isValidCoordinates, type Coordinates } from '../../lib/geo';
import { createListingSlug } from '../../lib/listing-slug-server';
import { assertCanSell } from '../../lib/vendor-server';
import { sanitizeRichText } from '../../lib/rich-text';

/** Most listings a radius search ranks in memory; beyond this, results are the newest in the area. */
const RADIUS_SCAN_LIMIT = 500;

const SORTS: Record<string, { fieldName: string; order: 'ASC' | 'DESC' }> = {
  newest: { fieldName: '_createdDate', order: 'DESC' },
  priceAsc: { fieldName: 'price', order: 'ASC' },
  priceDesc: { fieldName: 'price', order: 'DESC' },
  popular: { fieldName: 'views', order: 'DESC' },
};
const CONDITIONS = ['NEW', 'LIKE_NEW', 'GOOD', 'FAIR', 'FOR_PARTS'];

const numberParam = (value: string | null, allowNegative = false): number | null => {
  if (value === null || value.trim() === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && (allowNegative || parsed >= 0) ? parsed : null;
};

/**
 * Feed: ACTIVE listings with search and filters.
 * ?seller=<memberId>: a seller's public listings (active and sold).
 * ?mine=1: every listing of the signed-in member, any status.
 * ?lat=&lng=&radiusKm=: only listings within the radius, each with distanceKm. sort=nearest orders by distance.
 */
export const GET: APIRoute = async ({ url }) => {
  try {
    const params = url.searchParams;
    const search = cleanText(params.get('search'), 100), categoryId = cleanText(params.get('categoryId'), 100), subcategoryId = cleanText(params.get('subcategoryId'), 100), city = cleanText(params.get('city'), 100);
    const sellerId = cleanText(params.get('seller'), 100), exclude = cleanText(params.get('exclude'), 100), condition = cleanText(params.get('condition'), 20);
    const minPrice = numberParam(params.get('minPrice')), maxPrice = numberParam(params.get('maxPrice'));
    const limit = Math.min(Math.max(Number(params.get('limit') ?? 24) || 24, 1), 50), offset = Math.max(Number(params.get('offset') ?? 0) || 0, 0);
    const sortKey = params.get('sort') ?? 'newest', sort = SORTS[sortKey] ?? SORTS.newest;
    const center = { latitude: numberParam(params.get('lat'), true), longitude: numberParam(params.get('lng'), true) };
    const origin: Coordinates | null = isValidCoordinates(center) ? center : null;
    const radiusKm = origin ? Math.min(numberParam(params.get('radiusKm')) ?? (sortKey === 'nearest' ? 500 : 0), 1000) : 0;

    const and: Record<string, unknown>[] = [];
    if (params.get('mine') === '1') and.push({ sellerId: await currentMemberId() });
    else if (sellerId) and.push({ sellerId }, { status: { $in: PUBLIC_STATUSES } });
    else and.push({ status: 'ACTIVE' });

    if (categoryId) and.push({ categoryId });
    if (subcategoryId) and.push({ subcategoryId });
    if (city) and.push({ $or: [{ city: { $contains: city } }, { location: { $contains: city } }] });
    if (CONDITIONS.includes(condition)) and.push({ condition });
    if (minPrice !== null) and.push({ price: { $gte: minPrice } });
    if (maxPrice !== null) and.push({ price: { $lte: maxPrice } });
    if (exclude) and.push({ _id: { $ne: exclude } });
    if (search) and.push({ $or: [{ title: { $contains: search } }, { description: { $contains: search } }, { location: { $contains: search } }] });

    if (origin && radiusKm > 0) {
      // Wix Data has no geo queries: narrow to a lat/lng box in the database, then measure exact distances here.
      const box = boundingBox(origin, radiusKm);
      and.push({ latitude: { $gte: box.minLat } }, { latitude: { $lte: box.maxLat } });
      if (box.minLng >= -180 && box.maxLng <= 180) and.push({ longitude: { $gte: box.minLng } }, { longitude: { $lte: box.maxLng } });
      const scan = await elevatedQuery(COLLECTIONS.listings, { filter: { $and: and }, sort: [sortKey === 'nearest' ? SORTS.newest : sort], paging: { limit: RADIUS_SCAN_LIMIT } });
      const nearby = scan.items
        .map((item) => ({ ...item, distanceKm: Math.round(distanceKm(origin, { latitude: Number(item.latitude), longitude: Number(item.longitude) }) * 10) / 10 }))
        .filter((item) => item.distanceKm <= radiusKm);
      if (sortKey === 'nearest') nearby.sort((a, b) => a.distanceKm - b.distanceKm);
      const page = nearby.slice(offset, offset + limit);
      return json({ listings: page.map(publicListing), hasMore: nearby.length > offset + limit, nextOffset: offset + page.length, total: nearby.length });
    }

    const result = await elevatedQuery(COLLECTIONS.listings, { filter: { $and: and }, sort: [sort], paging: { limit, offset } });
    const listings = origin
      ? result.items.map((item) => (isValidCoordinates({ latitude: item.latitude, longitude: item.longitude }) ? { ...item, distanceKm: Math.round(distanceKm(origin, { latitude: item.latitude, longitude: item.longitude }) * 10) / 10 } : item))
      : result.items;
    return json({ listings: listings.map(publicListing), hasMore: result.items.length === limit, nextOffset: offset + result.items.length });
  } catch (error) { return handleError(error); }
};

export const POST: APIRoute = async ({ request }) => {
  try {
    const member = await currentMember(); await assertMemberActive(member.id); await assertCanSell(member.id);
    const body = await readJson<ListingInput & { latitude: number; longitude: number }>(request), validationError = validateListing(body);
    const coordinates = { latitude: body.latitude, longitude: body.longitude };
    if (validationError) return apiError(400, validationError);
    const { requireApproval, defaultCurrency } = await getSettings();
    const now = new Date(), status = requireApproval ? 'PENDING' : 'ACTIVE';
    const slug = await createListingSlug(body.title ?? '');
    const listing = await elevatedInsert(COLLECTIONS.listings, {
      slug, title: body.title, description: sanitizeRichText(body.description), price: body.price, currency: defaultCurrency || undefined, categoryId: body.categoryId,
      subcategoryId: body.subcategoryId, condition: body.condition, deliveryMethod: body.deliveryMethod ?? 'PICKUP',
      shippingFee: (body.deliveryMethod ?? 'PICKUP') === 'PICKUP' ? 0 : body.shippingFee ?? 0,
      location: body.location, city: body.city, country: body.country, ...(isValidCoordinates(coordinates) ? approximate(coordinates) : {}), images: body.images, coverImage: body.coverImage ?? body.images?.[0],
      sellerId: member.id, sellerName: member.name, sellerPhoto: member.photo, status, salePending: false,
      views: 0, favoriteCount: 0, messageCount: 0, publishedAt: status === 'ACTIVE' ? now : null, createdAt: now, updatedAt: now,
    });
    runInBackground('Update seller profile', () => ensureProfile(member));
    return json({ listing, requiresApproval: requireApproval }, 201);
  } catch (error) { return handleError(error); }
};
