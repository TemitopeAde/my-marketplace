import Panel from '../widget-settings-panel';

export default function WidgetPanel() {
  return <Panel widgetTitle="panel.widget.listingDetail" sections={[
    { key: 'editor-copy-back', label: 'panel.copy.back', fallback: '', defaultText: 'common.backToMarketplace', info: 'panel.copy.backInfo' },
    { key: 'editor-copy-contact-seller', label: 'panel.copy.contactSeller', fallback: '', defaultText: 'detail.sendMessage', info: 'panel.copy.contactSellerInfo' },
    { key: 'editor-copy-save', label: 'panel.copy.save', fallback: '', defaultText: 'common.save', info: 'panel.copy.saveInfo' },
    { key: 'editor-copy-report', label: 'panel.copy.report', fallback: '', defaultText: 'common.report', info: 'panel.copy.reportInfo' },
    { key: 'editor-show-actions', label: 'panel.show.buyerActions', fallback: 'true', type: 'toggle', info: 'panel.show.buyerActionsInfo' },
    { key: 'editor-show-profile', label: 'panel.show.sellerCard', fallback: 'true', type: 'toggle', info: 'panel.show.sellerCardInfo' },
  ]} />;
}
