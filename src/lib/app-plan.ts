import { appInstances } from '@wix/app-management';
import { auth } from '@wix/essentials';
import { WIX_BUSINESS_PLAN_ID, WIX_PRO_PLAN_ID } from 'astro:env/server';
import { COLLECTIONS } from './collections';
import { countListings } from './listing-counts';
import { elevatedQuery, HttpError, patchFields } from './server';

export type PlanTier = 'basic' | 'pro' | 'business' | 'unknown';

export interface PlanState {
  instanceId: string;
  tier: PlanTier;
  listingLimit: number | null;
  activeListingCount: number;
  freeTrialAvailable: boolean;
  trialStatus: string | null;
  trialEndDate: string | null;
}

const BASIC_LISTING_LIMIT = 2;
const PRO_LISTING_LIMIT = 25;
const PAGE_SIZE = 100;
const elevatedGetAppInstance = auth.elevate(appInstances.getAppInstance);
let lastBasicReconciliationAt = 0;

type ListingRow = { _id: string; status?: string };

async function activeListings(): Promise<ListingRow[]> {
  const rows: ListingRow[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const page = await elevatedQuery(COLLECTIONS.listings, {
      filter: { status: 'ACTIVE' },
      sort: [{ fieldName: '_createdDate', order: 'ASC' }],
      paging: { limit: PAGE_SIZE, offset },
    });
    rows.push(...page.items as ListingRow[]);
    if (page.items.length < PAGE_SIZE) break;
  }
  return rows;
}

async function archiveExcessListings(rows: ListingRow[], limit: number): Promise<void> {
  const excess = rows.slice(limit);
  for (const listing of excess) {
    await patchFields(COLLECTIONS.listings, listing._id, { status: 'ARCHIVED', updatedAt: new Date() });
  }
  if (excess.length) console.info(`[plans] Archived ${excess.length} active listing(s) above the Basic plan limit`);
}

async function reconcileBasicListings(force: boolean): Promise<void> {
  if (!force && Date.now() - lastBasicReconciliationAt < 30_000) return;
  const count = await countListings({ status: 'ACTIVE' });
  if (count > BASIC_LISTING_LIMIT) {
    const rows = await activeListings();
    await archiveExcessListings(rows, BASIC_LISTING_LIMIT);
  }
  lastBasicReconciliationAt = Date.now();
}

function isoDate(value: Date | null | undefined): string | null {
  return value instanceof Date && Number.isFinite(value.getTime()) ? value.toISOString() : null;
}

async function currentPlan() {
  const { instance } = await elevatedGetAppInstance();
  const instanceId = instance?.instanceId;
  if (!instance || !instanceId || typeof instance.isFree !== 'boolean') {
    throw new Error('Wix did not return a complete app instance billing state.');
  }

  const packageName = instance.billing?.packageName?.trim();
  const proPlanId = WIX_PRO_PLAN_ID?.trim();
  const businessPlanId = WIX_BUSINESS_PLAN_ID?.trim();
  let tier: PlanTier = 'unknown';
  if (instance.isFree) tier = 'basic';
  else if (packageName && proPlanId && packageName === proPlanId) tier = 'pro';
  else if (packageName && businessPlanId && packageName === businessPlanId) tier = 'business';

  if (!instance.isFree && tier === 'unknown') {
    console.error('[plans] Paid Wix plan ID is not mapped to Pro or Business', packageName ?? '(missing)');
  }

  return { instance, instanceId, tier };
}

/** Reconciles listings only after Wix confirms a site is on the free Basic plan. */
export async function reconcileExpiredPlan(): Promise<void> {
  try {
    const { instance, tier } = await currentPlan();
    if (instance.isFree && tier === 'basic') await reconcileBasicListings(false);
  } catch (error) {
    console.error('[plans] Unable to confirm the current plan before listing read', error);
  }
}

/** Reads current billing and listing usage for the site dashboard. */
export async function getPlanState(): Promise<PlanState> {
  const { instance, instanceId, tier } = await currentPlan();
  if (tier === 'basic') await reconcileBasicListings(true);

  const listingLimit = tier === 'business' ? null : tier === 'pro' ? PRO_LISTING_LIMIT : BASIC_LISTING_LIMIT;
  const activeListingCount = await countListings({ status: 'ACTIVE' });

  return {
    instanceId,
    tier,
    listingLimit,
    activeListingCount,
    freeTrialAvailable: instance.freeTrialAvailable === true,
    trialStatus: instance.billing?.freeTrialInfo?.status ?? null,
    trialEndDate: isoDate(instance.billing?.freeTrialInfo?.endDate),
  };
}

/** Rejects any action that would exceed the current plan's active listing allowance. */
export async function assertListingCapacity(): Promise<void> {
  const state = await getPlanState();
  if (state.listingLimit === null || state.activeListingCount < state.listingLimit) return;
  throw new HttpError(409, 'api.planListingLimit', { limit: state.listingLimit });
}

