import Panel from '../widget-settings-panel';

export default function WidgetPanel() {
  return <Panel widgetTitle="Add listing" sections={[
    { key: 'editor-copy-heading', label: 'Form heading', fallback: 'Item for sale', info: 'Title shown at the top of the new listing form.' },
    { key: 'editor-copy-submit', label: 'Submit button', fallback: 'Publish listing', info: 'Text on the button that publishes the listing.' },
    { key: 'editor-copy-cancel', label: 'Cancel button', fallback: 'Cancel', info: 'Text on the button that leaves the form without saving.' }
  ]} />;
}
