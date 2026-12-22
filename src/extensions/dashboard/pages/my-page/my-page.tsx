import { useCallback, useEffect, useMemo, useState } from 'react';
import { Toaster, toast } from 'sonner';
import {
  ChartColumnIcon, FlagIcon, GlobeIcon, LayoutDashboardIcon, ReceiptIcon, ListChecksIcon, PackageIcon, PlusIcon, RefreshCwIcon,
  ScrollTextIcon, SettingsIcon, StoreIcon, TagsIcon, TriangleAlertIcon, UserCheckIcon, UsersIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import type { ListingStatus } from '@/lib/types';
import { cn } from '@/lib/utils';
import '@/styles/global.css';
import { formatList, formatNumber, isLocale, LOCALES, t, type MessageKey } from '@/lib/i18n';
import { rememberedLanguage, setDashboardLanguage } from '@/lib/i18n/dashboard';
import { useLocale } from '@/lib/i18n/react';
import {
  addMissingDefaultCategories, createCategory, createListing, deleteCategory, deleteListing, deleteReview, errorMessage,
  loadCategories, loadListings, loadProfiles, loadReports, loadReviews, loadSettings,
  notifySeller, saveSettings, setListingStatus, updateCategory, updateListing, updateProfile, updateReport, createAuditLog, loadAuditLog,
  loadVendorApplications, reviewVendorApplication, loadSiteCurrency, loadPlan, saveLanguage, type AdminVendorApplication, type SettingsValues,
  loadStripePlatform, loadStripeAccounts, connectStripe, disconnectStripe, syncStripeAccounts, payoutStatuses, type AdminStripeAccount,
  type AdminCategory, type AdminListing, type AdminProfile, type AdminReport,
  type AdminReview, type AdminSettings, type AdminAuditEntry, type ReportStatus,
} from './data';
import { CategoriesSection } from './sections/categories';
import { ListingEditor } from './sections/listing-editor';
import { ListingsSection, type ListingFilter } from './sections/listings';
import { OverviewSection } from './sections/overview';
import { ReportsSection } from './sections/reports';
import { SellersSection } from './sections/sellers';
import { SettingsSection } from './sections/settings';
import { AuditLogSection } from './sections/audit-log';
import { PerformanceSection } from './sections/performance';
import { VendorApplicationsSection } from './sections/vendor-applications';
import { OrdersSection } from './sections/orders';
import { InventorySection } from './sections/inventory';
import type { StripeMode, StripePlatformSummary } from '@/lib/stripe';
import type { PlanState } from '@/lib/app-plan';
import { FloatingChecklist, useChecklistMode, type ChecklistItem } from './checklist';
import { Select, type Icon } from './ui';

const SECTIONS = ['overview', 'performance', 'listings', 'inventory', 'reports', 'categories', 'applications', 'sellers', 'orders', 'activity', 'settings'] as const;
export type SectionId = typeof SECTIONS[number];

const SECTION_STORAGE_KEY = 'marketplace-dashboard:section';
const APP_ID = '9a86bda9-ea6b-44da-8105-2f9a5408c065';

function readSection(): SectionId {
  try {
    const saved = window.sessionStorage.getItem(SECTION_STORAGE_KEY);
    return SECTIONS.find((section) => section === saved) ?? 'overview';
  } catch {
    return 'overview';
  }
}

/** `null` while creating a new listing; a listing while editing one. */
type Editor = { listing: AdminListing | null } | null;

type Data = {
  listings: AdminListing[]; categories: AdminCategory[]; reports: AdminReport[];
  profiles: AdminProfile[]; reviews: AdminReview[]; settings: AdminSettings | null;
  auditLog: AdminAuditEntry[]; applications: AdminVendorApplication[];
  /** The site's payment currency in Wix; the default when Settings has no currency. */
  siteCurrency: string;
  /** The site owner's Stripe connection, and sellers' Stripe accounts. */
  stripe: StripePlatformSummary | null;
  stripeAccounts: AdminStripeAccount[];
  plan: PlanState | null;
};

const emptyData: Data = { listings: [], categories: [], reports: [], profiles: [], reviews: [], settings: null, auditLog: [], applications: [], siteCurrency: '', stripe: null, stripeAccounts: [], plan: null };

const LOAD_LABELS: Record<keyof Data, MessageKey> = {
  listings: 'dash.load.listings', categories: 'dash.load.categories', reports: 'dash.load.reports',
  profiles: 'dash.load.profiles', reviews: 'dash.load.reviews', settings: 'dash.load.settings', auditLog: 'dash.load.auditLog',
  applications: 'dash.load.applications', siteCurrency: 'dash.load.siteCurrency', stripe: 'dash.load.stripe', stripeAccounts: 'dash.load.stripeAccounts',
  plan: 'dash.settings.pricing',
};

/** Toast after a listing status change, per new status. */
const STATUS_TOASTS: Record<ListingStatus, MessageKey> = {
  ACTIVE: 'dash.toast.listing.ACTIVE', PENDING: 'dash.toast.listing.PENDING', SOLD: 'dash.toast.listing.SOLD',
  DRAFT: 'dash.toast.listing.DRAFT', ARCHIVED: 'dash.toast.listing.ARCHIVED', REJECTED: 'dash.toast.listing.REJECTED',
};

const notify = (message: string, type: 'success' | 'error' = 'success') => {
  if (type === 'error') toast.error(message, { duration: 8000 });
  else toast.success(message);
};

export default function DashboardPage() {
  // Re-renders the whole dashboard when the language changes.
  const { locale, dir } = useLocale();
  const [data, setData] = useState<Data>(emptyData);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<{ items: (keyof Data)[]; reason: unknown } | null>(null);
  const [section, setSection] = useState<SectionId>(readSection);
  const [listingFilter, setListingFilter] = useState<ListingFilter>('ALL');
  const [listingSearch, setListingSearch] = useState('');
  const [editor, setEditor] = useState<Editor>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [settingsWrite, setSettingsWrite] = useState<'language' | 'preferences' | null>(null);
  const [stripeBusy, setStripeBusy] = useState(false);
  const [refreshingPayouts, setRefreshingPayouts] = useState(false);
  const [checklistMode, setChecklistMode] = useChecklistMode();
  const languageDisabled = loading || settingsWrite !== null || loadError?.items.includes('settings');

  const load = useCallback(async () => {
    setLoading(true);
    const planResult = await Promise.allSettled([loadPlan()]);
    const loaders = {
      listings: loadListings, categories: loadCategories, reports: loadReports,
      profiles: loadProfiles, reviews: loadReviews, settings: loadSettings, auditLog: loadAuditLog, applications: loadVendorApplications, siteCurrency: loadSiteCurrency,
      stripe: loadStripePlatform, stripeAccounts: loadStripeAccounts,
    } as const;
    const keys = Object.keys(loaders) as (keyof typeof loaders)[];
    const results = await Promise.allSettled(keys.map((key) => loaders[key]()));
    const next = { ...emptyData } as Record<keyof Data, unknown>;
    const failed: (keyof Data)[] = [];
    let reason: unknown;
    const plan = planResult[0];
    if (plan?.status === 'fulfilled') next.plan = plan.value;
    else {
      failed.push('plan');
      if (plan?.status === 'rejected') reason = plan.reason;
    }
    results.forEach((result, index) => {
      if (result.status === 'fulfilled') next[keys[index]] = result.value;
      else { failed.push(keys[index]); reason ??= result.reason; console.error(`Unable to load ${keys[index]}`, result.reason); }
    });
    const loaded = next as Data;
    if (!failed.includes('settings')) setDashboardLanguage(loaded.settings?.language);
    setData(loaded);
    setLoadError(failed.length ? { items: failed, reason } : null);
    setLoading(false);
  }, []);

  useEffect(() => { setDashboardLanguage(rememberedLanguage()); }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    try { window.sessionStorage.setItem(SECTION_STORAGE_KEY, section); } catch { /* storage unavailable */ }
  }, [section]);

  /**
   * Switches the dashboard right away and saves the choice on the marketplace settings, which
   * the site widgets, editor components and emails read. A failed save switches back.
   */
  async function changeLanguage(code: string) {
    if (languageDisabled || !isLocale(code) || code === locale) return;
    const previous = locale, name = LOCALES.find((item) => item.code === code)?.name ?? code;
    setSettingsWrite('language');
    setDashboardLanguage(code);
    try {
      const saved = await saveLanguage(data.settings, code);
      setData((current) => ({ ...current, settings: saved }));
      try { await createAuditLog(t('dash.language.audit', { language: name }), saved._id, 'Settings'); } catch (error) { console.warn('Unable to record dashboard activity', error); }
      notify(t('dash.language.saved', { language: name }));
    } catch (error) {
      setDashboardLanguage(previous);
      notify(t('dash.toast.failure', { failure: t('dash.language.saveFailed'), reason: errorMessage(error, t('dash.unexpectedError')) }), 'error');
    } finally {
      setSettingsWrite(null);
    }
  }

  /** Runs one write, keeps the row disabled meanwhile, and reports the outcome as a toast. */
  async function attempt(id: string, action: () => Promise<void>, success: string, failure: string): Promise<boolean> {
    setBusyId(id);
    try {
      await action();
      try { await createAuditLog(success, id); } catch (error) { console.warn('Unable to record dashboard activity', error); }
      notify(success);
      return true;
    } catch (error) {
      notify(t('dash.toast.failure', { failure, reason: errorMessage(error, t('dash.unexpectedError')) }), 'error');
      return false;
    } finally {
      setBusyId(null);
    }
  }

  /** Same as `attempt`, for callers that don't need to know whether it succeeded. */
  async function run(id: string, action: () => Promise<void>, success: string, failure: string): Promise<void> {
    await attempt(id, action, success, failure);
  }

  const replaceListing = (listing: AdminListing) =>
    setData((current) => ({ ...current, listings: current.listings.map((item) => (item._id === listing._id ? listing : item)) }));

  const changeStatus = (listing: AdminListing, status: ListingStatus, reason?: string) =>
    run(listing._id, async () => replaceListing(await setListingStatus(listing, status, reason)),
      t(STATUS_TOASTS[status]), t('dash.toast.updateListingFailed'));

  const removeListing = (listing: AdminListing) =>
    run(listing._id, async () => {
      await deleteListing(listing._id);
      setData((current) => ({ ...current, listings: current.listings.filter((item) => item._id !== listing._id) }));
    }, t('dash.toast.listingDeleted'), t('dash.toast.deleteListingFailed'));

  async function saveListing(values: Partial<AdminListing>) {
    const existing = editor?.listing;
    if (existing) {
      let saved = await updateListing(existing, values);
      if (values.status && values.status !== existing.status) saved = await setListingStatus(saved, values.status, values.rejectionReason);
      replaceListing(saved);
      try { await createAuditLog(t('dash.toast.listingSaved'), existing._id, 'Listing'); } catch (error) { console.warn('Unable to record dashboard activity', error); }
      notify(t('dash.toast.listingSaved'));
    } else {
      const created = await createListing(values);
      setData((current) => ({ ...current, listings: [created, ...current.listings] }));
      try { await createAuditLog(t('dash.toast.listingCreated'), created._id, 'Listing'); } catch (error) { console.warn('Unable to record dashboard activity', error); }
      notify(t('dash.toast.listingCreated'));
    }
    setEditor(null);
  }

  const resolveReport = (report: AdminReport, status: ReportStatus, resolution: string) =>
    run(report._id, async () => {
      const saved = await updateReport(report, status, resolution);
      setData((current) => ({ ...current, reports: current.reports.map((item) => (item._id === saved._id ? saved : item)) }));
    }, t(`dash.toast.report.${status}`), t('dash.toast.updateReportFailed'));

  const archiveReported = (listing: AdminListing, report: AdminReport) =>
    run(report._id, async () => {
      replaceListing(await setListingStatus(listing, 'ARCHIVED'));
      const saved = await updateReport(report, 'RESOLVED', report.resolution ?? t('dash.reports.archivedResolution'));
      setData((current) => ({ ...current, reports: current.reports.map((item) => (item._id === saved._id ? saved : item)) }));
    }, t('dash.toast.archivedAndResolved'), t('dash.toast.archiveFailed'));

  const addCategory = async (values: Partial<AdminCategory>) => {
    await run('new-category', async () => {
      const created = await createCategory(values);
      setData((current) => ({ ...current, categories: [...current.categories, created].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)) }));
    }, t('dash.toast.categoryAdded'), t('dash.toast.addCategoryFailed'));
  };

  const editCategory = async (category: AdminCategory, changes: Partial<AdminCategory>) => {
    await run(category._id, async () => {
      const saved = await updateCategory(category, changes);
      setData((current) => ({
        ...current,
        categories: current.categories.map((item) => (item._id === saved._id ? saved : item)).sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
      }));
    }, t('dash.toast.categoryUpdated'), t('dash.toast.updateCategoryFailed'));
  };

  const importDefaultCategories = () =>
    run('import-categories', async () => {
      const created = await addMissingDefaultCategories(data.categories);
      setData((current) => ({ ...current, categories: [...current.categories, ...created].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)) }));
    }, t('dash.toast.defaultsAdded'), t('dash.toast.addDefaultsFailed'));

  const removeCategory = (category: AdminCategory) =>
    run(category._id, async () => {
      await deleteCategory(category._id);
      setData((current) => ({ ...current, categories: current.categories.filter((item) => item._id !== category._id) }));
    }, t('dash.toast.categoryDeleted'), t('dash.toast.deleteCategoryFailed'));

  const removeReview = (review: AdminReview) =>
    run(review._id, async () => {
      await deleteReview(review._id);
      setData((current) => ({ ...current, reviews: current.reviews.filter((item) => item._id !== review._id) }));
    }, t('dash.toast.reviewDeleted'), t('dash.toast.deleteReviewFailed'));

  const toggleSellerSuspension = (profile: AdminProfile, suspended: boolean) =>
    run(profile._id, async () => {
      const saved = await updateProfile(profile, { suspended, suspendedAt: suspended ? new Date() : null, suspensionReason: suspended ? t('dash.sellers.suspendedReason') : '' });
      const sellerListings = data.listings.filter((listing) => listing.sellerId === profile.memberId);
      for (const listing of sellerListings) {
        if (suspended && listing.status === 'ACTIVE') {
          const archived = await updateListing(listing, { status: 'ARCHIVED', suspendedPreviousStatus: 'ACTIVE', updatedAt: new Date() });
          replaceListing(archived);
        } else if (!suspended && listing.suspendedPreviousStatus) {
          const restored = await updateListing(listing, { status: listing.suspendedPreviousStatus, suspendedPreviousStatus: undefined, updatedAt: new Date() });
          replaceListing(restored);
        }
      }
      setData((current) => ({ ...current, profiles: current.profiles.map((item) => item._id === saved._id ? saved : item) }));
      if (profile.memberId) {
        await notifySeller(profile.memberId, { kind: suspended ? 'SELLER_SUSPENDED' : 'SELLER_REINSTATED', reason: suspended ? saved.suspensionReason : undefined });
      }
    }, t(suspended ? 'dash.toast.sellerSuspended' : 'dash.toast.sellerReinstated'), t('dash.toast.updateSellerFailed'));

  const reviewApplication = (application: AdminVendorApplication, status: 'APPROVED' | 'REJECTED', feedback: string) =>
    attempt(application._id, async () => {
      const saved = await reviewVendorApplication(application, status, feedback);
      setData((current) => ({ ...current, applications: current.applications.map((item) => (item._id === saved._id ? saved : item)) }));
    }, t(status === 'APPROVED' ? 'dash.toast.applicationApproved' : 'dash.toast.applicationRejected', { name: application.businessName || t('common.seller') }), t('dash.toast.updateApplicationFailed'));

  const saveReportNotes = (report: AdminReport, notes: string) =>
    run(report._id, async () => {
      const saved = await updateReport(report, report.status ?? 'OPEN', report.resolution ?? '', notes);
      setData((current) => ({ ...current, reports: current.reports.map((item) => item._id === saved._id ? saved : item) }));
    }, t('dash.toast.noteSaved'), t('dash.toast.saveNoteFailed'));

  const bulkListingStatus = (listings: AdminListing[], status: ListingStatus) => run('bulk-listings', async () => {
    for (const listing of listings) replaceListing(await setListingStatus(listing, status));
  }, t('dash.toast.bulkUpdated', { count: listings.length }), t('dash.toast.bulkFailed'));

  const storeSettings = async (values: SettingsValues) => {
    if (settingsWrite !== null) return;
    setSettingsWrite('preferences');
    try {
      await run('settings', async () => {
        const saved = await saveSettings(data.settings, values);
        setData((current) => ({ ...current, settings: saved }));
      }, t('dash.toast.settingsSaved'), t('dash.toast.saveSettingsFailed'));
    } finally {
      setSettingsWrite(null);
    }
  };

  /** Saves the site owner's Stripe key. False when Stripe or the app refused it (shown as a toast). */
  const saveStripeKey = async (secretKey: string, mode: StripeMode): Promise<boolean> => {
    setStripeBusy(true);
    try {
      return await attempt('stripe', async () => {
        const stripe = await connectStripe(secretKey, mode);
        setData((current) => ({ ...current, stripe }));
      }, t('dash.toast.stripeConnected'), t('dash.toast.stripeConnectFailed'));
    } finally { setStripeBusy(false); }
  };

  const removeStripe = async () => {
    setStripeBusy(true);
    try {
      await run('stripe', async () => {
        const stripe = await disconnectStripe();
        setData((current) => ({ ...current, stripe }));
      }, t('dash.toast.stripeDisconnected'), t('dash.toast.stripeDisconnectFailed'));
    } finally { setStripeBusy(false); }
  };

  /** Re-reads unfinished seller accounts from Stripe, then reloads their statuses. */
  const refreshPayouts = async () => {
    setRefreshingPayouts(true);
    try {
      await syncStripeAccounts();
      const stripeAccounts = await loadStripeAccounts();
      setData((current) => ({ ...current, stripeAccounts }));
      notify(t('dash.toast.payoutsRefreshed'));
    } catch (error) {
      notify(t('dash.toast.failure', { failure: t('dash.toast.payoutsRefreshFailed'), reason: errorMessage(error, t('dash.unexpectedError')) }), 'error');
    } finally { setRefreshingPayouts(false); }
  };

  const payouts = useMemo(() => (data.stripe?.configured ? payoutStatuses(data.stripe, data.stripeAccounts) : null), [data.stripe, data.stripeAccounts]);

  function navigate(next: SectionId, filter?: ListingFilter) {
    setEditor(null);
    setSection(next);
    if (filter) { setListingFilter(filter); setListingSearch(''); }
  }

  const openListing = (listing: AdminListing) => { setSection('listings'); setEditor({ listing }); };

  const counts = useMemo(() => {
    const sellerIds = new Set<string>();
    for (const profile of data.profiles) if (profile.memberId) sellerIds.add(profile.memberId);
    for (const listing of data.listings) if (listing.sellerId) sellerIds.add(listing.sellerId);
    return {
      pending: data.listings.filter((listing) => listing.status === 'PENDING').length,
      openReports: data.reports.filter((report) => (report.status ?? 'OPEN') === 'OPEN').length,
      pendingApplications: data.applications.filter((application) => application.status === 'PENDING').length,
      sellers: sellerIds.size,
    };
  }, [data]);

  const nav: { id: SectionId; label: string; icon: Icon; count?: number; attention?: boolean }[] = [
    { id: 'overview', label: t('dash.nav.overview'), icon: LayoutDashboardIcon },
    { id: 'performance', label: t('dash.nav.performance'), icon: ChartColumnIcon },
    { id: 'listings', label: t('dash.nav.listings'), icon: PackageIcon, count: counts.pending || data.listings.length, attention: counts.pending > 0 },
    { id: 'inventory', label: t('dash.nav.inventory'), icon: PackageIcon, count: data.listings.filter((listing) => (listing.stockQuantity ?? 1) <= 5).length },
    { id: 'reports', label: t('dash.nav.reports'), icon: FlagIcon, count: counts.openReports, attention: counts.openReports > 0 },
    { id: 'categories', label: t('dash.nav.categories'), icon: TagsIcon, count: data.categories.length },
    { id: 'applications', label: t('dash.nav.applications'), icon: UserCheckIcon, count: counts.pendingApplications, attention: counts.pendingApplications > 0 },
    { id: 'sellers', label: t('dash.nav.sellers'), icon: UsersIcon, count: counts.sellers },
    { id: 'orders', label: t('dash.nav.orders'), icon: ReceiptIcon },
    { id: 'activity', label: t('dash.nav.activity'), icon: ScrollTextIcon, count: data.auditLog.length },
    { id: 'settings', label: t('dash.nav.settings'), icon: SettingsIcon },
  ];
  const current = nav.find((item) => item.id === section) ?? nav[0];
  const planLabel = data.plan?.tier === 'basic' ? 'Basic' : data.plan?.tier === 'pro' ? 'Pro' : data.plan?.tier === 'business' ? 'Business' : '';
  const upgradeUrl = data.plan?.instanceId
    ? `https://www.wix.com/apps/upgrade/${APP_ID}?appInstanceId=${encodeURIComponent(data.plan.instanceId)}`
    : '';

  const checklist: ChecklistItem[] = [
    { id: 'categories', label: t('dash.checklist.categories.label'), description: t('dash.checklist.categories.description'), done: data.categories.length > 0, action: t('dash.checklist.categories.action'), onAction: () => navigate('categories') },
    { id: 'settings', label: t('dash.checklist.settings.label'), description: t('dash.checklist.settings.description'), done: data.settings !== null, action: t('dash.checklist.settings.action'), onAction: () => navigate('settings') },
    { id: 'listing', label: t('dash.checklist.listing.label'), description: t('dash.checklist.listing.description'), done: data.listings.some((listing) => listing.status === 'ACTIVE' || listing.status === 'SOLD'), action: t('dash.checklist.listing.action'), onAction: () => { setSection('listings'); setEditor({ listing: null }); } },
    { id: 'seller', label: t('dash.checklist.seller.label'), description: t('dash.checklist.seller.description'), done: counts.sellers > 0, action: t('dash.checklist.seller.action'), onAction: () => navigate('sellers') },
    { id: 'queue', label: t('dash.checklist.queue.label'), description: t('dash.checklist.queue.description', { count: counts.pending }), done: counts.pending === 0, action: t('dash.checklist.queue.action'), onAction: () => navigate('listings', 'PENDING') },
    { id: 'applications', label: t('dash.checklist.applications.label'), description: t('dash.checklist.applications.description', { count: counts.pendingApplications }), done: counts.pendingApplications === 0, action: t('dash.checklist.applications.action'), onAction: () => navigate('applications') },
    { id: 'reports', label: t('dash.checklist.reports.label'), description: t('dash.checklist.reports.description', { count: counts.openReports }), done: counts.openReports === 0, action: t('dash.checklist.reports.action'), onAction: () => navigate('reports') },
  ];
  const checklistDone = checklist.filter((item) => item.done).length;

  function renderMain() {
    if (loading) {
      return (
        <div className="space-y-5">
          <div className="space-y-2"><Skeleton className="h-7 w-48" /><Skeleton className="h-4 w-80" /></div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }, (_, index) => <Skeleton className="h-28 rounded-xl" key={index} />)}</div>
          <div className="grid gap-4 xl:grid-cols-2"><Skeleton className="h-64 rounded-xl" /><Skeleton className="h-64 rounded-xl" /></div>
        </div>
      );
    }
    switch (section) {
      case 'overview':
        return (
          <OverviewSection
            busyId={busyId} listings={data.listings}
            onApprove={(listing) => void changeStatus(listing, 'ACTIVE')} onNavigate={navigate} onOpenListing={openListing}
            reports={data.reports} reviews={data.reviews} sellerCount={counts.sellers}
          />
        );
      case 'listings':
        return editor ? (
          <ListingEditor
            categories={data.categories} defaultCurrency={data.settings?.defaultCurrency || data.siteCurrency}
            key={editor.listing?._id ?? 'new'} listing={editor.listing} onCancel={() => setEditor(null)} onSave={saveListing}
          />
        ) : (
          <ListingsSection
            busyId={busyId} categories={data.categories} filter={listingFilter} listings={data.listings}
            onCreate={() => setEditor({ listing: null })} onDelete={(listing) => removeListing(listing)}
            onBulkStatus={(listings, status) => bulkListingStatus(listings, status)}
            onEdit={(listing) => setEditor({ listing })} onFilterChange={setListingFilter} onSearchChange={setListingSearch}
            onStatus={(listing, status, reason) => changeStatus(listing, status, reason)} search={listingSearch}
          />
        );
      case 'inventory':
        return <InventorySection listings={data.listings} busyId={busyId} onEdit={openListing} />;
      case 'reports':
        return (
          <ReportsSection
            busyId={busyId} listings={data.listings} onArchiveListing={(listing, report) => archiveReported(listing, report)}
            onOpenListing={openListing} onResolve={(report, status, resolution) => resolveReport(report, status, resolution)} onSaveNotes={saveReportNotes} reports={data.reports}
          />
        );
      case 'categories':
        return (
          <CategoriesSection
            busyId={busyId} categories={data.categories} listings={data.listings}
            onCreate={addCategory} onDelete={removeCategory} onImportDefaults={importDefaultCategories} onUpdate={editCategory}
          />
        );
      case 'applications':
        return (
          <VendorApplicationsSection
            applications={data.applications} busyId={busyId} onOpenSettings={() => navigate('settings')}
            onReview={reviewApplication} requireSellerApproval={data.settings?.requireSellerApproval !== false}
            onRefreshPayouts={() => void refreshPayouts()} payouts={payouts} refreshingPayouts={refreshingPayouts}
          />
        );
      case 'sellers':
        return (
          <SellersSection
            busyId={busyId} listings={data.listings} onDeleteReview={removeReview}
            onViewSellerListings={(name) => { navigate('listings', 'ALL'); setListingSearch(name); }}
            onToggleSuspended={toggleSellerSuspension}
            profiles={data.profiles} reviews={data.reviews}
            onRefreshPayouts={() => void refreshPayouts()} payouts={payouts} refreshingPayouts={refreshingPayouts}
          />
        );
      case 'orders':
        return <OrdersSection stripeConnected={Boolean(data.stripe?.configured)} />;
      case 'settings':
        return (
          <SettingsSection
            languageSaving={settingsWrite === 'language'} onSave={storeSettings} saving={settingsWrite === 'preferences'} settings={data.settings} siteCurrency={data.siteCurrency}
            onConnectStripe={saveStripeKey} onDisconnectStripe={removeStripe} stripe={data.stripe} stripeBusy={stripeBusy}
          />
        );
      case 'activity':
        return <AuditLogSection />;
      case 'performance':
        return <PerformanceSection />;
    }
  }

  return (
    <main className="min-h-screen bg-gradient-to-b from-primary/[0.04] via-muted/40 to-muted/40 text-foreground" dir={dir} lang={locale}>
      <Toaster closeButton dir={dir} position={dir === 'rtl' ? 'top-left' : 'top-right'} richColors />
      <div className="mx-auto grid max-w-[1400px] items-start gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[248px_minmax(0,1fr)] lg:py-8">
        {/* Sidebar */}
        <aside aria-label={t('dash.nav.label')} className="space-y-4 lg:sticky lg:top-6">
          <div className="flex items-center gap-3 px-1">
            <span className="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-primary to-violet-600 text-primary-foreground shadow-md shadow-primary/25">
              <StoreIcon className="size-5" />
            </span>
            <div className="leading-tight">
              <p className="font-heading text-base font-semibold tracking-tight">OpenMarket</p>
              <p className="text-xs text-muted-foreground">{t('dash.brand.subtitle')}</p>
            </div>
          </div>

          <div className="rounded-2xl bg-card p-3 shadow-xs ring-1 ring-foreground/[0.06]">
            <p className="mb-2 flex items-center gap-2 px-1 text-xs font-medium text-muted-foreground"><GlobeIcon className="size-3.5" />{t('dash.language.label')}</p>
            <Select
              aria-label={t('dash.language.label')} className="min-w-0" disabled={languageDisabled}
              onValueChange={(code) => void changeLanguage(code)}
              options={LOCALES.map((item) => ({ value: item.code, label: item.name }))} value={locale}
            />
            <p className="mt-2 px-1 text-[11px] leading-snug text-muted-foreground">{t('dash.language.hint')}</p>
          </div>

          <nav className="rounded-2xl bg-card p-2 shadow-xs ring-1 ring-foreground/[0.06]">
            <ul className="flex gap-1 overflow-x-auto lg:flex-col">
              {nav.map((item) => {
                const active = section === item.id;
                const NavIcon = item.icon;
                return (
                  <li key={item.id}>
                    <button
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'group relative flex w-full cursor-pointer items-center gap-2.5 whitespace-nowrap rounded-xl px-3 py-2 text-start text-sm transition',
                        active ? 'bg-primary/10 font-medium text-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                      )}
                      onClick={() => navigate(item.id)}
                      type="button"
                    >
                      {active ? <span className="absolute start-0 top-2 bottom-2 hidden w-0.5 rounded-full bg-primary lg:block" /> : null}
                      <NavIcon className={cn('size-4 shrink-0', active ? 'text-primary' : 'text-muted-foreground group-hover:text-foreground')} />
                      <span className="flex-1">{item.label}</span>
                      {item.count ? (
                        <span className={cn(
                          'min-w-5 rounded-full px-1.5 text-center text-[11px] font-medium tabular-nums',
                          item.attention ? 'bg-amber-500 text-white' : active ? 'bg-primary/15 text-primary' : 'bg-muted text-muted-foreground',
                        )}>
                          {formatNumber(item.count)}
                        </span>
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>

          {!loading && (counts.pending > 0 || counts.openReports > 0 || counts.pendingApplications > 0) ? (
            <div className="hidden rounded-2xl bg-gradient-to-br from-amber-50 to-orange-50 p-4 text-sm ring-1 ring-amber-200/70 lg:block">
              <p className="flex items-center gap-2 font-medium text-amber-900"><TriangleAlertIcon className="size-4" />{t('dash.attention.title')}</p>
              <ul className="mt-2 space-y-1 text-amber-800">
                {counts.pending > 0 ? <li><button className="cursor-pointer hover:underline" onClick={() => navigate('listings', 'PENDING')} type="button">{t('dash.attention.listings', { count: counts.pending })}</button></li> : null}
                {counts.pendingApplications > 0 ? <li><button className="cursor-pointer hover:underline" onClick={() => navigate('applications')} type="button">{t('dash.attention.applications', { count: counts.pendingApplications })}</button></li> : null}
                {counts.openReports > 0 ? <li><button className="cursor-pointer hover:underline" onClick={() => navigate('reports')} type="button">{t('dash.attention.reports', { count: counts.openReports })}</button></li> : null}
              </ul>
            </div>
          ) : null}
        </aside>

        {/* Main */}
        <div className="min-w-0 space-y-6">
          <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-card/80 px-4 py-3 shadow-xs ring-1 ring-foreground/[0.06] backdrop-blur">
            <nav aria-label={t('dash.breadcrumb')} className="flex items-center gap-2 text-sm">
              <span className="text-muted-foreground">{t('common.marketplace')}</span>
              <span className="text-muted-foreground/50">/</span>
              <span className="font-medium">{current.label}</span>
            </nav>
            <div className="flex items-center gap-2">
              {checklistMode === 'hidden' ? (
                <Button onClick={() => setChecklistMode('open')} type="button" variant="ghost">
                  <ListChecksIcon />{t('dash.checklist.title')}<span className="text-xs text-muted-foreground tabular-nums">{t('dash.checklist.progress', { done: checklistDone, total: checklist.length })}</span>
                </Button>
              ) : null}
              <Button aria-label={t('dash.refresh')} disabled={loading || settingsWrite !== null} onClick={() => void load()} size="icon-lg" type="button" variant="outline">
                <RefreshCwIcon className={cn(loading && 'animate-spin')} />
              </Button>
              <Button onClick={() => { setSection('listings'); setEditor({ listing: null }); }} size="lg" type="button"><PlusIcon />{t('dash.newListing')}</Button>
            </div>
          </header>

          {data.plan ? (
            <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3" aria-label={data.plan.tier === 'unknown' ? t('dash.plan.unrecognized') : t('dash.plan.current', { plan: planLabel })}>
              <div className="space-y-1">
                <p className="font-medium">{data.plan.tier === 'unknown' ? t('dash.plan.unrecognized') : t('dash.plan.current', { plan: planLabel })}</p>
                {data.plan.tier !== 'unknown' ? (
                  <p className="text-sm text-muted-foreground">
                    {data.plan.listingLimit === null
                      ? t('dash.plan.listingsUnlimited', { count: data.plan.activeListingCount })
                      : t('dash.plan.listings', { count: data.plan.activeListingCount, limit: data.plan.listingLimit })}
                  </p>
                ) : null}
              </div>
              {data.plan.tier !== 'business' && upgradeUrl ? (
                <Button render={<a href={upgradeUrl} rel="noreferrer" target="_blank" />} type="button">
                  {data.plan.freeTrialAvailable ? t('dash.plan.startTrial') : t('dash.plan.upgrade')}
                </Button>
              ) : null}
            </section>
          ) : null}

          {loadError ? (
            <div className="flex gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive" role="alert">
              <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" />
              <span>{t('dash.load.failed', {
                items: formatList(loadError.items.map((key) => t(LOAD_LABELS[key]))),
                reason: errorMessage(loadError.reason, t('dash.tryAgain')),
              })} {t('dash.load.retryHint')}</span>
            </div>
          ) : null}

          {renderMain()}
        </div>
      </div>

      {!loading ? <FloatingChecklist items={checklist} mode={checklistMode} onModeChange={setChecklistMode} /> : null}
    </main>
  );
}
