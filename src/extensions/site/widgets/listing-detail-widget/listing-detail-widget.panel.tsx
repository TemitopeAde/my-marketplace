import Panel from '../widget-settings-panel';

export default function WidgetPanel() {
  return <Panel widgetTitle="Listing detail" sections={[
    { key: 'editor-copy-back', label: 'Back link', fallback: '← Back to Marketplace' },
    { key: 'editor-copy-contact-seller', label: 'Contact seller button', fallback: 'Message seller' },
    { key: 'editor-copy-save', label: 'Save button', fallback: '♡ Save' },
    { key: 'editor-copy-report', label: 'Report button', fallback: 'Report listing' },
    { key: 'editor-show-actions', label: 'Show buyer actions', fallback: 'true', type: 'toggle' },
    { key: 'editor-show-profile', label: 'Show seller profile', fallback: 'true', type: 'toggle' },
  ]} />;
}
