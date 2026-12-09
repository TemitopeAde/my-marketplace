import type { APIRoute } from 'astro';
import { COLLECTIONS, HttpError, PUBLIC_STATUSES, assertMemberActive, bumpCounter, cleanText, currentMemberId, elevatedGet, elevatedQuery, elevatedRemove, getSettings, patchFields, handleError, json, optionalMemberId, readJson, validateListing } from '../../../lib/server';
import { runInBackground } from '../../../backend/run-in-background';
import type { ListingInput } from '../../../lib/types';
import { approximate, isValidCoordinates } from '../../../lib/geo';
import { createListingSlug } from '../../../lib/listing-slug-server';
import { sanitizeRichText } from '../../../lib/rich-text';

const EDITABLE_FIELDS: (keyof ListingInput)[] = ['title', 'description', 'price', 'categoryId', 'subcategoryId', 'condition', 'deliveryMethod', 'location', 'city', 'country', 'images', 'coverImage'];
type SellerAction = 'MARK_SOLD' | 'MARK_AVAILABLE' | 'MARK_SALE_PENDING' | 'ARCHIVE';
type PatchBody = Partial<ListingInput> & { action?: SellerAction; latitude?: number | null; longitude?: number | null };

async function getOwnedListing(id: string, memberId: string) {
  const listing = await elevatedGet(COLLECTIONS.listings, id);
  if (!listing) throw new HttpError(404, 'Listing not found');
  if (listing.sellerId !== memberId) throw new HttpError(403, 'You do not own this listing');
  return listing;
}

export const GET: APIRoute = async ({ params }) => {
  try {
    // Detail links use the listing's slug; older links and conversations still carry its ID.
    const key = cleanText(params.id, 120);
    const [bySlug, viewerId] = await Promise.all([
      elevatedQuery(COLLECTIONS.listings, { filter: { slug: key }, paging: { limit: 1 } }),
      optionalMemberId(),
    ]);
    const listing = bySlug.items[0] ?? await elevatedGet(COLLECTIONS.listings, key).catch(() => null);
    const id = listing?._id ?? '';
    const isOwner = Boolean(listing && viewerId && listing.sellerId === viewerId);
    if (!listing) return json({ error: 'Listing not found' }, 404);
    // Sold listings are archived; old links and chats get a clear message instead of the item.
    if (!isOwner && listing.status === 'SOLD') return json({ error: 'This item has been sold.' }, 404);
    if (!PUBLIC_STATUSES.includes(listing.status) && !isOwner) return json({ error: 'Listing not found' }, 404);
    if (!isOwner) runInBackground('Count listing view', () => bumpCounter(COLLECTIONS.listings, id, 'views', 1));
    if (!listing.slug) {
      // Listings created before slugs existed (or outside the API) get one on first view.
      runInBackground('Add listing slug', async () => { await patchFields(COLLECTIONS.listings, id, { slug: await createListingSlug(String(listing.title ?? '')) }); });
    }
    return json({ listing, isOwner, viewerId });
  } catch (error) { return handleError(error); }
};

export const PATCH: APIRoute = async ({ params, request }) => {
  try {
    const memberId = await currentMemberId(); await assertMemberActive(memberId);
    const id = cleanText(params.id, 100), existing = await getOwnedListing(id, memberId);
    const body = await readJson<PatchBody>(request), now = new Date();

    if (body.action) {
      const changes: Record<SellerAction, Record<string, unknown>> = {
        MARK_SOLD: { status: 'SOLD', salePending: false, soldAt: now },
        MARK_AVAILABLE: { status: 'ACTIVE', salePending: false, soldAt: null },
        MARK_SALE_PENDING: { salePending: true },
        ARCHIVE: { status: 'ARCHIVED', salePending: false },
      };
      const change = changes[body.action];
      if (!change) return json({ error: 'Unknown action' }, 400);
      // Which statuses each action may start from. Pending/rejected listings can only be hidden,
      // so sellers cannot bypass moderation by marking them available.
      const allowedFrom: Record<SellerAction, string[]> = {
        MARK_SOLD: ['ACTIVE'], MARK_SALE_PENDING: ['ACTIVE'], MARK_AVAILABLE: ['ACTIVE', 'SOLD', 'ARCHIVED'], ARCHIVE: ['ACTIVE', 'SOLD', 'PENDING', 'REJECTED', 'DRAFT'],
      };
      if (!allowedFrom[body.action].includes(existing.status)) {
        return json({ error: existing.status === 'PENDING' || existing.status === 'REJECTED' ? 'This listing is still under review' : 'That change is not available for this listing' }, 409);
      }
      if (body.action === 'MARK_AVAILABLE' && existing.status === 'ARCHIVED' && (await getSettings()).requireApproval) change.status = 'PENDING';
      return json({ listing: await patchFields(COLLECTIONS.listings, id, { ...change, updatedAt: now }) });
    }

    const edits: Record<string, unknown> = {};
    for (const key of EDITABLE_FIELDS) if (body[key] !== undefined) edits[key] = body[key];
    if (edits.description !== undefined) edits.description = sanitizeRichText(edits.description);
    // Prices are always in the marketplace currency; sellers don't pick one.
    const { defaultCurrency } = await getSettings();
    if (defaultCurrency) edits.currency = defaultCurrency;
    const validationError = validateListing({ ...existing, ...edits });
    if (validationError) return json({ error: validationError }, 400);
    // null clears the map position (e.g. the seller changed city and the new place couldn't be located).
    const coordinates = { latitude: body.latitude, longitude: body.longitude };
    if (isValidCoordinates(coordinates)) Object.assign(edits, approximate(coordinates));
    else if (body.latitude === null || body.longitude === null) Object.assign(edits, { latitude: null, longitude: null });
    // A rejected listing goes back through review once the seller fixes it.
    const resubmit = existing.status === 'REJECTED' ? { status: (await getSettings()).requireApproval ? 'PENDING' : 'ACTIVE', rejectionReason: '' } : {};
    return json({ listing: await patchFields(COLLECTIONS.listings, id, { ...edits, ...resubmit, updatedAt: now }) });
  } catch (error) { return handleError(error); }
};

export const DELETE: APIRoute = async ({ params }) => {
  try {
    const memberId = await currentMemberId(); await assertMemberActive(memberId);
    const id = cleanText(params.id, 100);
    await getOwnedListing(id, memberId);
    await elevatedRemove(COLLECTIONS.listings, id);
    return json({ ok: true });
  } catch (error) { return handleError(error); }
};
