import Panel from '../widget-settings-panel';

export default function WidgetPanel() {
  return <Panel widgetTitle="Listing detail" sections={[
    { key: 'editor-copy-back', label: 'Back link', fallback: 'Back to Marketplace', info: 'Text of the link that returns visitors to the marketplace.' },
    { key: 'editor-copy-contact-seller', label: 'Contact seller button', fallback: 'Send message', info: 'Text on the button that starts a conversation with the seller.' },
    { key: 'editor-copy-save', label: 'Save button', fallback: 'Save', info: 'Text on the button that saves the listing to favorites.' },
    { key: 'editor-copy-report', label: 'Report button', fallback: 'Report', info: 'Text on the button that reports the listing to the site owner.' },
    { key: 'editor-show-actions', label: 'Show buyer actions', fallback: 'true', type: 'toggle', info: 'Show the contact, save and report buttons for buyers.' },
    { key: 'editor-show-profile', label: 'Show seller profile', fallback: 'true', type: 'toggle', info: 'Show the seller card next to the listing.' },
  ]} />;
}
