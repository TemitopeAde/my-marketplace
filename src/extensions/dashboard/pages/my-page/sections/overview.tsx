import { Button } from '@/components/ui/button';
import { formatDate, formatPrice, type AdminConversation, type AdminListing, type AdminReport, type AdminReview } from '../data';
import { Empty, Panel, Section, Stat, StatusBadge } from '../ui';
import type { SectionId } from '../my-page';
import type { ListingFilter } from './listings';

type Props = {
  listings: AdminListing[];
  reports: AdminReport[];
  conversations: AdminConversation[];
  reviews: AdminReview[];
  sellerCount: number;
  onNavigate: (section: SectionId, listingFilter?: ListingFilter) => void;
  onApprove: (listing: AdminListing) => void;
  onOpenListing: (listing: AdminListing) => void;
  busyId: string | null;
};

export function OverviewSection({ listings, reports, conversations, reviews, sellerCount, onNavigate, onApprove, onOpenListing, busyId }: Props) {
  const byStatus = (status: string) => listings.filter((listing) => (listing.status ?? 'DRAFT') === status);
  const pending = byStatus('PENDING');
  const openReports = reports.filter((report) => (report.status ?? 'OPEN') === 'OPEN');
  const views = listings.reduce((sum, listing) => sum + (listing.views ?? 0), 0);
  const saves = listings.reduce((sum, listing) => sum + (listing.favoriteCount ?? 0), 0);
  const avgRating = reviews.length ? reviews.reduce((sum, review) => sum + (review.rating ?? 0), 0) / reviews.length : null;
  const topListings = [...listings].filter((listing) => listing.status === 'ACTIVE').sort((a, b) => (b.views ?? 0) - (a.views ?? 0)).slice(0, 5);
  const recent = listings.slice(0, 5);
  const activityDays = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(); date.setHours(0, 0, 0, 0); date.setDate(date.getDate() - (6 - index));
    const next = new Date(date); next.setDate(next.getDate() + 1);
    const listingCount = listings.filter((item) => { const created = new Date(item.createdAt ?? item._createdDate ?? 0); return created >= date && created < next; }).length;
    const reportCount = reports.filter((item) => { const created = new Date(item.createdAt ?? item._createdDate ?? 0); return created >= date && created < next; }).length;
    return { label: date.toLocaleDateString(undefined, { weekday: 'short' }), listingCount, reportCount };
  });
  const peakActivity = Math.max(1, ...activityDays.map((day) => day.listingCount + day.reportCount));

  return (
    <Section description="What is happening on your marketplace and what needs your attention." title="Overview">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Awaiting approval" onClick={() => onNavigate('listings', 'PENDING')} tone="attention" value={pending.length} />
        <Stat label="Open reports" onClick={() => onNavigate('reports')} tone="attention" value={openReports.length} />
        <Stat label="Active listings" onClick={() => onNavigate('listings', 'ACTIVE')} value={byStatus('ACTIVE').length} />
        <Stat label="Sold" onClick={() => onNavigate('listings', 'SOLD')} value={byStatus('SOLD').length} />
        <Stat label="Total views" value={views.toLocaleString()} />
        <Stat label="Saves" value={saves.toLocaleString()} />
        <Stat label="Conversations" onClick={() => onNavigate('conversations')} value={conversations.length} />
        <Stat label={avgRating === null ? 'Sellers' : `Sellers · ${avgRating.toFixed(1)}★ avg`} onClick={() => onNavigate('sellers')} value={sellerCount} />
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Panel title="Marketplace activity · last 7 days">
          <div aria-label="Daily listings and reports for the last seven days" className="flex h-36 items-end justify-between gap-3" role="img">
            {activityDays.map((day) => <div className="flex h-full flex-1 flex-col items-center justify-end gap-2" key={day.label}>
              <div className="flex h-24 w-full items-end justify-center gap-1" title={`${day.listingCount} listings, ${day.reportCount} reports`}>
                <span className="w-3 rounded-t bg-primary" style={{ height: `${Math.max(day.listingCount ? 8 : 2, day.listingCount / peakActivity * 96)}%` }} />
                <span className="w-3 rounded-t bg-amber-400" style={{ height: `${Math.max(day.reportCount ? 8 : 2, day.reportCount / peakActivity * 96)}%` }} />
              </div><span className="text-xs text-muted-foreground">{day.label}</span>
            </div>)}
          </div>
          <p className="mt-3 text-xs text-muted-foreground">Listings <span className="mx-2 inline-block size-2 rounded-full bg-primary" /> Reports <span className="mx-2 inline-block size-2 rounded-full bg-amber-400" /></p>
        </Panel>
        <Panel actions={pending.length ? <Button onClick={() => onNavigate('listings', 'PENDING')} size="sm" type="button" variant="ghost">View all</Button> : null} padded={false} title="Approval queue">
          {pending.length === 0 ? <Empty>No listings are waiting for approval.</Empty> : (
            <ul>
              {pending.slice(0, 5).map((listing) => (
                <li className="flex items-center justify-between gap-3 border-b px-5 py-3 last:border-0" key={listing._id}>
                  <button className="min-w-0 text-left" onClick={() => onOpenListing(listing)} type="button">
                    <span className="block truncate font-medium hover:underline">{listing.title || 'Untitled'}</span>
                    <span className="block text-xs text-muted-foreground">{listing.sellerName || 'Member'} · {formatPrice(listing)} · {formatDate(listing.createdAt ?? listing._createdDate)}</span>
                  </button>
                  <Button disabled={busyId === listing._id} onClick={() => onApprove(listing)} size="sm" type="button">Approve</Button>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel actions={openReports.length ? <Button onClick={() => onNavigate('reports')} size="sm" type="button" variant="ghost">View all</Button> : null} padded={false} title="Open reports">
          {openReports.length === 0 ? <Empty>No open reports.</Empty> : (
            <ul>
              {openReports.slice(0, 5).map((report) => (
                <li className="border-b px-5 py-3 last:border-0" key={report._id}>
                  <span className="block font-medium">{(report.reason ?? 'OTHER').replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase())}</span>
                  <span className="block truncate text-xs text-muted-foreground">{report.listingTitle || listings.find((l) => l._id === report.listingId)?.title || 'Listing'} · {formatDate(report.createdAt ?? report._createdDate)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel padded={false} title="Most viewed">
          {topListings.length === 0 ? <Empty>No active listings yet.</Empty> : (
            <ol>
              {topListings.map((listing) => (
                <li className="flex items-center justify-between gap-3 border-b px-5 py-3 last:border-0" key={listing._id}>
                  <button className="truncate text-left hover:underline" onClick={() => onOpenListing(listing)} type="button">{listing.title || 'Untitled'}</button>
                  <span className="shrink-0 text-sm text-muted-foreground">{listing.views ?? 0} views</span>
                </li>
              ))}
            </ol>
          )}
        </Panel>

        <Panel padded={false} title="Newest listings">
          {recent.length === 0 ? <Empty>No listings yet.</Empty> : (
            <ul>
              {recent.map((listing) => (
                <li className="flex items-center justify-between gap-3 border-b px-5 py-3 last:border-0" key={listing._id}>
                  <button className="truncate text-left hover:underline" onClick={() => onOpenListing(listing)} type="button">{listing.title || 'Untitled'}</button>
                  <StatusBadge status={listing.status} />
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </Section>
  );
}
