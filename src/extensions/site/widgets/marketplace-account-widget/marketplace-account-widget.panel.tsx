import Panel from '../widget-settings-panel';

export default function WidgetPanel() {
  return <Panel widgetTitle="panel.widget.account" sections={[
    { key: 'editor-copy-heading', label: 'panel.copy.widgetHeading', fallback: '', defaultText: 'account.heading', info: 'panel.copy.widgetHeadingInfo' },
    { key: 'editor-copy-browse', label: 'panel.copy.browse', fallback: '', defaultText: 'common.browse', info: 'panel.copy.browseInfo' },
    { key: 'editor-copy-create-listing', label: 'panel.copy.createListing', fallback: '', defaultText: 'common.createListing', info: 'panel.copy.createListingInfo' },
    { key: 'editor-show-actions', label: 'panel.show.accountShortcuts', fallback: 'true', type: 'toggle', info: 'panel.show.accountShortcutsInfo' },
  ]} />;
}
