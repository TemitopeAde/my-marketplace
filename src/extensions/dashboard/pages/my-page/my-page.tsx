import { useCallback, useEffect, useMemo, useState } from 'react';
import { Toaster, toast } from 'sonner';
import {
  ChartColumnIcon, FlagIcon, LayoutDashboardIcon, ListChecksIcon, MessagesSquareIcon, PackageIcon, PlusIcon, RefreshCwIcon,
  ScrollTextIcon, SettingsIcon, StoreIcon, TagsIcon, TriangleAlertIcon, UserCheckIcon, UsersIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import type { ListingStatus } from '@/lib/types';
import { cn } from '@/lib/utils';
import '@/styles/global.css';
import {
  addMissingDefaultCategories, createCategory, createListing, deleteCategory, deleteConversation, deleteListing, deleteMessage, deleteReview, errorMessage,
  loadCategories, loadConversations, loadListings, loadProfiles, loadReports, loadReviews, loadSettings,
  notifySeller, saveSettings, setListingStatus, updateCategory, updateListing, updateProfile, updateReport, createAuditLog, loadAuditLog,
  loadVendorApplications, reviewVendorApplication, loadSiteCurrency, type AdminVendorApplication, type SettingsValues,
  type AdminCategory, type AdminConversation, type AdminListing, type AdminProfile, type AdminReport,
  type AdminReview, type AdminSettings, type AdminAuditEntry, type AdminMessage, type ReportStatus,
} from './data';
import { CategoriesSection } from './sections/categories';
import { ConversationsSection } from './sections/conversations';
import { ListingEditor } from './sections/listing-editor';
import { ListingsSection, type ListingFilter } from './sections/listings';
import { OverviewSection } from './sections/overview';
import { ReportsSection } from './sections/reports';
import { SellersSection } from './sections/sellers';
import { SettingsSection } from './sections/settings';
import { AuditLogSection } from './sections/audit-log';
import { PerformanceSection } from './sections/performance';
import { VendorApplicationsSection } from './sections/vendor-applications';
import { FloatingChecklist, useChecklistMode, type ChecklistItem } from './checklist';
import type { Icon } from './ui';

export type SectionId = 'overview' | 'performance' | 'listings' | 'reports' | 'conversations' | 'categories' | 'applications' | 'sellers' | 'activity' | 'settings';

/** `null` while creating a new listing; a listing while editing one. */
type Editor = { listing: AdminListing | null } | null;

type Data = {
  listings: AdminListing[]; categories: AdminCategory[]; reports: AdminReport[]; conversations: AdminConversation[];
  profiles: AdminProfile[]; reviews: AdminReview[]; settings: AdminSettings | null;
  auditLog: AdminAuditEntry[]; applications: AdminVendorApplication[];
  /** The site's payment currency in Wix; the default when Settings has no currency. */
  siteCurrency: string;
};

const emptyData: Data = { listings: [], categories: [], reports: [], conversations: [], profiles: [], reviews: [], settings: null, auditLog: [], applications: [], siteCurrency: '' };

const LOAD_LABELS: Record<keyof Data, string> = {
  listings: 'listings', categories: 'categories', reports: 'reports', conversations: 'conversations',
  profiles: 'seller profiles', reviews: 'reviews', settings: 'settings', auditLog: 'the activity log', applications: 'seller applications', siteCurrency: 'the site currency',
};

const notify = (message: string, type: 'success' | 'error' = 'success') => {
  if (type === 'error') toast.error(message, { duration: 8000 });
  else toast.success(message);
};

export default function DashboardPage() {
  const [data, setData] = useState<Data>(emptyData);
  const [loading, setLoading] = useState(true);
  const [loadErrors, setLoadErrors] = useState<string[]>([]);
  const [section, setSection] = useState<SectionId>('overview');
  const [listingFilter, setListingFilter] = useState<ListingFilter>('ALL');
  const [listingSearch, setListingSearch] = useState('');
  const [editor, setEditor] = useState<Editor>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [checklistMode, setChecklistMode] = useChecklistMode();

  const load = useCallback(async () => {
    setLoading(true);
    const loaders = {
      listings: loadListings, categories: loadCategories, reports: loadReports, conversations: loadConversations,
      profiles: loadProfiles, reviews: loadReviews, settings: loadSettings, auditLog: loadAuditLog, applications: loadVendorApplications, siteCurrency: loadSiteCurrency,
    } as const;
    const keys = Object.keys(loaders) as (keyof Data)[];
    const results = await Promise.allSettled(keys.map((key) => loaders[key]()));
    const next = { ...emptyData } as Record<keyof Data, unknown>;
    const failed: string[] = [];
    let reason: unknown;
    results.forEach((result, index) => {
      if (result.status === 'fulfilled') next[keys[index]] = result.value;
      else { failed.push(LOAD_LABELS[keys[index]]); reason ??= result.reason; console.error(`Unable to load ${keys[index]}`, result.reason); }
    });
    setData(next as Data);
    setLoadErrors(failed.length ? [`We couldn’t load ${failed.join(', ')}. ${errorMessage(reason, 'Please try again.')}`] : []);
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  /** Runs one write, keeps the row disabled meanwhile, and reports the outcome as a toast. */
  async function attempt(id: string, action: () => Promise<void>, success: string, failure: string): Promise<boolean> {
    setBusyId(id);
    try {
      await action();
      try { await createAuditLog(success, id); } catch (error) { console.warn('Unable to record dashboard activity', error); }
      notify(success);
      return true;
    } catch (error) {
      notify(`${failure}: ${errorMessage(error, 'unexpected error')}`, 'error');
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
      status === 'ACTIVE' ? 'Listing published' : `Listing marked ${status.toLowerCase()}`, 'Could not update the listing');

  const removeListing = (listing: AdminListing) =>
    run(listing._id, async () => {
      await deleteListing(listing._id);
      setData((current) => ({ ...current, listings: current.listings.filter((item) => item._id !== listing._id) }));
    }, 'Listing deleted', 'Could not delete the listing');

  async function saveListing(values: Partial<AdminListing>) {
    const existing = editor?.listing;
    if (existing) {
      let saved = await updateListing(existing, values);
      if (values.status && values.status !== existing.status) saved = await setListingStatus(saved, values.status, values.rejectionReason);
      replaceListing(saved);
      try { await createAuditLog('Listing saved', existing._id, 'Listing'); } catch (error) { console.warn('Unable to record dashboard activity', error); }
      notify('Listing saved');
    } else {
      const created = await createListing(values);
      setData((current) => ({ ...current, listings: [created, ...current.listings] }));
      try { await createAuditLog('Listing created', created._id, 'Listing'); } catch (error) { console.warn('Unable to record dashboard activity', error); }
      notify('Listing created');
    }
    setEditor(null);
  }

  const resolveReport = (report: AdminReport, status: ReportStatus, resolution: string) =>
    run(report._id, async () => {
      const saved = await updateReport(report, status, resolution);
      setData((current) => ({ ...current, reports: current.reports.map((item) => (item._id === saved._id ? saved : item)) }));
    }, status === 'OPEN' ? 'Report reopened' : `Report ${status.toLowerCase()}`, 'Could not update the report');

  const archiveReported = (listing: AdminListing, report: AdminReport) =>
    run(report._id, async () => {
      replaceListing(await setListingStatus(listing, 'ARCHIVED'));
      const saved = await updateReport(report, 'RESOLVED', report.resolution ?? 'Listing archived');
      setData((current) => ({ ...current, reports: current.reports.map((item) => (item._id === saved._id ? saved : item)) }));
    }, 'Listing archived and report resolved', 'Could not archive the listing');

  const addCategory = async (values: Partial<AdminCategory>) => {
    await run('new-category', async () => {
      const created = await createCategory(values);
      setData((current) => ({ ...current, categories: [...current.categories, created].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)) }));
    }, 'Category added', 'Could not add the category');
  };

  const editCategory = async (category: AdminCategory, changes: Partial<AdminCategory>) => {
    await run(category._id, async () => {
      const saved = await updateCategory(category, changes);
      setData((current) => ({
        ...current,
        categories: current.categories.map((item) => (item._id === saved._id ? saved : item)).sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
      }));
    }, 'Category updated', 'Could not update the category');
  };

  const importDefaultCategories = () =>
    run('import-categories', async () => {
      const created = await addMissingDefaultCategories(data.categories);
      setData((current) => ({ ...current, categories: [...current.categories, ...created].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)) }));
    }, 'Built-in categories added', 'Could not add the built-in categories');

  const removeCategory = (category: AdminCategory) =>
    run(category._id, async () => {
      await deleteCategory(category._id);
      setData((current) => ({ ...current, categories: current.categories.filter((item) => item._id !== category._id) }));
    }, 'Category deleted', 'Could not delete the category');

  const removeReview = (review: AdminReview) =>
    run(review._id, async () => {
      await deleteReview(review._id);
      setData((current) => ({ ...current, reviews: current.reviews.filter((item) => item._id !== review._id) }));
    }, 'Review deleted', 'Could not delete the review');

  const removeMessage = (conversation: AdminConversation, message: AdminMessage) =>
    attempt(message._id, async () => {
      const { conversation: saved } = await deleteMessage(conversation, message._id);
      setData((current) => ({ ...current, conversations: current.conversations.map((item) => (item._id === saved._id ? saved : item)) }));
    }, 'Message deleted', 'Could not delete the message');

  const removeConversation = (conversation: AdminConversation) =>
    attempt(conversation._id, async () => {
      await deleteConversation(conversation._id);
      setData((current) => ({ ...current, conversations: current.conversations.filter((item) => item._id !== conversation._id) }));
    }, 'Conversation deleted', 'Could not delete the conversation');

  const toggleSellerSuspension = (profile: AdminProfile, suspended: boolean) =>
    run(profile._id, async () => {
      const saved = await updateProfile(profile, { suspended, suspendedAt: suspended ? new Date() : null, suspensionReason: suspended ? 'Suspended by marketplace admin' : '' });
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
        await notifySeller(profile.memberId,
          suspended ? 'Your seller account is suspended' : 'Your seller account is active again',
          suspended ? 'Your active listings are hidden until the marketplace team reinstates your account.' : 'Your listings are visible to buyers again.',
          { kind: suspended ? 'SELLER_SUSPENDED' : 'SELLER_REINSTATED', reason: suspended ? saved.suspensionReason : undefined });
      }
    }, suspended ? 'Seller suspended' : 'Seller reinstated', 'Could not update seller account');

  const reviewApplication = (application: AdminVendorApplication, status: 'APPROVED' | 'REJECTED', feedback: string) =>
    attempt(application._id, async () => {
      const saved = await reviewVendorApplication(application, status, feedback);
      setData((current) => ({ ...current, applications: current.applications.map((item) => (item._id === saved._id ? saved : item)) }));
    }, status === 'APPROVED' ? `${application.businessName || 'Seller'} approved` : `${application.businessName || 'Seller'} rejected`, 'Could not update the application');

  const saveReportNotes = (report: AdminReport, notes: string) =>
    run(report._id, async () => {
      const saved = await updateReport(report, report.status ?? 'OPEN', report.resolution ?? '', notes);
      setData((current) => ({ ...current, reports: current.reports.map((item) => item._id === saved._id ? saved : item) }));
    }, 'Moderator note saved', 'Could not save moderator note');

  const bulkListingStatus = (listings: AdminListing[], status: ListingStatus) => run('bulk-listings', async () => {
    for (const listing of listings) replaceListing(await setListingStatus(listing, status));
  }, `${listings.length} listing${listings.length === 1 ? '' : 's'} updated`, 'Could not update all selected listings');

  const storeSettings = async (values: SettingsValues) => {
    await run('settings', async () => {
      const saved = await saveSettings(data.settings, values);
      setData((current) => ({ ...current, settings: saved }));
    }, 'Settings saved', 'Could not save settings');
  };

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
    { id: 'overview', label: 'Overview', icon: LayoutDashboardIcon },
    { id: 'performance', label: 'Performance', icon: ChartColumnIcon },
    { id: 'listings', label: 'Listings', icon: PackageIcon, count: counts.pending || data.listings.length, attention: counts.pending > 0 },
    { id: 'reports', label: 'Reports', icon: FlagIcon, count: counts.openReports, attention: counts.openReports > 0 },
    { id: 'conversations', label: 'Conversations', icon: MessagesSquareIcon, count: data.conversations.length },
    { id: 'categories', label: 'Categories', icon: TagsIcon, count: data.categories.length },
    { id: 'applications', label: 'Seller applications', icon: UserCheckIcon, count: counts.pendingApplications, attention: counts.pendingApplications > 0 },
    { id: 'sellers', label: 'Sellers & reviews', icon: UsersIcon, count: counts.sellers },
    { id: 'activity', label: 'Audit log', icon: ScrollTextIcon, count: data.auditLog.length },
    { id: 'settings', label: 'Settings', icon: SettingsIcon },
  ];
  const current = nav.find((item) => item.id === section) ?? nav[0];

  const checklist: ChecklistItem[] = [
    { id: 'categories', label: 'Add categories', description: 'Group listings so buyers can browse the marketplace.', done: data.categories.length > 0, action: 'Add a category', onAction: () => navigate('categories') },
    { id: 'settings', label: 'Review marketplace settings', description: 'Choose the default currency and whether listings need approval.', done: data.settings !== null, action: 'Open settings', onAction: () => navigate('settings') },
    { id: 'listing', label: 'Publish your first listing', description: 'Create a listing or approve one a seller submitted.', done: data.listings.some((listing) => listing.status === 'ACTIVE' || listing.status === 'SOLD'), action: 'Create a listing', onAction: () => { setSection('listings'); setEditor({ listing: null }); } },
    { id: 'seller', label: 'Welcome your first seller', description: 'Sellers appear once a member creates a profile or a listing.', done: counts.sellers > 0, action: 'View sellers', onAction: () => navigate('sellers') },
    { id: 'queue', label: 'Clear the approval queue', description: `${counts.pending} listing${counts.pending === 1 ? ' is' : 's are'} waiting for review.`, done: counts.pending === 0, action: 'Review pending listings', onAction: () => navigate('listings', 'PENDING') },
    { id: 'applications', label: 'Review seller applications', description: `${counts.pendingApplications} member${counts.pendingApplications === 1 ? ' is' : 's are'} waiting to be approved as sellers.`, done: counts.pendingApplications === 0, action: 'Review applications', onAction: () => navigate('applications') },
    { id: 'reports', label: 'Resolve open reports', description: `${counts.openReports} report${counts.openReports === 1 ? '' : 's'} from members need a decision.`, done: counts.openReports === 0, action: 'Review reports', onAction: () => navigate('reports') },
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
            busyId={busyId} conversations={data.conversations} listings={data.listings}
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
      case 'reports':
        return (
          <ReportsSection
            busyId={busyId} listings={data.listings} onArchiveListing={(listing, report) => archiveReported(listing, report)}
            onOpenListing={openListing} onResolve={(report, status, resolution) => resolveReport(report, status, resolution)} onSaveNotes={saveReportNotes} reports={data.reports}
          />
        );
      case 'conversations':
        return (
          <ConversationsSection
            busyId={busyId} conversations={data.conversations} listings={data.listings}
            onDeleteConversation={removeConversation} onDeleteMessage={removeMessage}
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
          />
        );
      case 'sellers':
        return (
          <SellersSection
            busyId={busyId} listings={data.listings} onDeleteReview={removeReview}
            onViewSellerListings={(name) => { navigate('listings', 'ALL'); setListingSearch(name); }}
            onToggleSuspended={toggleSellerSuspension}
            profiles={data.profiles} reviews={data.reviews}
          />
        );
      case 'settings':
        return <SettingsSection onSave={storeSettings} settings={data.settings} siteCurrency={data.siteCurrency} />;
      case 'activity':
        return <AuditLogSection />;
      case 'performance':
        return <PerformanceSection />;
    }
  }

  return (
    <main className="min-h-screen bg-gradient-to-b from-primary/[0.04] via-muted/40 to-muted/40 text-foreground">
      <Toaster closeButton position="top-right" richColors />
      <div className="mx-auto grid max-w-[1400px] items-start gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[248px_minmax(0,1fr)] lg:py-8">
        {/* Sidebar */}
        <aside aria-label="Marketplace sections" className="space-y-4 lg:sticky lg:top-6">
          <div className="flex items-center gap-3 px-1">
            <span className="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-primary to-violet-600 text-primary-foreground shadow-md shadow-primary/25">
              <StoreIcon className="size-5" />
            </span>
            <div className="leading-tight">
              <p className="font-heading text-base font-semibold tracking-tight">OpenMarket</p>
              <p className="text-xs text-muted-foreground">Admin dashboard</p>
            </div>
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
                        'group relative flex w-full cursor-pointer items-center gap-2.5 whitespace-nowrap rounded-xl px-3 py-2 text-left text-sm transition',
                        active ? 'bg-primary/10 font-medium text-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                      )}
                      onClick={() => navigate(item.id)}
                      type="button"
                    >
                      {active ? <span className="absolute top-2 bottom-2 left-0 hidden w-0.5 rounded-full bg-primary lg:block" /> : null}
                      <NavIcon className={cn('size-4 shrink-0', active ? 'text-primary' : 'text-muted-foreground group-hover:text-foreground')} />
                      <span className="flex-1">{item.label}</span>
                      {item.count ? (
                        <span className={cn(
                          'min-w-5 rounded-full px-1.5 text-center text-[11px] font-medium tabular-nums',
                          item.attention ? 'bg-amber-500 text-white' : active ? 'bg-primary/15 text-primary' : 'bg-muted text-muted-foreground',
                        )}>
                          {item.count}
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
              <p className="flex items-center gap-2 font-medium text-amber-900"><TriangleAlertIcon className="size-4" />Needs attention</p>
              <ul className="mt-2 space-y-1 text-amber-800">
                {counts.pending > 0 ? <li><button className="cursor-pointer hover:underline" onClick={() => navigate('listings', 'PENDING')} type="button">{counts.pending} listing{counts.pending === 1 ? '' : 's'} to approve</button></li> : null}
                {counts.pendingApplications > 0 ? <li><button className="cursor-pointer hover:underline" onClick={() => navigate('applications')} type="button">{counts.pendingApplications} seller application{counts.pendingApplications === 1 ? '' : 's'} to review</button></li> : null}
                {counts.openReports > 0 ? <li><button className="cursor-pointer hover:underline" onClick={() => navigate('reports')} type="button">{counts.openReports} open report{counts.openReports === 1 ? '' : 's'}</button></li> : null}
              </ul>
            </div>
          ) : null}
        </aside>

        {/* Main */}
        <div className="min-w-0 space-y-6">
          <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-card/80 px-4 py-3 shadow-xs ring-1 ring-foreground/[0.06] backdrop-blur">
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm">
              <span className="text-muted-foreground">Marketplace</span>
              <span className="text-muted-foreground/50">/</span>
              <span className="font-medium">{current.label}</span>
            </nav>
            <div className="flex items-center gap-2">
              {checklistMode === 'hidden' ? (
                <Button onClick={() => setChecklistMode('open')} type="button" variant="ghost">
                  <ListChecksIcon />Checklist<span className="text-xs text-muted-foreground tabular-nums">{checklistDone}/{checklist.length}</span>
                </Button>
              ) : null}
              <Button aria-label="Refresh data" disabled={loading} onClick={() => void load()} size="icon-lg" type="button" variant="outline">
                <RefreshCwIcon className={cn(loading && 'animate-spin')} />
              </Button>
              <Button onClick={() => { setSection('listings'); setEditor({ listing: null }); }} size="lg" type="button"><PlusIcon />New listing</Button>
            </div>
          </header>

          {loadErrors.length ? (
            <div className="flex gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive" role="alert">
              <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" />
              <span>{loadErrors.join(' ')} Use the refresh button to retry.</span>
            </div>
          ) : null}

          {renderMain()}
        </div>
      </div>

      {!loading ? <FloatingChecklist items={checklist} mode={checklistMode} onModeChange={setChecklistMode} /> : null}
    </main>
  );
}
