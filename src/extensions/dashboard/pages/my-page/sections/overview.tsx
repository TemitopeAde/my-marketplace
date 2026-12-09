import { ActivityIcon, BadgeCheckIcon, CheckIcon, ClockIcon, EyeIcon, FlagIcon, HeartIcon, MessagesSquareIcon, ShoppingBagIcon, TrendingUpIcon, UsersIcon, SparklesIcon, ArrowRightIcon } from 'lucide-react';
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
  const weekListings = activityDays.reduce((sum, day) => sum + day.listingCount, 0);
  const weekReports = activityDays.reduce((sum, day) => sum + day.reportCount, 0);
  const peakActivity = Math.max(1, ...activityDays.map((day) => day.listingCount + day.reportCount));

  return (
    <Section description="What is happening on your marketplace and what needs your attention." title="Overview">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat hint="Listings waiting for review" icon={ClockIcon} label="Awaiting approval" onClick={() => onNavigate('listings', 'PENDING')} tone="attention" value={pending.length} />
        <Stat hint="Member reports to resolve" icon={FlagIcon} label="Open reports" onClick={() => onNavigate('reports')} tone={openReports.length ? 'rose' : 'default'} value={openReports.length} />
        <Stat hint="Live on the marketplace" icon={BadgeCheckIcon} label="Active listings" onClick={() => onNavigate('listings', 'ACTIVE')} tone="success" value={byStatus('ACTIVE').length} />
        <Stat hint="Completed sales" icon={ShoppingBagIcon} label="Sold" onClick={() => onNavigate('listings', 'SOLD')} tone="info" value={byStatus('SOLD').length} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'Total views', value: views.toLocaleString(), icon: EyeIcon },
          { label: 'Saves', value: saves.toLocaleString(), icon: HeartIcon },
          { label: 'Conversations', value: conversations.length.toLocaleString(), icon: MessagesSquareIcon, onClick: () => onNavigate('conversations') },
          { label: avgRating === null ? 'Sellers' : `Sellers · ${avgRating.toFixed(1)}★ avg`, value: sellerCount.toLocaleString(), icon: UsersIcon, onClick: () => onNavigate('sellers') },
        ].map(({ label, value, icon: MetricIcon, onClick }) => (
          <button
            className="flex items-center gap-3 rounded-xl bg-card px-4 py-3 text-left shadow-xs ring-1 ring-foreground/[0.06] transition enabled:cursor-pointer enabled:hover:bg-muted/40"
            disabled={!onClick} key={label} onClick={onClick} type="button"
          >
            <MetricIcon className="size-4 text-muted-foreground" />
            <span className="flex-1 truncate text-sm text-muted-foreground">{label}</span>
            <span className="font-semibold tabular-nums">{value}</span>
          </button>
        ))}
      </div>

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <Panel description={`${weekListings} listings · ${weekReports} reports this week`} icon={ActivityIcon} title="Marketplace activity">
          <div aria-label="Daily listings and reports for the last seven days" className="relative h-44" role="img">
            <div className="pointer-events-none absolute inset-x-0 top-0 bottom-6 flex flex-col justify-between">
              {[0, 1, 2, 3].map((line) => <span className="border-t border-dashed border-foreground/[0.07]" key={line} />)}
            </div>
            <div className="relative flex h-full items-end justify-between gap-2">
              {activityDays.map((day, index) => (
                <div className="group flex h-full flex-1 flex-col items-center justify-end gap-2" key={day.label}>
                  <div className="relative flex h-[calc(100%-1.5rem)] w-full items-end justify-center gap-1" title={`${day.listingCount} listings, ${day.reportCount} reports`}>
                    <span className="pointer-events-none absolute -top-1 rounded-md bg-foreground px-1.5 py-0.5 text-[10px] text-background opacity-0 transition group-hover:opacity-100">{day.listingCount} / {day.reportCount}</span>
                    <span className="w-3.5 rounded-t-md bg-gradient-to-t from-primary to-violet-500 transition-all" style={{ height: `${Math.max(day.listingCount ? 8 : 3, day.listingCount / peakActivity * 92)}%` }} />
                    <span className="w-3.5 rounded-t-md bg-gradient-to-t from-amber-500 to-amber-300 transition-all" style={{ height: `${Math.max(day.reportCount ? 8 : 3, day.reportCount / peakActivity * 92)}%` }} />
                  </div>
                  <span className={index === activityDays.length - 1 ? 'text-xs font-medium text-foreground' : 'text-xs text-muted-foreground'}>{day.label}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="mt-4 flex items-center gap-4 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-primary" />Listings</span>
            <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-amber-400" />Reports</span>
          </div>
        </Panel>
        <Panel actions={pending.length ? <Button onClick={() => onNavigate('listings', 'PENDING')} size="sm" type="button" variant="ghost">View all<ArrowRightIcon /></Button> : null} icon={ClockIcon} padded={false} title="Approval queue">
          {pending.length === 0 ? <Empty icon={CheckIcon}>All caught up. No listings are waiting for approval.</Empty> : (
            <ul>
              {pending.slice(0, 5).map((listing) => (
                <li className="flex items-center justify-between gap-3 border-b px-5 py-3 transition-colors last:border-0 hover:bg-muted/40" key={listing._id}>
                  <button className="min-w-0 cursor-pointer text-left" onClick={() => onOpenListing(listing)} type="button">
                    <span className="block truncate font-medium hover:underline">{listing.title || 'Untitled'}</span>
                    <span className="block text-xs text-muted-foreground">{listing.sellerName || 'Member'} · {formatPrice(listing)} · {formatDate(listing.createdAt ?? listing._createdDate)}</span>
                  </button>
                  <Button disabled={busyId === listing._id} onClick={() => onApprove(listing)} size="sm" type="button"><CheckIcon />Approve</Button>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel actions={openReports.length ? <Button onClick={() => onNavigate('reports')} size="sm" type="button" variant="ghost">View all<ArrowRightIcon /></Button> : null} icon={FlagIcon} padded={false} title="Open reports">
          {openReports.length === 0 ? <Empty icon={CheckIcon}>No open reports. Nothing needs your attention.</Empty> : (
            <ul>
              {openReports.slice(0, 5).map((report) => (
                <li className="border-b px-5 py-3 transition-colors last:border-0 hover:bg-muted/40" key={report._id}>
                  <span className="block font-medium">{(report.reason ?? 'OTHER').replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase())}</span>
                  <span className="block truncate text-xs text-muted-foreground">{report.listingTitle || listings.find((l) => l._id === report.listingId)?.title || 'Listing'} · {formatDate(report.createdAt ?? report._createdDate)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel icon={TrendingUpIcon} padded={false} title="Most viewed">
          {topListings.length === 0 ? <Empty>No active listings yet.</Empty> : (
            <ol>
              {topListings.map((listing, rank) => (
                <li className="flex items-center gap-3 border-b px-5 py-3 transition-colors last:border-0 hover:bg-muted/40" key={listing._id}>
                  <span className="grid size-6 shrink-0 place-items-center rounded-md bg-muted text-xs font-semibold text-muted-foreground tabular-nums">{rank + 1}</span>
                  <button className="min-w-0 flex-1 cursor-pointer truncate text-left font-medium hover:text-primary" onClick={() => onOpenListing(listing)} type="button">{listing.title || 'Untitled'}</button>
                  <span className="inline-flex shrink-0 items-center gap-1 text-sm text-muted-foreground tabular-nums"><EyeIcon className="size-3.5" />{(listing.views ?? 0).toLocaleString()}</span>
                </li>
              ))}
            </ol>
          )}
        </Panel>

        <Panel icon={SparklesIcon} padded={false} title="Newest listings">
          {recent.length === 0 ? <Empty>No listings yet.</Empty> : (
            <ul>
              {recent.map((listing) => (
                <li className="flex items-center justify-between gap-3 border-b px-5 py-3 transition-colors last:border-0 hover:bg-muted/40" key={listing._id}>
                  <button className="cursor-pointer truncate text-left font-medium hover:text-primary" onClick={() => onOpenListing(listing)} type="button">{listing.title || 'Untitled'}</button>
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
