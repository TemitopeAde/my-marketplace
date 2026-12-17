import Panel, { toggles, cardSettings } from '../widget-settings-panel';

export default function WidgetPanel() {
  return <Panel widgetTitle="panel.widget.account" sections={[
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
  ]} />;
}
