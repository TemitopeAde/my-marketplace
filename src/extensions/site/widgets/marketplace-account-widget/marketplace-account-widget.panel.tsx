import Panel from '../widget-settings-panel';

export default function WidgetPanel() {
  return <Panel widgetTitle="Marketplace account" sections={[
    { key: 'editor-copy-heading', label: 'Widget heading', fallback: 'Your Marketplace', info: 'Title shown at the top of the account area.' },
    { key: 'editor-copy-browse', label: 'Browse button', fallback: 'Browse', info: 'Text on the button that takes members back to browse listings.' },
    { key: 'editor-copy-create-listing', label: 'Create listing button', fallback: 'Create listing', info: 'Text on the button that opens the new listing form.' },
    { key: 'editor-show-actions', label: 'Show account shortcuts', fallback: 'true', type: 'toggle', info: 'Show the Browse and Create listing shortcut buttons in the account header.' },
  ]} />;
}
