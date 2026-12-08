import Panel from '../widget-settings-panel';

export default function WidgetPanel() {
  return <Panel widgetTitle="Marketplace account" sections={[
    { key: 'editor-copy-heading', label: 'Widget heading', fallback: 'Your Marketplace' },
    { key: 'editor-copy-browse', label: 'Browse button', fallback: 'Browse' },
    { key: 'editor-copy-create-listing', label: 'Create listing button', fallback: '+ Create new listing' },
    { key: 'editor-show-actions', label: 'Show account shortcuts', fallback: 'true', type: 'toggle' },
  ]} />;
}
