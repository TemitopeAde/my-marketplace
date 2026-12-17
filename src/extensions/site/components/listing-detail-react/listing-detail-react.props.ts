import type { A11y, Direction, Wix } from '@wix/editor-react-types';

type PartProps = { className?: string };
export type ListingDetailReactProps = {
  id: string; className?: string; direction?: Direction; a11y?: A11y; wix?: Wix;
  backButton: string; saveButton: string; reportButton: string;
  shareButton: string; shareHeading: string; copyLink: string;
  detailsHeading: string; mapHeading: string; sellerHeading: string;
  similarHeading: string; safety: string; reportHeading: string;
  submitReport: string; addToCart: string; viewCart: string;
  showBack: boolean; showGallery: boolean; showThumbnails: boolean;
  showArrows: boolean; showCounter: boolean; showDetails: boolean;
  showSpecifications: boolean; showDescription: boolean; showMap: boolean;
  showTitle: boolean; showPrice: boolean; showStatus: boolean;
  showListedDate: boolean; showLocation: boolean; showPurchase: boolean;
  showActions: boolean; showSave: boolean; showShare: boolean;
  showReport: boolean; showProfile: boolean; showSafety: boolean;
  showSimilar: boolean; showWhatsApp: boolean; showFacebook: boolean;
  showX: boolean; showLinkedIn: boolean; showTelegram: boolean;
  showEmail: boolean; showInstagram: boolean; showCopyLink: boolean;
  showCardImages: boolean; showCardArrows: boolean; showCardCounter: boolean;
  showCardTitle: boolean; showCardPrice: boolean; showCardLocation: boolean;
  showCardSave: boolean; showCardCart: boolean; showCardBadges: boolean;
  cornerRadius: number; fontSize: number; padding: number; gap: number;
  elementProps?: { backButton?: PartProps; saveButton?: PartProps; reportButton?: PartProps };
};

/** Text props default to empty: the component then shows its text in the marketplace language. */
export const defaultProps = {
  shareButton: '', shareHeading: '', copyLink: '',
  detailsHeading: '', mapHeading: '', sellerHeading: '',
  similarHeading: '', safety: '', reportHeading: '',
  submitReport: '', addToCart: '', viewCart: '',
  showBack: true, showGallery: true, showThumbnails: true,
  showArrows: true, showCounter: true, showDetails: true,
  showSpecifications: true, showDescription: true, showMap: true,
  showTitle: true, showPrice: true, showStatus: true,
  showListedDate: true, showLocation: true, showPurchase: true,
  showActions: true, showSave: true, showShare: true,
  showReport: true, showProfile: true, showSafety: true,
  showSimilar: true, showWhatsApp: true, showFacebook: true,
  showX: true, showLinkedIn: true, showTelegram: true,
  showEmail: true, showInstagram: true, showCopyLink: true,
  showCardImages: true, showCardArrows: true, showCardCounter: true,
  showCardTitle: true, showCardPrice: true, showCardLocation: true,
  showCardSave: true, showCardCart: true, showCardBadges: true,
  cornerRadius: 14, fontSize: 15, padding: 24, gap: 16,
  backButton: '', saveButton: '', reportButton: ''
} as const satisfies Omit<ListingDetailReactProps, 'id' | 'className'>;
