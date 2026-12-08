import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { formatDate, type AdminListing, type AdminProfile, type AdminReview } from '../data';
import { ConfirmButton, DataTable, Empty, FilterTabs, Panel, Section, TextInput, cellClass, rowClass } from '../ui';

type Tab = 'sellers' | 'reviews';

type Props = {
  profiles: AdminProfile[];
  reviews: AdminReview[];
  listings: AdminListing[];
  busyId: string | null;
  onDeleteReview: (review: AdminReview) => void;
  onViewSellerListings: (sellerName: string) => void;
  onToggleSuspended: (profile: AdminProfile, suspended: boolean) => void;
};

type SellerRow = { id: string; name: string; city?: string; since?: Date | string; lastActive?: Date | string; listings: number; active: number; sold: number; reviews: number; rating: number | null; profile?: AdminProfile };

const stars = (rating: number) => '★★★★★'.slice(0, Math.round(rating)) + '☆☆☆☆☆'.slice(0, 5 - Math.round(rating));

export function SellersSection({ profiles, reviews, listings, busyId, onDeleteReview, onViewSellerListings, onToggleSuspended }: Props) {
  const [tab, setTab] = useState<Tab>('sellers');
  const [search, setSearch] = useState('');

  /** Sellers come from profiles plus anyone who has listed without creating a profile. */
  const sellers = useMemo<SellerRow[]>(() => {
    const rows = new Map<string, SellerRow>();
    const ensure = (id: string, name?: string) => {
      let row = rows.get(id);
      if (!row) { row = { id, name: name || 'Member', listings: 0, active: 0, sold: 0, reviews: 0, rating: null }; rows.set(id, row); }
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

  const term = search.trim().toLowerCase();
  const visibleSellers = sellers.filter((seller) => !term || seller.name.toLowerCase().includes(term) || seller.city?.toLowerCase().includes(term));
  const visibleReviews = reviews.filter((review) => !term || [review.reviewerName, review.comment, sellerName.get(review.sellerId ?? '')].some((value) => value?.toLowerCase().includes(term)));

  return (
    <Section description="Everyone selling on the marketplace, and the reviews buyers leave them." title="Sellers & reviews">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <FilterTabs onChange={setTab} options={[{ value: 'sellers' as Tab, label: 'Sellers', count: sellers.length }, { value: 'reviews' as Tab, label: 'Reviews', count: reviews.length }]} value={tab} />
        <TextInput aria-label="Search" className="sm:w-64" onChange={(event) => setSearch(event.target.value)} placeholder={tab === 'sellers' ? 'Search sellers or city' : 'Search reviews'} type="search" value={search} />
      </div>

      <Panel padded={false}>
        {tab === 'sellers' ? (
          visibleSellers.length === 0 ? <Empty>No sellers yet.</Empty> : (
            <DataTable headings={['Seller', 'City', 'Listings', 'Active', 'Sold', 'Rating', 'Member since', 'Account', 'Actions']}>
              {visibleSellers.map((seller) => (
                <tr className={rowClass} key={seller.id}>
                  <td className={`${cellClass} font-medium`}>{seller.name}</td>
                  <td className={`${cellClass} text-muted-foreground`}>{seller.city || '—'}</td>
                  <td className={cellClass}>{seller.listings}</td>
                  <td className={cellClass}>{seller.active}</td>
                  <td className={cellClass}>{seller.sold}</td>
                  <td className={cellClass}>{seller.rating === null ? <span className="text-muted-foreground">No reviews</span> : <span title={`${seller.rating.toFixed(1)} from ${seller.reviews} reviews`}>{seller.rating.toFixed(1)} <span className="text-amber-500">{stars(seller.rating)}</span> <span className="text-xs text-muted-foreground">({seller.reviews})</span></span>}</td>
                  <td className={`${cellClass} text-muted-foreground`}>{formatDate(seller.since)}</td>
                  <td className={cellClass}>{seller.profile?.suspended ? <span className="font-medium text-destructive">Suspended</span> : <span className="text-muted-foreground">Active</span>}</td>
                  <td className={cellClass}><div className="flex gap-1">{seller.listings > 0 ? <Button onClick={() => onViewSellerListings(seller.name)} size="sm" type="button" variant="ghost">View listings</Button> : null}{seller.profile?.suspended ? <Button disabled={busyId === seller.profile._id} onClick={() => onToggleSuspended(seller.profile!, false)} size="sm" type="button" variant="outline">Reinstate</Button> : seller.profile ? <ConfirmButton disabled={busyId === seller.profile._id} label="Suspend" confirmLabel="Suspend?" onConfirm={() => onToggleSuspended(seller.profile!, true)} /> : null}</div></td>
                </tr>
              ))}
            </DataTable>
          )
        ) : visibleReviews.length === 0 ? <Empty>No reviews yet.</Empty> : (
          <DataTable headings={['Rating', 'Review', 'Seller', 'Reviewer', 'Listing', 'Date', '']}>
            {visibleReviews.map((review) => (
              <tr className={rowClass} key={review._id}>
                <td className={`${cellClass} whitespace-nowrap text-amber-500`}>{stars(review.rating ?? 0)}</td>
                <td className={`${cellClass} max-w-80`}>{review.comment || <span className="text-muted-foreground">No comment</span>}</td>
                <td className={cellClass}>{sellerName.get(review.sellerId ?? '') ?? '—'}</td>
                <td className={cellClass}>{review.reviewerName || 'Member'}</td>
                <td className={`${cellClass} text-muted-foreground`}>{(review.listingId && listingTitle.get(review.listingId)) || '—'}</td>
                <td className={`${cellClass} text-muted-foreground`}>{formatDate(review.createdAt ?? review._createdDate)}</td>
                <td className={cellClass}><ConfirmButton confirmLabel="Delete?" disabled={busyId === review._id} label="Delete" onConfirm={() => onDeleteReview(review)} /></td>
              </tr>
            ))}
          </DataTable>
        )}
      </Panel>
    </Section>
  );
}
