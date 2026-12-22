import type { DisplayKey } from '../../../lib/widget-display';
import type { SiteKey } from '../../../lib/i18n/types';
import { FONT_GROUPS } from '../../../lib/widget-font-groups';

/**
 * One panel field. `label` and `info` (a tooltip next to the label) are message keys, so the panel
 * follows the marketplace language chosen in the dashboard.
 */
export type Setting = {
  group?: SiteKey;
  key: string; label: SiteKey; fallback: string; info?: SiteKey; type?: 'color' | 'font' | 'number' | 'toggle';
  /** Text fields only: the widget's own text, shown as the placeholder while the field is empty. */
  defaultText?: SiteKey;
  /** Number fields only: the dropdown offers min to max in steps (same limits the widget enforces). */
  min?: number; max?: number; step?: number;
};

export const colors: Setting[] = [
  { key: 'editor-accent', label: 'panel.color.accent', fallback: '#4f46e5', type: 'color', info: 'panel.color.accentInfo' },
  { key: 'editor-accent-hover', label: 'panel.color.accentHover', fallback: '#4338ca', type: 'color', info: 'panel.color.accentHoverInfo' },
  { key: 'editor-accent-soft', label: 'panel.color.accentSoft', fallback: '#eef2ff', type: 'color', info: 'panel.color.accentSoftInfo' },
  { key: 'editor-text', label: 'panel.color.text', fallback: '#0f172a', type: 'color', info: 'panel.color.textInfo' },
  { key: 'editor-muted', label: 'panel.color.muted', fallback: '#64748b', type: 'color', info: 'panel.color.mutedInfo' },
  { key: 'editor-page', label: 'panel.color.page', fallback: 'transparent', type: 'color', info: 'panel.color.pageInfo' },
  { key: 'editor-surface', label: 'panel.color.surface', fallback: '#ffffff', type: 'color', info: 'panel.color.surfaceInfo' },
  { key: 'editor-border', label: 'panel.color.border', fallback: '#e2e8f0', type: 'color', info: 'panel.color.borderInfo' },
];

export const layout: Setting[] = [
  { key: 'editor-radius', label: 'panel.layout.radius', fallback: '14', type: 'number', min: 0, max: 32, step: 2, info: 'panel.layout.radiusInfo' },
  { key: 'editor-font-size', label: 'panel.layout.fontSize', fallback: '15', type: 'number', min: 12, max: 24, step: 1, info: 'panel.layout.fontSizeInfo' },
  { key: 'editor-padding', label: 'panel.layout.padding', fallback: '24', type: 'number', min: 0, max: 48, step: 4, info: 'panel.layout.paddingInfo' },
  { key: 'editor-gap', label: 'panel.layout.gap', fallback: '16', type: 'number', min: 4, max: 40, step: 2, info: 'panel.layout.gapInfo' },
];

/** General font first (applies everywhere), then one optional font per element group. */
export const GENERAL_FONT = 'editor-font-family';
const FONT_INFO: Record<(typeof FONT_GROUPS)[number]['key'], SiteKey> = {
  title: 'panel.font.titleInfo',
  section: 'panel.font.sectionInfo',
  listing: 'panel.font.listingInfo',
  price: 'panel.font.priceInfo',
  button: 'panel.font.buttonInfo',
  input: 'panel.font.inputInfo',
  label: 'panel.font.labelInfo',
};
export const fonts: Setting[] = [
  { key: GENERAL_FONT, label: 'panel.font.general', fallback: '', type: 'font', info: 'panel.font.generalInfo' },
  ...FONT_GROUPS.map(({ key, label }): Setting => ({ key: `editor-font-${key}`, label, fallback: '', type: 'font', info: FONT_INFO[key] })),
];

function toggles(group: SiteKey, ...keys: DisplayKey[]): Setting[] {
  return keys.map((key) => ({
    key: 'editor-show-' + key, group, type: 'toggle', fallback: 'true',
    label: ('panel.element.' + key.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase())) as SiteKey,
  }));
}

const cardSettings = toggles('panel.group.cards',
  'card-images', 'card-arrows', 'card-counter', 'card-title', 'card-price', 'card-location', 'card-save', 'card-cart', 'card-badges');

export const widgetPanels = {
  'add-listing': { widgetTitle: 'panel.widget.addListing', sections: [
    { key: 'editor-copy-heading', label: 'panel.copy.formHeading', fallback: '', defaultText: 'sell.heading', info: 'panel.copy.formHeadingInfo' },
    { key: 'editor-copy-submit', label: 'panel.copy.submit', fallback: '', defaultText: 'sell.publish', info: 'panel.copy.submitInfo' },
    { key: 'editor-copy-cancel', label: 'panel.copy.cancel', fallback: '', defaultText: 'common.cancel', info: 'panel.copy.cancelInfo' },
    { key: 'editor-copy-photos-heading', label: 'panel.element.photosHeading', fallback: '', defaultText: 'sell.photos' },
    { key: 'editor-copy-details-heading', label: 'panel.element.detailsHeading', fallback: '', defaultText: 'detail.details' },
    { key: 'editor-copy-location-heading', label: 'panel.element.locationHeading', fallback: '', defaultText: 'sell.locationSection' },
    { key: 'editor-copy-add-photos', label: 'panel.element.addPhotos', fallback: '', defaultText: 'sell.addPhotos' },
    { key: 'editor-copy-use-location', label: 'panel.element.useLocation', fallback: '', defaultText: 'sell.useLocation' },
    { key: 'editor-copy-item-name', label: 'panel.element.itemName', fallback: '', defaultText: 'sell.itemName' },
    { key: 'editor-copy-description-label', label: 'panel.element.descriptionLabel', fallback: '', defaultText: 'sell.description' },
    { key: 'editor-copy-save-changes', label: 'panel.element.saveChanges', fallback: '', defaultText: 'sell.saveChanges' },
    ...toggles('panel.group.visibility',
      'eyebrow', 'heading', 'introduction', 'section-headings', 'hints', 'area',
      'use-location', 'options', 'condition', 'cancel',
    ),
  ] },
  'listing-detail': { widgetTitle: 'panel.widget.listingDetail', sections: [
    { key: 'editor-copy-back', label: 'panel.copy.back', fallback: '', defaultText: 'common.backToMarketplace', info: 'panel.copy.backInfo' },
    { key: 'editor-copy-save', label: 'panel.copy.save', fallback: '', defaultText: 'common.save', info: 'panel.copy.saveInfo' },
    { key: 'editor-copy-report', label: 'panel.copy.report', fallback: '', defaultText: 'common.report', info: 'panel.copy.reportInfo' },
    { key: 'editor-show-actions', label: 'panel.show.buyerActions', fallback: 'true', type: 'toggle', info: 'panel.show.buyerActionsInfo' },
    { key: 'editor-show-profile', label: 'panel.show.sellerCard', fallback: 'true', type: 'toggle', info: 'panel.show.sellerCardInfo' },
    { key: 'editor-copy-share-button', label: 'panel.element.shareButton', fallback: '', defaultText: 'common.share' },
    { key: 'editor-copy-share-heading', label: 'panel.element.shareHeading', fallback: '', defaultText: 'detail.shareHeading' },
    { key: 'editor-copy-copy-link', label: 'panel.element.copyLink', fallback: '', defaultText: 'detail.copyLink' },
    { key: 'editor-copy-details-heading', label: 'panel.element.detailsHeading', fallback: '', defaultText: 'detail.details' },
    { key: 'editor-copy-map-heading', label: 'panel.element.mapHeading', fallback: '', defaultText: 'detail.location' },
    { key: 'editor-copy-seller-heading', label: 'panel.element.sellerHeading', fallback: '', defaultText: 'common.seller' },
    { key: 'editor-copy-similar-heading', label: 'panel.element.similarHeading', fallback: '', defaultText: 'detail.similar' },
    { key: 'editor-copy-safety', label: 'panel.element.safety', fallback: '', defaultText: 'detail.safety' },
    { key: 'editor-copy-report-heading', label: 'panel.element.reportHeading', fallback: '', defaultText: 'detail.reportTitle' },
    { key: 'editor-copy-submit-report', label: 'panel.element.submitReport', fallback: '', defaultText: 'detail.submitReport' },
    { key: 'editor-copy-add-to-cart', label: 'panel.element.addToCart', fallback: '', defaultText: 'cart.add' },
    { key: 'editor-copy-view-cart', label: 'panel.element.viewCart', fallback: '', defaultText: 'cart.viewCart' },
    ...toggles('panel.group.visibility',
      'back', 'gallery', 'thumbnails', 'arrows', 'counter', 'details',
      'specifications', 'description', 'map', 'title', 'price', 'status',
      'listed-date', 'location', 'purchase', 'save', 'share', 'report',
      'safety', 'similar',
    ),
    ...toggles('panel.group.social',
      'whats-app', 'facebook', 'x', 'linked-in', 'telegram', 'email',
      'instagram', 'copy-link',
    ),
    ...cardSettings,
  ] },
  'marketplace-account': { widgetTitle: 'panel.widget.account', sections: [
    { key: 'editor-copy-heading', label: 'panel.copy.widgetHeading', fallback: '', defaultText: 'account.heading', info: 'panel.copy.widgetHeadingInfo' },
    { key: 'editor-copy-browse', label: 'panel.copy.browse', fallback: '', defaultText: 'common.browse', info: 'panel.copy.browseInfo' },
    { key: 'editor-copy-create-listing', label: 'panel.copy.createListing', fallback: '', defaultText: 'common.createListing', info: 'panel.copy.createListingInfo' },
    { key: 'editor-show-actions', label: 'panel.show.accountShortcuts', fallback: 'true', type: 'toggle', info: 'panel.show.accountShortcutsInfo' },
    { key: 'editor-copy-eyebrow', label: 'panel.element.eyebrow', fallback: '', defaultText: 'account.eyebrow' },
    { key: 'editor-copy-selling-label', label: 'panel.element.sellingLabel', fallback: '', defaultText: 'account.tab.selling' },
    { key: 'editor-copy-cart-label', label: 'panel.element.cartLabel', fallback: '', defaultText: 'account.tab.cart' },
    { key: 'editor-copy-orders-label', label: 'panel.element.ordersLabel', fallback: '', defaultText: 'account.tab.orders' },
    { key: 'editor-copy-saved-label', label: 'panel.element.savedLabel', fallback: '', defaultText: 'account.tab.saved' },
    { key: 'editor-copy-updates-label', label: 'panel.element.updatesLabel', fallback: '', defaultText: 'account.tab.updates' },
    ...toggles('panel.group.visibility',
      'eyebrow', 'heading', 'browse-button', 'create-button', 'tab-counts', 'selling-stats',
      'selling-trend', 'seller-tools', 'payouts', 'saved-searches',
    ),
    ...toggles('panel.group.tabs',
      'selling-tab', 'cart-tab', 'orders-tab', 'saved-tab', 'updates-tab',
    ),
    ...cardSettings,
  ] },
  'marketplace': { widgetTitle: 'panel.widget.marketplace', sections: [
    { key: 'editor-copy-heading', label: 'panel.copy.resultsHeading', fallback: '', defaultText: 'browse.heading', info: 'panel.copy.resultsHeadingInfo' },
    { key: 'editor-copy-search-placeholder', label: 'panel.copy.searchPlaceholder', fallback: '', defaultText: 'browse.searchPlaceholder', info: 'panel.copy.searchPlaceholderInfo' },
    { key: 'editor-show-search', label: 'panel.show.search', fallback: 'true', type: 'toggle', info: 'panel.show.searchInfo' },
    { key: 'editor-show-filters', label: 'panel.show.filters', fallback: 'true', type: 'toggle', info: 'panel.show.filtersInfo' },
    { key: 'editor-copy-banner-title', label: 'panel.element.bannerTitle', fallback: '', defaultText: 'browse.title' },
    { key: 'editor-copy-eyebrow', label: 'panel.element.eyebrow', fallback: '', defaultText: 'common.marketplace' },
    { key: 'editor-copy-search-button', label: 'panel.element.searchButton', fallback: '', defaultText: 'common.search' },
    { key: 'editor-copy-save-search', label: 'panel.element.saveSearch', fallback: '', defaultText: 'saved.saveSearch' },
    { key: 'editor-copy-city-placeholder', label: 'panel.element.cityPlaceholder', fallback: '', defaultText: 'browse.placePlaceholder' },
    ...toggles('panel.group.visibility',
      'banner', 'eyebrow', 'banner-title',
      'categories', 'subcategories', 'city-filter', 'price-filter', 'condition-filter', 'sort',
      'heading', 'save-search',
    ),
    ...cardSettings,
  ] },
  'seller-profile': { widgetTitle: 'panel.widget.sellerProfile', sections: [
    { key: 'editor-copy-back', label: 'panel.copy.back', fallback: '', defaultText: 'common.backToMarketplace', info: 'panel.copy.backInfo' },
    { key: 'editor-copy-listings', label: 'panel.copy.listingsHeading', fallback: '', defaultText: 'seller.listings', info: 'panel.copy.listingsHeadingInfo' },
    { key: 'editor-copy-reviews', label: 'panel.copy.reviewsHeading', fallback: '', defaultText: 'seller.reviews', info: 'panel.copy.reviewsHeadingInfo' },
    { key: 'editor-show-profile', label: 'panel.show.profileCard', fallback: 'true', type: 'toggle', info: 'panel.show.profileCardInfo' },
    { key: 'editor-show-reviews', label: 'panel.show.reviews', fallback: 'true', type: 'toggle', info: 'panel.show.reviewsInfo' },
    { key: 'editor-copy-submit-rating', label: 'panel.element.submitRating', fallback: '', defaultText: 'seller.submitRating' },
    { key: 'editor-copy-active-listings', label: 'panel.element.activeListings', fallback: '', defaultText: 'seller.activeListings' },
    { key: 'editor-copy-items-sold', label: 'panel.element.itemsSold', fallback: '', defaultText: 'seller.itemsSold' },
    { key: 'editor-copy-member-since', label: 'panel.element.memberSince', fallback: '', defaultText: 'seller.memberSince' },
    ...toggles('panel.group.visibility',
      'back', 'cover', 'avatar', 'seller-name', 'rating', 'city',
      'bio', 'statistics', 'active-listings', 'items-sold', 'member-since', 'listings',
      'review-form', 'replies',
    ),
    ...cardSettings,
  ] },
} satisfies Record<string, { widgetTitle: SiteKey; sections: Setting[] }>;

export type ComponentId = keyof typeof widgetPanels;
