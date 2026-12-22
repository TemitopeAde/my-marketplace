import type { APIRoute } from 'astro';
import { COLLECTIONS, cleanText, elevatedQuery, handleError, json, optionalMemberId, apiError } from '../../../lib/server';
import { countListings } from '../../../lib/listing-counts';
import { reviewEligibility } from '../../../lib/reviews-server';
import { reconcileExpiredPlan } from '../../../lib/app-plan';

/**
 * Public seller profile: identity, rating summary, recent reviews (with verified purchases and the
 * seller's replies) and sales stats. `viewer` says whether the signed-in member may review.
 */
export const GET: APIRoute = async ({ params }) => {
  try {
    await reconcileExpiredPlan();
    const memberId = cleanText(params.id, 100);
    if (!memberId) return apiError(404, 'api.sellerNotFound');
    // Counts come from the database so sellers with thousands of listings are reported correctly.
    const [profiles, reviews, listings, activeCount, soldCount, viewerId] = await Promise.all([
      elevatedQuery(COLLECTIONS.profiles, { filter: { memberId }, paging: { limit: 1 } }),
      elevatedQuery(COLLECTIONS.reviews, { filter: { sellerId: memberId }, sort: [{ fieldName: 'createdAt', order: 'DESC' }], paging: { limit: 100 } }),
      elevatedQuery(COLLECTIONS.listings, { filter: { sellerId: memberId, status: { $in: ['ACTIVE', 'SOLD'] } }, paging: { limit: 1 } }),
      countListings({ sellerId: memberId, status: 'ACTIVE' }),
      countListings({ sellerId: memberId, status: 'SOLD' }),
      optionalMemberId(),
    ]);
    const stored = profiles.items[0], firstListing = listings.items[0];
    if (stored?.suspended === true) return apiError(404, 'api.sellerNotFound');
    if (!stored && !firstListing) return apiError(404, 'api.sellerNotFound');

    const ratings = reviews.items.map((review) => Number(review.rating)).filter((rating) => rating >= 1 && rating <= 5);
    const profile = {
      memberId,
      displayName: stored?.displayName || firstListing?.sellerName || '',
      photo: stored?.photo ?? firstListing?.sellerPhoto ?? '',
      bio: stored?.bio ?? '', city: stored?.city ?? firstListing?.city ?? '',
      memberSince: stored?.memberSince ?? stored?._createdDate ?? firstListing?._createdDate ?? null,
      ratingAverage: ratings.length ? Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 10) / 10 : null,
      ratingCount: ratings.length,
      activeCount,
      soldCount,
    };
    let viewer: { canReview: boolean; isSeller: boolean } | null = null;
    if (viewerId) {
      const eligibility = viewerId === memberId ? null : await reviewEligibility(viewerId, memberId).catch(() => null);
      viewer = { canReview: Boolean(eligibility?.allowed), isSeller: viewerId === memberId };
    }
    return json({ profile, reviews: reviews.items.slice(0, 20), viewer });
  } catch (error) { return handleError(error); }
};
