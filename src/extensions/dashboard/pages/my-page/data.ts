import { items } from '@wix/data';
import { COLLECTIONS } from '@/lib/collections';
export { COLLECTIONS };
import type { DeliveryMethod, ListingCondition, ListingStatus } from '@/lib/types';
import { uniqueListingSlug } from '@/lib/listing-slug';
import { httpClient } from '@wix/essentials';
import { sendImportantEmail, type ImportantEmailInput, type ImportantEmailKind } from '@/lib/important-email';
import { friendlyErrorMessage } from '@/lib/friendly-error';
import { defaultCategories } from '@/lib/categories';
import { formatDate as formatDateIn, formatNumber, t, translateKey, type Params } from '@/lib/i18n';
import type { PayoutStatus, StripeMode, StripePlatformSummary } from '@/lib/stripe';
import type { Fulfillment, OrderDispute, OrderIssue, OrderItem, OrderPayout, OrderStatus, ShippingAddress } from '@/lib/commerce';
import { sellerUpdateText, type SellerUpdateDetails } from '@/lib/seller-notifications';
import type { Locale } from '@/lib/i18n/locales';
import { inventoryRemovalCondition, type ListingOptions } from '@/lib/inventory';
import { listingSearchKeys } from '@/lib/search-index';

/** Filter value for categories without a parent. */
export const TOP_LEVEL = '__top__';

/**
 * The dashboard runs as the signed-in Wix user (site owner or collaborator), so it reads and
 * writes the marketplace collections directly. Their PRIVILEGED permissions admit exactly
 * those users, which keeps admin-only actions out of the public /api routes.
 */

export type Item = { _id: string; _createdDate?: Date | string; _updatedDate?: Date | string };

export type AdminListing = Item & {
  title?: string; description?: string; price?: number; currency?: string;
  categoryId?: string; subcategoryId?: string; condition?: ListingCondition; deliveryMethod?: DeliveryMethod;
  location?: string; city?: string; country?: string; images?: string[]; coverImage?: string; image?: string;
  sellerId?: string; sellerName?: string; status?: ListingStatus; salePending?: boolean; rejectionReason?: string;
  views?: number; favoriteCount?: number; messageCount?: number; suspendedPreviousStatus?: ListingStatus;
  publishedAt?: Date | string | null; soldAt?: Date | string | null; createdAt?: Date | string; updatedAt?: Date | string;
  searchKeys?: string[]; promotedUntil?: Date | string | null; options?: ListingOptions | null;
};
export type AdminCategory = Item & { slug?: string; title?: string; icon?: string; sortOrder?: number; enabled?: boolean; parentSlug?: string };
export type AdminReport = Item & {
  reporterId?: string; listingId?: string; listingTitle?: string; reason?: string; description?: string;
  status?: ReportStatus; resolution?: string; moderatorNotes?: string; createdAt?: Date | string; resolvedAt?: Date | string;
};
export type AdminAuditEntry = Item & { action?: string; entityType?: string; entityId?: string; label?: string; actorId?: string; actorName?: string; createdAt?: Date | string };
export type AdminConversation = Item & {
  listingId?: string; listingTitle?: string; buyerId?: string; buyerName?: string; sellerId?: string; sellerName?: string;
  lastMessage?: string; lastMessageAt?: Date | string | null; lastSenderId?: string; updatedAt?: Date | string;
  buyerUnreadCount?: number; sellerUnreadCount?: number;
};
export type AdminMessage = Item & { conversationId?: string; senderId?: string; receiverId?: string; message?: string; read?: boolean; createdAt?: Date | string };
export type AdminProfile = Item & { memberId?: string; displayName?: string; photo?: string; bio?: string; city?: string; memberSince?: Date | string; lastActiveAt?: Date | string; suspended?: boolean; suspensionReason?: string; suspendedAt?: Date | string | null };
export type AdminReview = Item & {
  sellerId?: string; reviewerId?: string; reviewerName?: string; listingId?: string; rating?: number; comment?: string; createdAt?: Date | string;
  verified?: boolean; orderId?: string; reply?: string; repliedAt?: Date | string | null;
};
export type AdminSettings = Item & {
  requireApproval?: boolean; requireSellerApproval?: boolean; requireStripeOnboarding?: boolean; commissionPercent?: number; defaultCurrency?: string; language?: string;
  promotionsEnabled?: boolean; promotionPrice?: number; promotionDays?: number;
};
export type SettingsValues = {
  requireApproval: boolean; requireSellerApproval: boolean; requireStripeOnboarding: boolean; commissionPercent: number; defaultCurrency: string;
  promotionsEnabled: boolean; promotionPrice: number; promotionDays: number;
};
/** A seller's paid promotion of a listing. */
export type AdminPromotion = Item & {
  listingId?: string; listingTitle?: string; sellerId?: string; sellerName?: string; amount?: number; currency?: string; days?: number;
  status?: 'PENDING' | 'PAID' | 'EXPIRED' | 'FAILED'; livemode?: boolean; createdAt?: Date | string; paidAt?: Date | string | null; endsAt?: Date | string | null;
};
/** A seller's Stripe connected account, as last synced from Stripe. Holds no secrets. */
export type AdminStripeAccount = Item & {
  memberId?: string; accountId?: string; platformAccountId?: string; livemode?: boolean; country?: string;
  status?: PayoutStatus; requirementsDue?: number; disabledReason?: string; lastSyncedAt?: Date | string;
};
export type AdminOrder = Item & {
  number?: string; status?: OrderStatus; buyerId?: string; buyerName?: string; buyerEmail?: string; sellerIds?: string[];
  items?: OrderItem[]; payouts?: OrderPayout[]; currency?: string; subtotal?: number; shipping?: number; total?: number;
  commissionTotal?: number; commissionPercent?: number; refundedTotal?: number; shippingAddress?: ShippingAddress | null;
  paymentIntentId?: string; livemode?: boolean; createdAt?: Date | string; paidAt?: Date | string | null;
  discount?: number; fulfillments?: Fulfillment[]; issues?: OrderIssue[];
  dispute?: OrderDispute | null; disputeStatus?: string; needsAttention?: boolean;
};
export type VendorApplicationStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type AdminVendorApplication = Item & {
  memberId?: string; memberName?: string; email?: string; businessName?: string; phone?: string; city?: string;
  website?: string; about?: string; status?: VendorApplicationStatus; feedback?: string;
  submittedAt?: Date | string; reviewedAt?: Date | string | null;
};

export type ReportStatus = 'OPEN' | 'RESOLVED' | 'DISMISSED';

export const LISTING_STATUSES: ListingStatus[] = ['PENDING', 'ACTIVE', 'SOLD', 'DRAFT', 'ARCHIVED', 'REJECTED'];
const CONDITION_VALUES: ListingCondition[] = ['NEW', 'LIKE_NEW', 'GOOD', 'FAIR', 'FOR_PARTS'];
const DELIVERY_VALUES: DeliveryMethod[] = ['PICKUP', 'SHIPPING', 'BOTH'];
/** Condition choices, labelled in the dashboard language. */
export const conditionOptions = () => CONDITION_VALUES.map((value) => ({ value, label: t(`condition.${value}`) }));
/** Delivery choices, labelled in the dashboard language. */
export const deliveryOptions = () => DELIVERY_VALUES.map((value) => ({ value, label: t(`delivery.${value}`) }));

/** Upper bound for the smaller admin collections, which are still loaded whole. */
const QUERY_LIMIT = 1000;

export type TableQuery = {
  search?: string; searchField?: string; sortBy?: string; sortOrder?: 'ASC' | 'DESC';
  filters?: Record<string, string | number | boolean | undefined>;
  dateField?: string; fromDate?: string; toDate?: string; page?: number; pageSize?: number;
};
export type TablePage<T> = { items: T[]; hasMore: boolean };

/** Runs table filters, sorting, paging, and search through Wix Data instead of filtering rows in React. */
export async function queryAdminTable<T>(collectionId: string, params: TableQuery): Promise<TablePage<T>> {
  let query = items.query(collectionId);
  const term = params.search?.trim();
  if (term && params.searchField) query = query.contains(params.searchField, term);
  for (const [field, value] of Object.entries(params.filters ?? {})) {
    if (value === undefined || value === '') continue;
    if (field === 'status' && value === 'DRAFT') query = query.and(items.filter().eq('status', 'DRAFT').or(items.filter().isEmpty('status')));
    else if (collectionId === COLLECTIONS.reports && field === 'status' && value === 'OPEN') query = query.and(items.filter().eq('status', 'OPEN').or(items.filter().isEmpty('status')));
    else if (field === 'parentSlug' && value === TOP_LEVEL) query = query.isEmpty('parentSlug');
    else query = query.eq(field, value);
  }
  if (params.dateField && params.fromDate) query = query.ge(params.dateField, new Date(`${params.fromDate}T00:00:00`));
  if (params.dateField && params.toDate) query = query.le(params.dateField, new Date(`${params.toDate}T23:59:59`));
  const sortBy = params.sortBy ?? '_createdDate';
  query = params.sortOrder === 'ASC' ? query.ascending(sortBy) : query.descending(sortBy);
  const page = Math.max(0, params.page ?? 0), pageSize = Math.min(100, Math.max(1, params.pageSize ?? 25));
  const result = await query.skip(page * pageSize).limit(pageSize).find();
  return { items: result.items as unknown as T[], hasMore: result.hasNext() };
}

async function list<T>(collectionId: string, sortField?: string): Promise<T[]> {
  let query = items.query(collectionId).limit(QUERY_LIMIT);
  if (sortField) query = query.descending(sortField);
  const result = await query.find();
  return result.items as unknown as T[];
}

export const loadListings = () => list<AdminListing>(COLLECTIONS.listings, '_createdDate');

/* ---------- Listings at scale: never load the whole collection into the browser. ---------- */

export type ListingSort = 'newest' | 'oldest' | 'priceDesc' | 'priceAsc' | 'views';
export type ListingQuery = { status: 'ALL' | ListingStatus; categoryId: string; search: string; from: string; to: string; sort: ListingSort };
export type ListingPage = { items: AdminListing[]; totalCount: number };
export type ListingStats = { total: number; byStatus: Record<string, number>; views: number | null; saves: number | null };
export type ListingHighlights = { pending: AdminListing[]; topViewed: AdminListing[]; newest: AdminListing[]; dailyNew: number[] };
export type SellerListingStats = Record<string, { name?: string; listings: number; active: number; sold: number }>;

/** Aggregations return at most this many groups per request, so results are paged through. */
const AGGREGATE_PAGE = 1000;

type AggregateRow = Record<string, unknown> & { _id?: Record<string, unknown> | string };
/** A grouped field can arrive at the top level or inside the group key, depending on the grouping. */
const groupValue = (row: AggregateRow, field: string) =>
  (row[field] ?? (typeof row._id === 'object' && row._id ? row._id[field] : undefined)) as string | undefined;

type AggregateBuilder = { skip(count: number): { limit(count: number): { run(): Promise<{ items: unknown[] }> } } };

async function aggregateAll(build: () => AggregateBuilder): Promise<AggregateRow[]> {
  const rows: AggregateRow[] = [];
  for (let skip = 0; ; skip += AGGREGATE_PAGE) {
    const result = await build().skip(skip).limit(AGGREGATE_PAGE).run();
    rows.push(...(result.items as AggregateRow[]));
    if (result.items.length < AGGREGATE_PAGE) return rows;
  }
}

function listingQuery(filters: ListingQuery) {
  let query = items.query(COLLECTIONS.listings);
  if (filters.status === 'DRAFT') query = query.and(items.filter().eq('status', 'DRAFT').or(items.filter().isEmpty('status')));
  else if (filters.status !== 'ALL') query = query.eq('status', filters.status);
  if (filters.categoryId) query = query.eq('categoryId', filters.categoryId);
  if (filters.from) query = query.ge('_createdDate', new Date(`${filters.from}T00:00:00`));
  if (filters.to) query = query.le('_createdDate', new Date(`${filters.to}T23:59:59.999`));
  const term = filters.search.trim();
  if (term) {
    query = query.and(
      items.filter().contains('title', term)
        .or(items.filter().contains('sellerName', term))
        .or(items.filter().contains('city', term))
        .or(items.filter().contains('location', term)),
    );
  }
  switch (filters.sort) {
    case 'oldest': return query.ascending('_createdDate');
    case 'priceDesc': return query.descending('price');
    case 'priceAsc': return query.ascending('price');
    case 'views': return query.descending('views');
    default: return query.descending('_createdDate');
  }
}

/** One page of listings, filtered and sorted by the database, with the total for the pager. */
export async function queryListingsPage(filters: ListingQuery, page: number, pageSize: number): Promise<ListingPage> {
  const result = await listingQuery(filters).skip(page * pageSize).limit(pageSize).find({ returnTotalCount: true });
  return { items: result.items as unknown as AdminListing[], totalCount: result.totalCount ?? result.items.length };
}

/** Counts per status plus view and save totals, computed by the database. */
export async function loadListingStats(): Promise<ListingStats> {
  const byStatus: Record<string, number> = {};
  try {
    const rows = await aggregateAll(() => items.aggregate(COLLECTIONS.listings).group('status').count());
    for (const row of rows) {
      const status = groupValue(row, 'status') || 'DRAFT';
      byStatus[status] = (byStatus[status] ?? 0) + Number(row.count ?? 0);
    }
  } catch {
    // Aggregation unavailable: fall back to one count per status.
    const counts = await Promise.all(LISTING_STATUSES.map((status) => listingQuery({ status, categoryId: '', search: '', from: '', to: '', sort: 'newest' }).count()));
    LISTING_STATUSES.forEach((status, index) => { byStatus[status] = counts[index]; });
  }
  let views: number | null = null;
  let saves: number | null = null;
  try {
    const result = await items.aggregate(COLLECTIONS.listings).sum('views', 'views').sum('favoriteCount', 'saves').run();
    const row = (result.items[0] ?? {}) as AggregateRow;
    views = Number(row.views ?? 0);
    saves = Number(row.saves ?? 0);
  } catch (error) {
    console.warn('Unable to total listing views and saves', error);
  }
  const total = Object.values(byStatus).reduce((sum, count) => sum + count, 0);
  return { total, byStatus, views, saves };
}

/** The small lists the overview shows, each fetched as its own short query. */
export async function loadListingHighlights(): Promise<ListingHighlights> {
  const days = Array.from({ length: 7 }, (_, index) => {
    const start = new Date(); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - (6 - index));
    const end = new Date(start); end.setDate(end.getDate() + 1);
    return { start, end };
  });
  const [pending, topViewed, newest, ...dailyNew] = await Promise.all([
    items.query(COLLECTIONS.listings).eq('status', 'PENDING').ascending('_createdDate').limit(5).find(),
    items.query(COLLECTIONS.listings).eq('status', 'ACTIVE').descending('views').limit(5).find(),
    items.query(COLLECTIONS.listings).descending('_createdDate').limit(5).find(),
    ...days.map(({ start, end }) => items.query(COLLECTIONS.listings).ge('_createdDate', start).lt('_createdDate', end).count()),
  ]);
  return {
    pending: pending.items as unknown as AdminListing[],
    topViewed: topViewed.items as unknown as AdminListing[],
    newest: newest.items as unknown as AdminListing[],
    dailyNew: dailyNew as number[],
  };
}

/** Listings by ID, for sections that reference a few listings (reports, conversations, reviews). */
export async function loadListingsByIds(ids: string[]): Promise<AdminListing[]> {
  const unique = [...new Set(ids.filter(Boolean))];
  const chunks: string[][] = [];
  for (let index = 0; index < unique.length; index += 100) chunks.push(unique.slice(index, index + 100));
  const results = await Promise.all(chunks.map((chunk) => items.query(COLLECTIONS.listings).hasSome('_id', chunk).limit(chunk.length).find()));
  return results.flatMap((result) => result.items as unknown as AdminListing[]);
}

/** Every listing of one seller, paged through; used when suspending or reinstating them. */
export async function loadListingsBySeller(sellerId: string): Promise<AdminListing[]> {
  const listings: AdminListing[] = [];
  let result = await items.query(COLLECTIONS.listings).eq('sellerId', sellerId).limit(QUERY_LIMIT).find();
  listings.push(...(result.items as unknown as AdminListing[]));
  while (result.hasNext()) {
    result = await result.next();
    listings.push(...(result.items as unknown as AdminListing[]));
  }
  return listings;
}

/** Listing count per category slug. */
export async function loadCategoryUsage(): Promise<Record<string, number>> {
  const rows = await aggregateAll(() => items.aggregate(COLLECTIONS.listings).group('categoryId').count());
  return Object.fromEntries(rows.map((row) => [groupValue(row, 'categoryId') ?? '', Number(row.count ?? 0)]));
}

/** Listing, active, and sold counts per seller. */
export async function loadSellerListingStats(): Promise<SellerListingStats> {
  const rows = await aggregateAll(() => items.aggregate(COLLECTIONS.listings).group('sellerId', 'sellerName', 'status').count());
  const stats: SellerListingStats = {};
  for (const row of rows) {
    const sellerId = groupValue(row, 'sellerId');
    if (!sellerId) continue;
    const entry = (stats[sellerId] ??= { listings: 0, active: 0, sold: 0 });
    const count = Number(row.count ?? 0), status = groupValue(row, 'status');
    entry.name ??= groupValue(row, 'sellerName');
    entry.listings += count;
    if (status === 'ACTIVE') entry.active += count;
    if (status === 'SOLD') entry.sold += count;
  }
  return stats;
}
export const loadCategories = async () =>
  (await list<AdminCategory>(COLLECTIONS.categories)).sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
export const loadReports = () => list<AdminReport>(COLLECTIONS.reports, '_createdDate');
export const loadConversations = () => list<AdminConversation>(COLLECTIONS.conversations, '_updatedDate');
export const loadProfiles = () => list<AdminProfile>(COLLECTIONS.profiles, '_createdDate');
export const loadReviews = () => list<AdminReview>(COLLECTIONS.reviews, '_createdDate');
export const loadAuditLog = () => list<AdminAuditEntry>(COLLECTIONS.auditLog, '_createdDate');
export const loadVendorApplications = () => list<AdminVendorApplication>(COLLECTIONS.vendorApplications, '_updatedDate');

/**
 * Approves or rejects a seller application, then tells the applicant in the app and by email.
 * `feedback` is required when rejecting and optional when approving.
 */
export async function reviewVendorApplication(application: AdminVendorApplication, status: 'APPROVED' | 'REJECTED', feedback: string): Promise<AdminVendorApplication> {
  const saved = await patch(COLLECTIONS.vendorApplications, application, { status, feedback, reviewedAt: new Date() });
  if (application.memberId) {
    await notifySeller(application.memberId, { kind: status === 'APPROVED' ? 'VENDOR_APPROVED' : 'VENDOR_REJECTED', reason: feedback });
  }
  return saved;
}
/** The site's payment currency in Wix, read by the backend (the dashboard can't read the app instance itself). */
export async function loadSiteCurrency(): Promise<string> {
  const response = await httpClient.fetchWithAuth(new URL('/api/me', import.meta.url).href);
  if (!response.ok) throw new Error(`Site currency request failed (${response.status})`);
  const data = await response.json() as { marketplace?: { siteCurrency?: string } };
  return data.marketplace?.siteCurrency ?? '';
}

/**
 * Calls one of the app's admin API routes as the signed-in Wix user. A failure carries the API's
 * explanation in the dashboard language.
 */
async function adminApi<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const response = await httpClient.fetchWithAuth(new URL(path, import.meta.url).href, {
    method: init.method ?? 'GET',
    headers: init.body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const data = await response.json().catch(() => ({})) as T & { errorKey?: string; errorParams?: Params };
  if (!response.ok) throw Object.assign(new Error(data.errorKey ? translateKey(data.errorKey, data.errorParams) : ''), { status: response.status });
  return data;
}

/** Settles a buyer's request from the dashboard: refund the seller's items, or close it with a note. */
export const settleOrderRequest = (orderId: string, issueId: string, action: 'REFUND' | 'CLOSE', note = '') =>
  adminApi<{ order: AdminOrder }>('/api/admin/order-requests', { method: 'POST', body: { orderId, issueId, action, note } }).then((result) => result.order);

/** Adds search keys to listings that have none (created before typo-tolerant search). Returns how many were updated. */
export async function indexListingsForSearch(): Promise<number> {
  let offset = 0, updated = 0;
  for (let batch = 0; batch < 200; batch++) {
    const result = await adminApi<{ updated: number; nextOffset: number; done: boolean }>('/api/admin/listings', { method: 'POST', body: { action: 'INDEX', offset } });
    updated += result.updated; offset = result.nextOffset;
    if (result.done) break;
  }
  return updated;
}

/** The latest paid promotions, newest first. */
export async function loadPromotions(limit = 20): Promise<AdminPromotion[]> {
  const result = await items.query(COLLECTIONS.promotions).eq('status', 'PAID').descending('paidAt').limit(limit).find();
  return result.items as unknown as AdminPromotion[];
}

/** The site owner's Stripe connection (never the key itself). */
export const loadStripePlatform = () => adminApi<StripePlatformSummary>('/api/stripe/platform');
export const connectStripe = (secretKey: string, mode: StripeMode) => adminApi<StripePlatformSummary>('/api/stripe/platform', { method: 'POST', body: { secretKey, mode } });
export const disconnectStripe = () => adminApi<StripePlatformSummary>('/api/stripe/platform', { method: 'DELETE' });
/** Re-reads every unfinished seller account from Stripe. */
export const syncStripeAccounts = () => adminApi<{ checked: number }>('/api/stripe/sync', { method: 'POST' });
export const loadStripeAccounts = () => list<AdminStripeAccount>(COLLECTIONS.stripeAccounts, '_updatedDate');

/** Sellers' payout status on the connected Stripe account (rows from another account or mode don't count). */
export function payoutStatuses(platform: StripePlatformSummary | null, accounts: AdminStripeAccount[]): Map<string, PayoutStatus> {
  const statuses = new Map<string, PayoutStatus>();
  if (!platform?.configured) return statuses;
  for (const account of accounts) {
    if (!account.memberId || account.platformAccountId !== platform.platformAccountId || Boolean(account.livemode) !== platform.livemode) continue;
    statuses.set(account.memberId, account.status ?? 'ONBOARDING');
  }
  return statuses;
}

export async function loadSettings(): Promise<AdminSettings | null> {
  const result = await items.query(COLLECTIONS.settings).limit(1).find();
  return (result.items[0] as unknown as AdminSettings | undefined) ?? null;
}
export async function loadMessages(conversationId: string): Promise<AdminMessage[]> {
  const result = await items.query(COLLECTIONS.messages).eq('conversationId', conversationId).ascending('_createdDate').limit(QUERY_LIMIT).find();
  return result.items as unknown as AdminMessage[];
}

/**
 * Deletes one message, then rebuilds the conversation summary (last message, last sender, unread
 * counts) from the messages that remain, so buyers and sellers never see a deleted message preview.
 */
export async function deleteMessage(conversation: AdminConversation, messageId: string): Promise<{ conversation: AdminConversation; messages: AdminMessage[] }> {
  await items.remove(COLLECTIONS.messages, messageId);
  const remaining = await loadMessages(conversation._id);
  const last = remaining[remaining.length - 1];
  const unreadFor = (memberId?: string) => remaining.filter((message) => message.read !== true && message.receiverId === memberId).length;
  const saved = await patch(COLLECTIONS.conversations, conversation, {
    lastMessage: last?.message?.slice(0, 200) ?? '',
    lastMessageAt: last ? (last.createdAt ?? last._createdDate ?? null) : null,
    lastSenderId: last?.senderId ?? '',
    buyerUnreadCount: unreadFor(conversation.buyerId),
    sellerUnreadCount: unreadFor(conversation.sellerId),
    updatedAt: new Date(),
  });
  return { conversation: saved, messages: remaining };
}

/** Deletes a conversation together with every message in it. */
export async function deleteConversation(conversationId: string): Promise<void> {
  // Messages first, so a failure never leaves orphaned messages behind an already-deleted conversation.
  for (;;) {
    const batch = await items.query(COLLECTIONS.messages).eq('conversationId', conversationId).limit(QUERY_LIMIT).find();
    if (batch.items.length === 0) break;
    await items.bulkRemove(COLLECTIONS.messages, batch.items.map((item) => item._id as string));
  }
  await items.remove(COLLECTIONS.conversations, conversationId);
}

/** `items.update` replaces the whole item, so changes are always merged onto the current copy. */
async function patch<T extends Item>(collectionId: string, current: T, changes: Partial<T>): Promise<T> {
  const updated = await items.update(collectionId, { ...current, ...changes, _id: current._id });
  return updated as unknown as T;
}

export async function updateListing(listing: AdminListing, changes: Partial<AdminListing>): Promise<AdminListing> {
  // Search reads these keys: keep them in step with the text they come from.
  const text = (['title', 'description', 'location', 'city'] as const).some((key) => changes[key] !== undefined);
  const indexed = text ? { ...changes, searchKeys: listingSearchKeys({ ...listing, ...changes }) } : changes;
  // Updating a whole listing from the dashboard can overwrite a checkout's newer stock or holds.
  const fields = Object.entries({ ...indexed, updatedAt: new Date() }).filter(([fieldPath]) => fieldPath !== '_id');
  const modifications = fields.map(([fieldPath, value]) => value === undefined
    ? { fieldPath, action: 'REMOVE_FIELD' as const }
    : { fieldPath, action: 'SET_FIELD' as const, value });
  return items.patch<AdminListing>(COLLECTIONS.listings, listing._id, modifications);
}

/** Status transitions also stamp the dates the site relies on. */
export function setListingStatus(listing: AdminListing, status: ListingStatus, rejectionReason?: string) {
  const changes: Partial<AdminListing> = { status };
  if (status === 'ACTIVE' && !listing.publishedAt) changes.publishedAt = new Date();
  if (status === 'SOLD') { changes.soldAt = new Date(); changes.salePending = false; }
  if (status === 'REJECTED') changes.rejectionReason = rejectionReason ?? '';
  else if (listing.rejectionReason) changes.rejectionReason = '';
  return updateListing(listing, changes).then(async (saved) => {
    // A listing going live alerts members whose saved searches it matches.
    if (status === 'ACTIVE' && listing.status !== 'ACTIVE') {
      await adminApi('/api/admin/listings', { method: 'POST', body: { action: 'PUBLISHED', listingId: listing._id } }).catch((error) => console.warn('Unable to send saved-search alerts', error));
    }
    if (listing.sellerId && listing.sellerId !== 'site-admin' && listing.status !== status && ['ACTIVE', 'REJECTED'].includes(status)) {
      await notifySeller(listing.sellerId, {
        kind: status === 'ACTIVE' ? 'LISTING_APPROVED' : 'LISTING_REJECTED',
        listingTitle: listing.title, reason: rejectionReason,
      }, listing._id);
    }
    return saved;
  });
}

/**
 * Leaves an in-app update for the seller and, because the change is important, emails them too.
 * The update stores its kind and details, so the seller sees it in the marketplace language even
 * if it changes later; the title and message are kept as a fallback. Notification failures never
 * undo the admin action that triggered them.
 */
export async function notifySeller(memberId: string, details: SellerUpdateDetails & { kind: ImportantEmailKind }, listingId?: string): Promise<void> {
  const { title, message } = sellerUpdateText(details, t);
  const email: ImportantEmailInput = { kind: details.kind, memberId, listingTitle: details.listingTitle, reason: details.reason };
  const results = await Promise.allSettled([
    items.insert(COLLECTIONS.notifications, {
      memberId, title, message, kind: details.kind, listingTitle: details.listingTitle ?? '', reason: details.reason ?? '',
      listingId: listingId ?? '', read: false, createdAt: new Date(),
    }),
    sendImportantEmail(email),
  ]);
  for (const result of results) if (result.status === 'rejected') console.warn('Unable to notify seller', result.reason);
}

export async function createListing(values: Partial<AdminListing>): Promise<AdminListing> {
  const now = new Date();
  // Listing detail links use this slug, so it is set at creation and never changed.
  const slug = await uniqueListingSlug(values.title ?? '', async (candidate) => (await items.query(COLLECTIONS.listings).eq('slug', candidate).count()) > 0);
  const created = await items.insert(COLLECTIONS.listings, {
    views: 0, favoriteCount: 0, messageCount: 0, salePending: false,
    sellerId: 'site-admin', sellerName: t('common.marketplaceTeam'),
    ...values,
    slug, searchKeys: listingSearchKeys(values),
    publishedAt: values.status === 'ACTIVE' ? now : null,
    createdAt: now, updatedAt: now,
  });
  return created as unknown as AdminListing;
}

export async function deleteListing(id: string) {
  const listing = await items.get(COLLECTIONS.listings, id, { consistentRead: true });
  if (!listing) return;
  const condition = inventoryRemovalCondition(listing);
  if (!condition) throw new Error(t('api.itemReserved'));
  if (!await items.remove(COLLECTIONS.listings, id, { condition })) throw new Error(t('api.inventoryChanged'));
}

export function updateReport(report: AdminReport, status: ReportStatus, resolution: string, moderatorNotes = report.moderatorNotes ?? '') {
  return patch(COLLECTIONS.reports, report, { status, resolution, moderatorNotes, resolvedAt: status === 'OPEN' ? undefined : new Date() });
}

export const updateProfile = (profile: AdminProfile, changes: Partial<AdminProfile>) => patch(COLLECTIONS.profiles, profile, changes);
export async function createAuditLog(label: string, entityId: string, entityType = 'Marketplace') {
  return items.insert(COLLECTIONS.auditLog, { action: label, entityType, entityId, label, actorName: t('dash.audit.actor'), createdAt: new Date() });
}
export async function markNotificationsRead(memberId: string) {
  const notifications = await list<Item & { memberId?: string; read?: boolean }>(COLLECTIONS.notifications);
  await Promise.all(notifications.filter((item) => item.memberId === memberId && !item.read).map((item) => patch(COLLECTIONS.notifications, item, { read: true })));
}

export const updateCategory = (category: AdminCategory, changes: Partial<AdminCategory>) => patch(COLLECTIONS.categories, category, changes);
export async function createCategory(values: Partial<AdminCategory>): Promise<AdminCategory> {
  return (await items.insert(COLLECTIONS.categories, { enabled: true, ...values })) as unknown as AdminCategory;
}
export const deleteCategory = (id: string) => items.remove(COLLECTIONS.categories, id);
/** Inserts the built-in categories and subcategories whose slugs are not in the collection yet. */
export async function addMissingDefaultCategories(existing: AdminCategory[]): Promise<AdminCategory[]> {
  const known = new Set(existing.map((category) => category.slug));
  const missing = defaultCategories.filter((category) => !known.has(category.slug));
  if (!missing.length) return [];
  await items.bulkInsert(COLLECTIONS.categories, missing.map((category) => ({ ...category, enabled: true })));
  const added = new Set(missing.map((category) => category.slug));
  return (await loadCategories()).filter((category) => added.has(category.slug ?? ''));
}

export const deleteReview = (id: string) => items.remove(COLLECTIONS.reviews, id);

export async function saveSettings(current: AdminSettings | null, values: SettingsValues): Promise<AdminSettings> {
  if (current) return patch(COLLECTIONS.settings, current, values);
  return (await items.insert(COLLECTIONS.settings, values)) as unknown as AdminSettings;
}

/** Saves the marketplace language (dashboard, site widgets, editor components and emails all use it). */
export async function saveLanguage(current: AdminSettings | null, language: Locale): Promise<AdminSettings> {
  if (current) return patch(COLLECTIONS.settings, current, { language });
  return (await items.insert(COLLECTIONS.settings, { language })) as unknown as AdminSettings;
}

export function slugify(value: string): string {
  return value.trim().toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

/** A listing's price in the dashboard language; an invalid currency code shows the plain amount. */
export function formatPrice(listing: Pick<AdminListing, 'price' | 'currency'>): string {
  const price = listing.price ?? 0;
  if (!listing.currency) return formatNumber(price);
  const formatted = formatNumber(price, { style: 'currency', currency: listing.currency });
  return formatted === String(price) ? `${formatNumber(price)} ${listing.currency}` : formatted;
}

/** A date in the dashboard language, or a dash when there is none. */
export function formatDate(value: Date | string | null | undefined): string {
  return formatDateIn(value) || '—';
}

/** A message safe to show in the dashboard: never raw SDK or browser text such as "Failed to fetch". */
export function errorMessage(error: unknown, fallback: string): string {
  return friendlyErrorMessage(error, fallback);
}
