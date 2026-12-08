import type { APIRoute } from 'astro';
import { COLLECTIONS, assertMemberActive, cleanText, currentMember, elevatedInsert, elevatedQuery, elevatedUpdate, handleError, json, readJson } from '../../lib/server';
import { reviewInputSchema } from '../../lib/validation';

/**
 * Rate a seller. Only members who have messaged the seller about one of their listings may
 * review them, and each member keeps a single review per seller (posting again updates it).
 */
export const POST: APIRoute = async ({ request }) => {
  try {
    const reviewer = await currentMember(); await assertMemberActive(reviewer.id);
    const parsed = reviewInputSchema.safeParse(await readJson(request));
    if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? 'Invalid review' }, 400);
    const { sellerId, listingId, rating } = parsed.data, comment = cleanText(parsed.data.comment, 1000);
    if (sellerId === reviewer.id) return json({ error: 'You cannot review yourself' }, 400);

    const contact = await elevatedQuery(COLLECTIONS.conversations, { filter: { buyerId: reviewer.id, sellerId }, paging: { limit: 1 } });
    if (!contact.items.length) return json({ error: 'Message this seller about a listing before leaving a review' }, 403);

    const existing = await elevatedQuery(COLLECTIONS.reviews, { filter: { sellerId, reviewerId: reviewer.id }, paging: { limit: 1 } });
    const fields = { sellerId, reviewerId: reviewer.id, reviewerName: reviewer.name, listingId: listingId ?? contact.items[0].listingId, rating, comment, createdAt: new Date() };
    const review = existing.items[0]
      ? await elevatedUpdate(COLLECTIONS.reviews, { ...existing.items[0], ...fields })
      : await elevatedInsert(COLLECTIONS.reviews, fields);
    return json({ review }, existing.items[0] ? 200 : 201);
  } catch (error) { return handleError(error); }
};
