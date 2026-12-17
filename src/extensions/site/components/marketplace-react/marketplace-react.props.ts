import type { A11y, Direction, Wix } from '@wix/editor-react-types';

type PartProps = { className?: string };
export type MarketplaceReactProps = {
  id: string; className?: string; direction?: Direction; a11y?: A11y; wix?: Wix;
  heading: string; searchPlaceholder: string; createButton: string; accountButton: string;
  bannerTitle: string; eyebrow: string; searchButton: string;
  saveSearch: string; cityPlaceholder: string; showBanner: boolean;
  showEyebrow: boolean; showBannerTitle: boolean; showActions: boolean;
  showAccountButton: boolean; showCreateButton: boolean; showSearch: boolean;
  showFilters: boolean; showCategories: boolean; showSubcategories: boolean;
  showCityFilter: boolean; showPriceFilter: boolean; showConditionFilter: boolean;
  showSort: boolean; showHeading: boolean; showSaveSearch: boolean;
  showCardImages: boolean; showCardArrows: boolean; showCardCounter: boolean;
  showCardTitle: boolean; showCardPrice: boolean; showCardLocation: boolean;
  showCardSave: boolean; showCardCart: boolean; showCardBadges: boolean;
  cornerRadius: number; fontSize: number; padding: number; gap: number;
  elementProps?: { heading?: PartProps; searchPlaceholder?: PartProps; createButton?: PartProps; accountButton?: PartProps };
};

/** Text props default to empty: the component then shows its text in the marketplace language. */
export const defaultProps = {
  bannerTitle: '', eyebrow: '', searchButton: '',
  saveSearch: '', cityPlaceholder: '', showBanner: true,
  showEyebrow: true, showBannerTitle: true, showActions: true,
  showAccountButton: true, showCreateButton: true, showSearch: true,
  showFilters: true, showCategories: true, showSubcategories: true,
  showCityFilter: true, showPriceFilter: true, showConditionFilter: true,
  showSort: true, showHeading: true, showSaveSearch: true,
  showCardImages: true, showCardArrows: true, showCardCounter: true,
  showCardTitle: true, showCardPrice: true, showCardLocation: true,
  showCardSave: true, showCardCart: true, showCardBadges: true,
  cornerRadius: 14, fontSize: 15, padding: 24, gap: 16,
  heading: '', searchPlaceholder: '', createButton: '', accountButton: ''
} as const satisfies Omit<MarketplaceReactProps, 'id' | 'className'>;
