import Panel, { toggles, cardSettings } from '../widget-settings-panel';

export default function WidgetPanel() {
  return <Panel widgetTitle="panel.widget.listingDetail" sections={[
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
  ]} />;
}
