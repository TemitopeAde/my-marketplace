import type { APIRoute } from 'astro';
import { COLLECTIONS, HttpError, PUBLIC_STATUSES, assertMemberActive, bumpCounter, cleanText, currentMemberId, elevatedGet, elevatedQuery, elevatedRemove, getSettings, patchFields, handleError, json, optionalMemberId, publicListing, readJson, validateListing, apiError } from '../../../lib/server';
import { runInBackground } from '../../../backend/run-in-background';
import type { ListingInput } from '../../../lib/types';
import { approximate, isValidCoordinates } from '../../../lib/geo';
import { createListingSlug } from '../../../lib/listing-slug-server';
import { sanitizeRichText } from '../../../lib/rich-text';
import { assertPayoutsReady, contextDb, contextOps } from '../../../lib/stripe-server';
import { purchaseInfo } from '../../../lib/commerce-server';
import { saveStock } from '../../../lib/inventory-server';
import { inventoryRemovalCondition, isStockQuantity, listingOptions } from '../../../lib/inventory';
import { listingSearchKeys } from '../../../lib/search-index';
import { alertNewListing, alertPriceDrop } from '../../../lib/saved-searches-server';
import { assertListingCapacity, reconcileExpiredPlan } from '../../../lib/app-plan';

/* eslint-disable @typescript-eslint/no-explicit-any -- Wix Data items are schemaless records */
type Row = Record<string, any> & { _id: string };

/** Alerts for a saved listing: matching saved searches when it goes live, its fans when its price drops. */
function sendAlerts(before: Record<string, any>, saved: Record<string, any>): void {
  const after = saved as Row;
  if (after.status !== 'ACTIVE') return;
  if (before.status !== 'ACTIVE') runInBackground('Alert saved searches', () => alertNewListing(contextOps, after));
  else if (Number(after.price) < Number(before.price)) runInBackground('Alert price drop', () => alertPriceDrop(contextOps, after, Number(before.price)));
}

const EDITABLE_FIELDS: (keyof ListingInput)[] = ['title', 'description', 'price', 'categoryId', 'subcategoryId', 'condition', 'deliveryMethod', 'shippingFee', 'stockQuantity', 'location', 'city', 'state', 'country', 'images', 'coverImage'];
type SellerAction = 'MARK_SOLD' | 'MARK_AVAILABLE' | 'MARK_SALE_PENDING' | 'ARCHIVE';
type PatchBody = Partial<ListingInput> & { action?: SellerAction; previousStockQuantity?: number; latitude?: number | null; longitude?: number | null };

async function getOwnedListing(id: string, memberId: string) {
  const listing = await elevatedGet(COLLECTIONS.listings, id, { consistentRead: true });
  if (!listing) throw new HttpError(404, 'api.listingNotFound');
  if (listing.sellerId !== memberId) throw new HttpError(403, 'api.notListingOwner');
  return listing;
}

export const GET: APIRoute = async ({ params }) => {
  try {
    await reconcileExpiredPlan();
    // Detail links use the listing's slug; older links still carry its ID.
    const key = cleanText(params.id, 120);
    const [bySlug, viewerId] = await Promise.all([
      elevatedQuery(COLLECTIONS.listings, { filter: { slug: key }, paging: { limit: 1 } }),
      optionalMemberId(),
    ]);
    const listing = bySlug.items[0] ?? await elevatedGet(COLLECTIONS.listings, key).catch(() => null);
    const id = listing?._id ?? '';
    const isOwner = Boolean(listing && viewerId && listing.sellerId === viewerId);
    if (!listing) return apiError(404, 'api.listingNotFound');
    // Sold listings are archived; old links get a clear message instead of the item.
    if (!isOwner && listing.status === 'SOLD') return apiError(404, 'api.itemSold');
    if (!PUBLIC_STATUSES.includes(listing.status) && !isOwner) return apiError(404, 'api.listingNotFound');
    if (!isOwner) runInBackground('Count listing view', () => bumpCounter(COLLECTIONS.listings, id, 'views', 1));
    if (!listing.slug) {
      // Listings created before slugs existed (or outside the API) get one on first view.
      runInBackground('Add listing slug', async () => { await patchFields(COLLECTIONS.listings, id, { slug: await createListingSlug(String(listing.title ?? '')) }); });
    }
    const purchase = await purchaseInfo(listing, viewerId).catch((error) => { console.error('[cart] Unable to check if the listing can be bought', error); return null; });
    return json({ listing: publicListing(listing), isOwner, viewerId, purchase });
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
        MARK_AVAILABLE: { status: 'ACTIVE', salePending: false, soldAt: null, soldOrderId: '' },
        MARK_SALE_PENDING: { salePending: true },
        ARCHIVE: { status: 'ARCHIVED', salePending: false },
      };
      const change = changes[body.action];
      if (!change) return apiError(400, 'api.unknownAction');
      // Which statuses each action may start from. Pending/rejected listings can only be hidden,
      // so sellers cannot bypass moderation by marking them available.
      const allowedFrom: Record<SellerAction, string[]> = {
        MARK_SOLD: ['ACTIVE'], MARK_SALE_PENDING: ['ACTIVE'], MARK_AVAILABLE: ['ACTIVE', 'SOLD', 'ARCHIVED'], ARCHIVE: ['ACTIVE', 'SOLD', 'PENDING', 'REJECTED', 'DRAFT'],
      };
      if (!allowedFrom[body.action].includes(existing.status)) {
        return apiError(409, existing.status === 'PENDING' || existing.status === 'REJECTED' ? 'api.listingInReview' : 'api.changeNotAvailable');
      }
      // Relisting puts the item back in front of buyers: the seller needs finished payouts if the marketplace requires them.
      if (body.action === 'MARK_AVAILABLE' && existing.status !== 'ACTIVE') await assertPayoutsReady(memberId);
      if (body.action === 'MARK_AVAILABLE' && existing.status === 'ARCHIVED' && (await getSettings()).requireApproval) change.status = 'PENDING';
      if (change.status === 'ACTIVE' && existing.status !== 'ACTIVE') await assertListingCapacity();
      const saved = await patchFields(COLLECTIONS.listings, id, { ...change, updatedAt: now });
      sendAlerts(existing, saved);
      return json({ listing: publicListing(saved) });
    }

    const edits: Record<string, unknown> = {};
    for (const key of EDITABLE_FIELDS) if (body[key] !== undefined) edits[key] = body[key];
    if (edits.description !== undefined) edits.description = sanitizeRichText(edits.description);
    // Pickup-only items have no shipping fee.
    if ((edits.deliveryMethod ?? existing.deliveryMethod ?? 'PICKUP') === 'PICKUP') edits.shippingFee = 0;
    else if (edits.shippingFee === null) edits.shippingFee = 0;
    // Prices are always in the marketplace currency; sellers don't pick one.
    const { defaultCurrency } = await getSettings();
    if (defaultCurrency) edits.currency = defaultCurrency;
    const validationError = validateListing({ ...existing, ...edits });
    if (validationError) return apiError(400, validationError);
    // null clears the map position (e.g. the seller changed city and the new place couldn't be located).
    const coordinates = { latitude: body.latitude, longitude: body.longitude };
    if (isValidCoordinates(coordinates)) Object.assign(edits, approximate(coordinates));
    else if (body.latitude === null || body.longitude === null) Object.assign(edits, { latitude: null, longitude: null });
    // A rejected listing goes back through review once the seller fixes it.
    if (existing.status === 'REJECTED') await assertPayoutsReady(memberId);
    const resubmit = existing.status === 'REJECTED' ? { status: (await getSettings()).requireApproval ? 'PENDING' : 'ACTIVE', rejectionReason: '' } : {};
    if (resubmit.status === 'ACTIVE') await assertListingCapacity();
    const fields: Record<string, unknown> = { ...edits, ...resubmit, updatedAt: now };
    if (['title', 'description', 'location', 'city'].some((key) => edits[key] !== undefined)) fields.searchKeys = listingSearchKeys({ ...existing, ...edits });
    // Options replace the stock count: it becomes the sum of the values' stock. null removes them.
    const options = body.options === undefined ? undefined : body.options === null ? null : listingOptions(body);
    const quantity = options ? options.values.reduce((total, value) => total + value.stock, 0) : body.stockQuantity;
    const listing = isStockQuantity(quantity)
      ? await saveStock(contextDb, existing, fields, quantity, body.previousStockQuantity, options)
      : await patchFields(COLLECTIONS.listings, id, options === null ? { ...fields, options: null } : fields);
    sendAlerts(existing, listing);
    return json({ listing: publicListing(listing) });
  } catch (error) { return handleError(error); }
};

export const DELETE: APIRoute = async ({ params }) => {
  try {
    const memberId = await currentMemberId(); await assertMemberActive(memberId);
    const id = cleanText(params.id, 100);
    const listing = await getOwnedListing(id, memberId);
    const condition = inventoryRemovalCondition(listing);
    if (!condition) return apiError(409, 'api.itemReserved');
    const removed = await elevatedRemove(COLLECTIONS.listings, id, { condition }).catch(async (error) => {
      const current = await elevatedGet(COLLECTIONS.listings, id, { consistentRead: true }).catch(() => null);
      if (current && current.inventoryRevision !== listing.inventoryRevision) throw new HttpError(409, 'api.inventoryChanged');
      throw error;
    });
    if (!removed) return apiError(409, 'api.inventoryChanged');
    return json({ ok: true });
  } catch (error) { return handleError(error); }
};
