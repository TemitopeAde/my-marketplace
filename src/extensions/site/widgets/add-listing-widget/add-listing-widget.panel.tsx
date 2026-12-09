import Panel from '../widget-settings-panel';

export default function WidgetPanel() {
  return <Panel widgetTitle="Add listing" sections={[
    { key: 'editor-copy-heading', label: 'Form heading', fallback: 'Item for sale' },
    { key: 'editor-copy-submit', label: 'Submit button', fallback: 'Publish listing' },
    { key: 'editor-copy-cancel', label: 'Cancel button', fallback: 'Cancel' }
  ]} />;
}
