import type { APIRoute } from 'astro';
import { COLLECTIONS, cleanText, elevatedQuery, handleError, json } from '../../../lib/server';

/** Public seller profile: identity, rating summary, recent reviews and sales stats. */
export const GET: APIRoute = async ({ params }) => {
  try {
    const memberId = cleanText(params.id, 100);
    if (!memberId) return json({ error: 'Seller not found' }, 404);
    const [profiles, reviews, listings] = await Promise.all([
      elevatedQuery(COLLECTIONS.profiles, { filter: { memberId }, paging: { limit: 1 } }),
      elevatedQuery(COLLECTIONS.reviews, { filter: { sellerId: memberId }, sort: [{ fieldName: 'createdAt', order: 'DESC' }], paging: { limit: 100 } }),
      elevatedQuery(COLLECTIONS.listings, { filter: { sellerId: memberId, status: { $in: ['ACTIVE', 'SOLD'] } }, paging: { limit: 100 } }),
    ]);
    const stored = profiles.items[0], firstListing = listings.items[0];
    if (stored?.suspended === true) return json({ error: 'Seller not found' }, 404);
    if (!stored && !firstListing) return json({ error: 'Seller not found' }, 404);

    const ratings = reviews.items.map((review) => Number(review.rating)).filter((rating) => rating >= 1 && rating <= 5);
    const profile = {
      memberId,
      displayName: stored?.displayName ?? firstListing?.sellerName ?? 'Marketplace member',
      photo: stored?.photo ?? firstListing?.sellerPhoto ?? '',
      bio: stored?.bio ?? '', city: stored?.city ?? firstListing?.city ?? '',
      memberSince: stored?.memberSince ?? stored?._createdDate ?? firstListing?._createdDate ?? null,
      ratingAverage: ratings.length ? Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 10) / 10 : null,
      ratingCount: ratings.length,
      activeCount: listings.items.filter((item) => item.status === 'ACTIVE').length,
      soldCount: listings.items.filter((item) => item.status === 'SOLD').length,
    };
    return json({ profile, reviews: reviews.items.slice(0, 20) });
  } catch (error) { return handleError(error); }
};
