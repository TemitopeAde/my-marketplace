import type { ListingOptions } from './inventory';

// PENDING = awaiting admin review. A seller marking an item "sale pending" uses the salePending flag instead.
export type ListingStatus = 'DRAFT' | 'PENDING' | 'ACTIVE' | 'SOLD' | 'ARCHIVED' | 'REJECTED';
export type ListingCondition = 'NEW' | 'LIKE_NEW' | 'GOOD' | 'FAIR' | 'FOR_PARTS';
export type DeliveryMethod = 'PICKUP' | 'SHIPPING' | 'BOTH';

export interface ListingInput {
  title: string; description: string; price: number; currency?: string;
  categoryId: string; subcategoryId?: string; condition: ListingCondition;
  location: string; city: string; state?: string; country: string; images: string[]; coverImage?: string;
  deliveryMethod?: DeliveryMethod;
  /** What the seller charges to ship (listing currency). Ignored for pickup-only items. */
  shippingFee?: number | null;
  stockQuantity?: number;
  /** One choice buyers make, each value with its own stock; null removes it. */
  options?: ListingOptions | null;
}

export interface Listing extends ListingInput {
  _id: string; sellerId: string; sellerName: string; sellerPhoto?: string; status: ListingStatus; state?: string;
  salePending?: boolean; views: number; favoriteCount: number;
  rejectionReason?: string; soldAt?: string;
  /** A paid promotion shows the listing first in the feed until then. */
  promotedUntil?: string | null;
  _createdDate?: string; _updatedDate?: string;
}

export interface Review { _id: string; sellerId: string; reviewerId: string; reviewerName: string; listingId?: string; rating: number; comment: string; createdAt: string }

export interface ApiError { error: string; code?: string }
