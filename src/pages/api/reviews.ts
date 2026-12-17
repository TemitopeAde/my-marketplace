import type { APIRoute } from 'astro';
import { COLLECTIONS, assertMemberActive, cleanText, currentMember, currentMemberId, elevatedGet, elevatedInsert, elevatedQuery, elevatedUpdate, handleError, json, patchFields, readJson, apiError } from '../../lib/server';
import { reviewInputSchema } from '../../lib/validation';
import { reviewEligibility } from '../../lib/reviews-server';
import type { SiteKey } from '../../lib/i18n/types';

const REPLY_MAX = 1000;

/** Schema messages are message keys; anything else (a zod default) becomes the generic one. */
const reviewIssueKey = (message?: string): SiteKey => (message === 'validation.rating' ? message : 'api.invalidReview');

/**
 * Rate a seller. Once the marketplace takes payments, only buyers with a paid order from the
 * seller may; before that, members who messaged the seller. Each member keeps a single review per
 * seller (posting again updates it, keeping the seller's reply).
 */
export const POST: APIRoute = async ({ request }) => {
  try {
    const reviewer = await currentMember(); await assertMemberActive(reviewer.id);
    const parsed = reviewInputSchema.safeParse(await readJson(request));
    if (!parsed.success) return apiError(400, reviewIssueKey(parsed.error.issues[0]?.message));
    const { sellerId, listingId, rating } = parsed.data, comment = cleanText(parsed.data.comment, 1000);
    if (sellerId === reviewer.id) return apiError(400, 'api.cannotReviewSelf');

    const eligibility = await reviewEligibility(reviewer.id, sellerId);
    if (!eligibility.allowed) return apiError(403, eligibility.rule === 'PURCHASE' ? 'api.reviewNeedsPurchase' : 'api.reviewNeedsConversation');

    const existing = await elevatedQuery(COLLECTIONS.reviews, { filter: { sellerId, reviewerId: reviewer.id }, paging: { limit: 1 } });
    const fields = {
      sellerId, reviewerId: reviewer.id, reviewerName: reviewer.name, listingId: listingId || eligibility.listingId, rating, comment, createdAt: new Date(),
      verified: Boolean(eligibility.orderId), orderId: eligibility.orderId,
    };
    const review = existing.items[0]
      ? await elevatedUpdate(COLLECTIONS.reviews, { ...existing.items[0], ...fields })
      : await elevatedInsert(COLLECTIONS.reviews, fields);
    return json({ review }, existing.items[0] ? 200 : 201);
  } catch (error) { return handleError(error); }
};

/** The reviewed seller replies to a review (once, editable): `{ reviewId, reply }`. An empty reply removes it. */
export const PATCH: APIRoute = async ({ request }) => {
  try {
    const sellerId = await currentMemberId(); await assertMemberActive(sellerId);
    const body = await readJson<{ reviewId: string; reply: string }>(request);
    const review = await elevatedGet(COLLECTIONS.reviews, cleanText(body.reviewId, 100)).catch(() => null);
    if (!review || review.sellerId !== sellerId) return apiError(404, 'api.reviewNotFound');
    const reply = cleanText(body.reply, REPLY_MAX);
    const saved = await patchFields(COLLECTIONS.reviews, review._id, { reply, repliedAt: reply ? new Date() : null });
    return json({ review: saved });
  } catch (error) { return handleError(error); }
};
