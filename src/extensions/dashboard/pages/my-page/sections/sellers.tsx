import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { COLLECTIONS, formatDate, type AdminListing, type AdminProfile, type AdminReview } from '../data';
import { ConfirmButton, Select, SortOrderButton, TableSkeleton, Toolbar, DataTable, Empty, FilterTabs, Panel, PayoutBadge, RefreshPayoutsButton, Section, TablePager, TextInput, cellClass, rowClass, useServerTable } from '../ui';
import { formatNumber, t } from '@/lib/i18n';
import type { PayoutStatus } from '@/lib/stripe';

type Tab = 'sellers' | 'reviews';

type Props = {
  profiles: AdminProfile[];
  reviews: AdminReview[];
  listings: AdminListing[];
  busyId: string | null;
  onDeleteReview: (review: AdminReview) => void;
  onViewSellerListings: (sellerName: string) => void;
  onToggleSuspended: (profile: AdminProfile, suspended: boolean) => void;
  /** Sellers' Stripe payout status; null when the marketplace hasn't connected Stripe. */
  payouts: Map<string, PayoutStatus> | null;
  refreshingPayouts: boolean;
  onRefreshPayouts: () => void;
};

type SellerRow = { id: string; name: string; city?: string; since?: Date | string; lastActive?: Date | string; listings: number; active: number; sold: number; reviews: number; rating: number | null; profile?: AdminProfile };

const stars = (rating: number) => '★★★★★'.slice(0, Math.round(rating)) + '☆☆☆☆☆'.slice(0, 5 - Math.round(rating));
const oneDecimal = (value: number) => formatNumber(value, { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export function SellersSection({ profiles, reviews, listings, busyId, onDeleteReview, onViewSellerListings, onToggleSuspended, payouts, refreshingPayouts, onRefreshPayouts }: Props) {
  const [tab, setTab] = useState<Tab>('sellers');
  const [search, setSearch] = useState('');
  const [searchField, setSearchField] = useState('displayName');
  const [sortBy, setSortBy] = useState('_createdDate');
  const [sortOrder, setSortOrder] = useState<'ASC' | 'DESC'>('DESC');
  const [page, setPage] = useState(0);
  const profilePage = useServerTable<AdminProfile>(COLLECTIONS.profiles, { search, searchField: tab === 'sellers' ? searchField : 'displayName', sortBy, sortOrder, page, pageSize: 25 });
  const reviewPage = useServerTable<AdminReview>(COLLECTIONS.reviews, { search, searchField: searchField === 'comment' ? 'comment' : 'reviewerName', sortBy, sortOrder, page, pageSize: 25 });

  /** Sellers come from profiles plus anyone who has listed without creating a profile. */
  const sellers = useMemo<SellerRow[]>(() => {
    const rows = new Map<string, SellerRow>();
    const ensure = (id: string, name?: string) => {
      let row = rows.get(id);
      if (!row) { row = { id, name: name || '', listings: 0, active: 0, sold: 0, reviews: 0, rating: null }; rows.set(id, row); }
      return row;
    };
    for (const profile of profiles) {
      if (!profile.memberId) continue;
      Object.assign(ensure(profile.memberId, profile.displayName), { city: profile.city, since: profile.memberSince ?? profile._createdDate, lastActive: profile.lastActiveAt, profile });
    }
    for (const listing of listings) {
      if (!listing.sellerId) continue;
      const row = ensure(listing.sellerId, listing.sellerName);
      row.listings += 1;
      if (listing.status === 'ACTIVE') row.active += 1;
      if (listing.status === 'SOLD') row.sold += 1;
    }
    const totals = new Map<string, number>();
    for (const review of reviews) {
      if (!review.sellerId) continue;
      const row = ensure(review.sellerId);
      row.reviews += 1;
      totals.set(review.sellerId, (totals.get(review.sellerId) ?? 0) + (review.rating ?? 0));
    }
    for (const [id, total] of totals) { const row = rows.get(id)!; row.rating = total / row.reviews; }
    return [...rows.values()].sort((a, b) => b.listings - a.listings);
  }, [profiles, listings, reviews]);

  const sellerName = useMemo(() => new Map(sellers.map((seller) => [seller.id, seller.name])), [sellers]);
  const listingTitle = useMemo(() => new Map(listings.map((listing) => [listing._id, listing.title])), [listings]);

  const sellerById = new Map(sellers.map((seller) => [seller.id, seller]));
  const visibleSellers = profilePage.items.map((profile) => sellerById.get(profile.memberId ?? '') ?? { id: profile.memberId ?? profile._id, name: profile.displayName ?? '', city: profile.city, since: profile.memberSince ?? profile._createdDate, listings: 0, active: 0, sold: 0, reviews: 0, rating: null, profile });
  const visibleReviews = reviewPage.items;

  return (
    <Section description={t('dash.sellers.description')} title={t('dash.nav.sellers')}
      actions={payouts && tab === 'sellers' ? <RefreshPayoutsButton onRefresh={onRefreshPayouts} refreshing={refreshingPayouts} /> : null}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <FilterTabs onChange={(next) => { setTab(next); setSearchField(next === 'sellers' ? 'displayName' : 'reviewerName'); setSortBy('_createdDate'); setPage(0); }} options={[{ value: 'sellers' as Tab, label: t('dash.overview.sellers'), count: sellers.length }, { value: 'reviews' as Tab, label: t('seller.reviews'), count: reviews.length }]} value={tab} />
        <Toolbar><TextInput aria-label={t('common.search')} className="sm:w-64" onChange={(event) => { setSearch(event.target.value); setPage(0); }} placeholder={tab === 'sellers' ? t('dash.sellers.search') : t('dash.sellers.searchReviews')} type="search" value={search} /><Select aria-label={t('dash.searchField')} className="w-auto" onValueChange={(value) => { setSearchField(value); setPage(0); }} options={tab === 'sellers' ? [{ value: 'displayName', label: t('dash.categories.name') }, { value: 'city', label: t('dash.field.city') }] : [{ value: 'reviewerName', label: t('dash.sellers.reviewer') }, { value: 'comment', label: t('dash.sellers.comment') }]} value={searchField} /><Select aria-label={t('dash.sortResultsBy')} className="w-auto" onValueChange={(value) => { setSortBy(value); setPage(0); }} options={tab === 'sellers' ? [{ value: '_createdDate', label: t('seller.memberSince') }, { value: 'displayName', label: t('dash.categories.name') }, { value: 'city', label: t('dash.field.city') }] : [{ value: '_createdDate', label: t('dash.field.date') }, { value: 'rating', label: t('seller.rating') }]} value={sortBy} /><SortOrderButton ascLabel={t('dash.filters.ascending')} descLabel={t('dash.filters.descending')} onToggle={() => { setSortOrder(sortOrder === 'ASC' ? 'DESC' : 'ASC'); setPage(0); }} order={sortOrder} /></Toolbar>
      </div>

      <Panel padded={false}>
        {tab === 'sellers' ? profilePage.loading ? <TableSkeleton /> : (
          visibleSellers.length === 0 ? <Empty>{t('dash.sellers.empty')}</Empty> : (
            <DataTable headings={[t('common.seller'), t('dash.field.city'), t('dash.nav.listings'), t('status.ACTIVE'), t('status.SOLD'), t('seller.rating'), t('seller.memberSince'), ...(payouts ? [t('dash.sellers.payouts')] : []), t('dash.sellers.account'), t('dash.actions')]}>
              {visibleSellers.map((seller) => (
                <tr className={rowClass} key={seller.id}>
                  <td className={`${cellClass} font-medium`}>{seller.name || t('common.member')}</td>
                  <td className={`${cellClass} text-muted-foreground`}>{seller.city || '—'}</td>
                  <td className={cellClass}>{formatNumber(seller.listings)}</td>
                  <td className={cellClass}>{formatNumber(seller.active)}</td>
                  <td className={cellClass}>{formatNumber(seller.sold)}</td>
                  <td className={cellClass}>{seller.rating === null ? <span className="text-muted-foreground">{t('dash.sellers.noReviews')}</span> : <span title={t('dash.sellers.ratingTitle', { rating: oneDecimal(seller.rating), reviews: t('seller.ratingCount', { count: seller.reviews }) })}>{oneDecimal(seller.rating)} <span className="text-amber-500">{stars(seller.rating)}</span> <span className="text-xs text-muted-foreground">({formatNumber(seller.reviews)})</span></span>}</td>
                  <td className={`${cellClass} text-muted-foreground`}>{formatDate(seller.since)}</td>
                  {payouts ? <td className={cellClass}><PayoutBadge status={payouts.get(seller.id)} /></td> : null}
                  <td className={cellClass}>{seller.profile?.suspended ? <span className="font-medium text-destructive">{t('dash.sellers.suspended')}</span> : <span className="text-muted-foreground">{t('status.ACTIVE')}</span>}</td>
                  <td className={cellClass}><div className="flex gap-1">{seller.listings > 0 ? <Button onClick={() => onViewSellerListings(seller.name)} size="sm" type="button" variant="ghost">{t('dash.sellers.viewListings')}</Button> : null}{seller.profile?.suspended ? <Button disabled={busyId === seller.profile._id} onClick={() => onToggleSuspended(seller.profile!, false)} size="sm" type="button" variant="outline">{t('dash.sellers.reinstate')}</Button> : seller.profile ? <ConfirmButton disabled={busyId === seller.profile._id} label={t('dash.sellers.suspend')} confirmLabel={t('dash.sellers.suspendSeller')} title={t('dash.sellers.suspendTitle')} description={t('dash.sellers.suspendDescription')} variant="outline" onConfirm={() => onToggleSuspended(seller.profile!, true)} /> : null}</div></td>
                </tr>
              ))}
            </DataTable>
          )
        ) : reviewPage.loading ? <TableSkeleton /> : visibleReviews.length === 0 ? <Empty>{t('dash.sellers.noReviewsYet')}</Empty> : (
          <DataTable headings={[t('seller.rating'), t('dash.sellers.review'), t('common.seller'), t('dash.sellers.reviewer'), t('common.listing'), t('dash.field.date'), <span className="sr-only">{t('dash.actions')}</span>]}>
            {visibleReviews.map((review) => (
              <tr className={rowClass} key={review._id}>
                <td className={`${cellClass} whitespace-nowrap text-amber-500`} title={t('seller.stars', { count: review.rating ?? 0 })}>{stars(review.rating ?? 0)}</td>
                <td className={`${cellClass} max-w-80`}>
                  {review.verified ? <span className="mb-1 inline-flex rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">{t('seller.verifiedPurchase')}</span> : null}
                  <div>{review.comment || <span className="text-muted-foreground">{t('dash.sellers.noComment')}</span>}</div>
                  {review.reply ? <div className="mt-1 border-l-2 pl-2 text-xs text-muted-foreground">{t('seller.replyFrom', { name: (review.sellerId && sellerName.get(review.sellerId)) || t('common.seller') })}: {review.reply}</div> : null}
                </td>
                <td className={cellClass}>{review.sellerId && sellerName.has(review.sellerId) ? sellerName.get(review.sellerId) || t('common.member') : '—'}</td>
                <td className={cellClass}>{review.reviewerName || t('common.member')}</td>
                <td className={`${cellClass} text-muted-foreground`}>{(review.listingId && listingTitle.get(review.listingId)) || '—'}</td>
                <td className={`${cellClass} text-muted-foreground`}>{formatDate(review.createdAt ?? review._createdDate)}</td>
                <td className={cellClass}><ConfirmButton confirmLabel={t('dash.sellers.deleteReview')} description={t('dash.sellers.deleteReviewDescription')} disabled={busyId === review._id} label={t('dash.action.delete')} variant="ghost" onConfirm={() => onDeleteReview(review)} /></td>
              </tr>
            ))}
          </DataTable>
        )}
      </Panel>
      <TablePager hasMore={tab === 'sellers' ? profilePage.hasMore : reviewPage.hasMore} loading={tab === 'sellers' ? profilePage.loading : reviewPage.loading} onPage={setPage} page={page} />
    </Section>
  );
}
