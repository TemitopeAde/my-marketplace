import Panel, { toggles, cardSettings } from '../widget-settings-panel';

export default function WidgetPanel() {
  return <Panel widgetTitle="panel.widget.marketplace" sections={[
    { key: 'editor-copy-heading', label: 'panel.copy.resultsHeading', fallback: '', defaultText: 'browse.heading', info: 'panel.copy.resultsHeadingInfo' },
    { key: 'editor-copy-search-placeholder', label: 'panel.copy.searchPlaceholder', fallback: '', defaultText: 'browse.searchPlaceholder', info: 'panel.copy.searchPlaceholderInfo' },
    { key: 'editor-copy-create-listing', label: 'panel.copy.createListing', fallback: '', defaultText: 'common.createListing', info: 'panel.copy.createListingInfo' },
    { key: 'editor-copy-account', label: 'panel.copy.account', fallback: '', defaultText: 'browse.account', info: 'panel.copy.accountInfo' },
    { key: 'editor-show-search', label: 'panel.show.search', fallback: 'true', type: 'toggle', info: 'panel.show.searchInfo' },
    { key: 'editor-show-filters', label: 'panel.show.filters', fallback: 'true', type: 'toggle', info: 'panel.show.filtersInfo' },
    { key: 'editor-copy-banner-title', label: 'panel.element.bannerTitle', fallback: '', defaultText: 'browse.title' },
    { key: 'editor-copy-eyebrow', label: 'panel.element.eyebrow', fallback: '', defaultText: 'common.marketplace' },
    { key: 'editor-copy-search-button', label: 'panel.element.searchButton', fallback: '', defaultText: 'common.search' },
    { key: 'editor-copy-save-search', label: 'panel.element.saveSearch', fallback: '', defaultText: 'saved.saveSearch' },
    { key: 'editor-copy-city-placeholder', label: 'panel.element.cityPlaceholder', fallback: '', defaultText: 'browse.placePlaceholder' },
    ...toggles('panel.group.visibility',
      'banner', 'eyebrow', 'banner-title', 'actions', 'account-button', 'create-button',
      'categories', 'subcategories', 'city-filter', 'price-filter', 'condition-filter', 'sort',
      'heading', 'save-search',
    ),
    ...cardSettings,
  ]} />;
}
