import type { A11y, Direction, Wix } from '@wix/editor-react-types';

type PartProps = { className?: string };
export type SellerProfileReactProps = {
  id: string; className?: string; direction?: Direction; a11y?: A11y; wix?: Wix;
  backButton: string; listingsHeading: string; reviewsHeading: string;
  submitRating: string; activeListings: string; itemsSold: string;
  memberSince: string; showBack: boolean; showProfile: boolean;
  showCover: boolean; showAvatar: boolean; showSellerName: boolean;
  showRating: boolean; showCity: boolean; showBio: boolean;
  showStatistics: boolean; showActiveListings: boolean; showItemsSold: boolean;
  showMemberSince: boolean; showListings: boolean; showReviewForm: boolean;
  showReviews: boolean; showReplies: boolean; showCardImages: boolean;
  showCardArrows: boolean; showCardCounter: boolean; showCardTitle: boolean;
  showCardPrice: boolean; showCardLocation: boolean; showCardSave: boolean;
  showCardCart: boolean; showCardBadges: boolean;
  cornerRadius: number; fontSize: number; padding: number; gap: number;
  elementProps?: { backButton?: PartProps; listingsHeading?: PartProps; reviewsHeading?: PartProps };
};

/** Text props default to empty: the component then shows its text in the marketplace language. */
export const defaultProps = {
  submitRating: '', activeListings: '', itemsSold: '',
  memberSince: '', showBack: true, showProfile: true,
  showCover: true, showAvatar: true, showSellerName: true,
  showRating: true, showCity: true, showBio: true,
  showStatistics: true, showActiveListings: true, showItemsSold: true,
  showMemberSince: true, showListings: true, showReviewForm: true,
  showReviews: true, showReplies: true, showCardImages: true,
  showCardArrows: true, showCardCounter: true, showCardTitle: true,
  showCardPrice: true, showCardLocation: true, showCardSave: true,
  showCardCart: true, showCardBadges: true,
  cornerRadius: 14, fontSize: 15, padding: 24, gap: 16,
  backButton: '', listingsHeading: '', reviewsHeading: ''
} as const satisfies Omit<SellerProfileReactProps, 'id' | 'className'>;
