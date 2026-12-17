import type { A11y, Direction, Wix } from '@wix/editor-react-types';

type PartProps = { className?: string };
export type MarketplaceAccountReactProps = {
  id: string; className?: string; direction?: Direction; a11y?: A11y; wix?: Wix;
  heading: string; browseButton: string; createButton: string;
  eyebrow: string; sellingLabel: string; cartLabel: string;
  ordersLabel: string; savedLabel: string; updatesLabel: string;
  showEyebrow: boolean; showHeading: boolean; showActions: boolean;
  showBrowseButton: boolean; showCreateButton: boolean; showTabCounts: boolean;
  showSellingStats: boolean; showSellingTrend: boolean; showSellerTools: boolean;
  showPayouts: boolean; showSavedSearches: boolean; showSellingTab: boolean;
  showCartTab: boolean; showOrdersTab: boolean; showSavedTab: boolean;
  showUpdatesTab: boolean; showCardImages: boolean; showCardArrows: boolean;
  showCardCounter: boolean; showCardTitle: boolean; showCardPrice: boolean;
  showCardLocation: boolean; showCardSave: boolean; showCardCart: boolean;
  showCardBadges: boolean;
  cornerRadius: number; fontSize: number; padding: number; gap: number;
  elementProps?: { heading?: PartProps; browseButton?: PartProps; createButton?: PartProps };
};

/** Text props default to empty: the component then shows its text in the marketplace language. */
export const defaultProps = {
  eyebrow: '', sellingLabel: '', cartLabel: '',
  ordersLabel: '', savedLabel: '', updatesLabel: '',
  showEyebrow: true, showHeading: true, showActions: true,
  showBrowseButton: true, showCreateButton: true, showTabCounts: true,
  showSellingStats: true, showSellingTrend: true, showSellerTools: true,
  showPayouts: true, showSavedSearches: true, showSellingTab: true,
  showCartTab: true, showOrdersTab: true, showSavedTab: true,
  showUpdatesTab: true, showCardImages: true, showCardArrows: true,
  showCardCounter: true, showCardTitle: true, showCardPrice: true,
  showCardLocation: true, showCardSave: true, showCardCart: true,
  showCardBadges: true,
  cornerRadius: 14, fontSize: 15, padding: 24, gap: 16,
  heading: '', browseButton: '', createButton: ''
} as const satisfies Omit<MarketplaceAccountReactProps, 'id' | 'className'>;
