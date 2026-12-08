import { useCallback, useEffect, useMemo, useState } from 'react';
import { Toaster, toast } from 'sonner';
import { Button } from '@/components/ui/button';
import type { ListingStatus } from '@/lib/types';
import { cn } from '@/lib/utils';
import '@/styles/global.css';
import '@wix/design-system/styles.global.css';
import {
  createCategory, createListing, deleteCategory, deleteListing, deleteReview, errorMessage,
  loadCategories, loadConversations, loadListings, loadProfiles, loadReports, loadReviews, loadSettings,
  saveSettings, setListingStatus, updateCategory, updateListing, updateProfile, updateReport, createAuditLog, loadAuditLog,
  type AdminCategory, type AdminConversation, type AdminListing, type AdminProfile, type AdminReport,
  type AdminReview, type AdminSettings, type AdminAuditEntry, type ReportStatus,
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

export type SectionId = 'overview' | 'listings' | 'reports' | 'conversations' | 'categories' | 'sellers' | 'activity' | 'settings';

/** `null` while creating a new listing; a listing while editing one. */
type Editor = { listing: AdminListing | null } | null;

type Data = {
  listings: AdminListing[]; categories: AdminCategory[]; reports: AdminReport[]; conversations: AdminConversation[];
  profiles: AdminProfile[]; reviews: AdminReview[]; settings: AdminSettings | null;
  auditLog: AdminAuditEntry[];
};

const emptyData: Data = { listings: [], categories: [], reports: [], conversations: [], profiles: [], reviews: [], settings: null, auditLog: [] };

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

  const load = useCallback(async () => {
    setLoading(true);
    const loaders = {
      listings: loadListings, categories: loadCategories, reports: loadReports, conversations: loadConversations,
      profiles: loadProfiles, reviews: loadReviews, settings: loadSettings, auditLog: loadAuditLog,
    } as const;
    const keys = Object.keys(loaders) as (keyof Data)[];
    const results = await Promise.allSettled(keys.map((key) => loaders[key]()));
    const next = { ...emptyData } as Record<keyof Data, unknown>;
    const errors: string[] = [];
    results.forEach((result, index) => {
      if (result.status === 'fulfilled') next[keys[index]] = result.value;
      else errors.push(`${keys[index]}: ${errorMessage(result.reason, 'failed to load')}`);
    });
    setData(next as Data);
    setLoadErrors(errors);
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  /** Runs one write, keeps the row disabled meanwhile, and reports the outcome as a toast. */
  async function run(id: string, action: () => Promise<void>, success: string, failure: string) {
    setBusyId(id);
    try {
      await action();
      try { await createAuditLog(success, id); } catch (error) { console.warn('Unable to record dashboard activity', error); }
      notify(success);
    } catch (error) {
      notify(`${failure}: ${errorMessage(error, 'unexpected error')}`, 'error');
    } finally {
      setBusyId(null);
    }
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
    }, suspended ? 'Seller suspended' : 'Seller reinstated', 'Could not update seller account');

  const saveReportNotes = (report: AdminReport, notes: string) =>
    run(report._id, async () => {
      const saved = await updateReport(report, report.status ?? 'OPEN', report.resolution ?? '', notes);
      setData((current) => ({ ...current, reports: current.reports.map((item) => item._id === saved._id ? saved : item) }));
    }, 'Moderator note saved', 'Could not save moderator note');

  const bulkListingStatus = (listings: AdminListing[], status: ListingStatus) => run('bulk-listings', async () => {
    for (const listing of listings) replaceListing(await setListingStatus(listing, status));
  }, `${listings.length} listing${listings.length === 1 ? '' : 's'} updated`, 'Could not update all selected listings');

  const storeSettings = async (values: { requireApproval: boolean; defaultCurrency: string }) => {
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
      sellers: sellerIds.size,
    };
  }, [data]);

  const nav: { id: SectionId; label: string; count?: number; attention?: boolean }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'listings', label: 'Listings', count: counts.pending || data.listings.length, attention: counts.pending > 0 },
    { id: 'reports', label: 'Reports', count: counts.openReports, attention: counts.openReports > 0 },
    { id: 'conversations', label: 'Conversations', count: data.conversations.length },
    { id: 'categories', label: 'Categories', count: data.categories.length },
    { id: 'sellers', label: 'Sellers & reviews', count: counts.sellers },
    { id: 'activity', label: 'Audit log', count: data.auditLog.length },
    { id: 'settings', label: 'Settings' },
  ];

  function renderMain() {
    if (loading) return <p className="py-16 text-center text-sm text-muted-foreground">Loading marketplace…</p>;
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
            categories={data.categories} defaultCurrency={data.settings?.defaultCurrency ?? 'USD'}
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
        return <ConversationsSection conversations={data.conversations} listings={data.listings} />;
      case 'categories':
        return (
          <CategoriesSection
            busyId={busyId} categories={data.categories} listings={data.listings}
            onCreate={addCategory} onDelete={removeCategory} onUpdate={editCategory}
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
        return <SettingsSection onSave={storeSettings} settings={data.settings} />;
      case 'activity':
        return <AuditLogSection />;
    }
  }

  return (
    <main className="min-h-screen bg-muted/40 px-5 py-8 text-foreground sm:px-8">
      <Toaster position="top-right" richColors closeButton />
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="font-heading text-3xl font-semibold tracking-tight">Marketplace</h1>
            <p className="mt-1 text-sm text-muted-foreground">Manage listings, moderation, sellers, and marketplace settings.</p>
          </div>
          <div className="flex gap-2">
            <Button disabled={loading} onClick={() => void load()} type="button" variant="outline">Refresh</Button>
            <Button onClick={() => { setSection('listings'); setEditor({ listing: null }); }} type="button">New listing</Button>
          </div>
        </header>

        {loadErrors.length ? (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive" role="alert">
            Some data could not be loaded: {loadErrors.join('; ')}
          </div>
        ) : null}

        <div className="grid items-start gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
          {/* Sidebar */}
          <aside aria-label="Marketplace sections" className="space-y-4 lg:sticky lg:top-6">
            <nav className="rounded-xl bg-card p-2 ring-1 ring-foreground/10">
              <ul className="flex gap-1 overflow-x-auto lg:flex-col">
                {nav.map((item) => (
                  <li key={item.id}>
                    <button
                      aria-current={section === item.id ? 'page' : undefined}
                      className={cn(
                        'flex w-full cursor-pointer items-center justify-between gap-3 whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm transition',
                        section === item.id ? 'bg-primary text-primary-foreground' : 'hover:bg-muted',
                      )}
                      onClick={() => navigate(item.id)}
                      type="button"
                    >
                      {item.label}
                      {item.count ? (
                        <span className={cn('rounded-full px-1.5 text-xs', section === item.id ? 'bg-primary-foreground/20' : item.attention ? 'bg-amber-100 text-amber-800' : 'text-muted-foreground')}>
                          {item.count}
                        </span>
                      ) : null}
                    </button>
                  </li>
                ))}
              </ul>
            </nav>

            {!loading && (counts.pending > 0 || counts.openReports > 0) ? (
              <div className="hidden rounded-xl bg-amber-50 p-4 text-sm ring-1 ring-amber-200 lg:block">
                <p className="font-medium text-amber-900">Needs attention</p>
                <ul className="mt-2 space-y-1 text-amber-800">
                  {counts.pending > 0 ? <li><button className="cursor-pointer hover:underline" onClick={() => navigate('listings', 'PENDING')} type="button">{counts.pending} listing{counts.pending === 1 ? '' : 's'} to approve</button></li> : null}
                  {counts.openReports > 0 ? <li><button className="cursor-pointer hover:underline" onClick={() => navigate('reports')} type="button">{counts.openReports} open report{counts.openReports === 1 ? '' : 's'}</button></li> : null}
                </ul>
              </div>
            ) : null}
          </aside>

          {/* Main */}
          <div className="min-w-0">{renderMain()}</div>
        </div>
      </div>
    </main>
  );
}
