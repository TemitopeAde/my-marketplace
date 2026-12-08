import Panel from '../widget-settings-panel';

export default function WidgetPanel() {
  return <Panel widgetTitle="Marketplace" sections={[
    { key: 'editor-copy-heading', label: 'Results heading', fallback: "Today's picks" },
    { key: 'editor-copy-search-placeholder', label: 'Search placeholder', fallback: 'Search Marketplace' },
    { key: 'editor-copy-create-listing', label: 'Create listing button', fallback: '+ Create new listing' },
    { key: 'editor-copy-inbox', label: 'Inbox button', fallback: '💬 Inbox' },
    { key: 'editor-copy-account', label: 'Account button', fallback: 'Your listings' },
    { key: 'editor-show-search', label: 'Show search bar', fallback: 'true', type: 'toggle' },
    { key: 'editor-show-filters', label: 'Show filters', fallback: 'true', type: 'toggle' },
  ]} />;
}
