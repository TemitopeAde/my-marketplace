import Panel from '../widget-settings-panel';

export default function WidgetPanel() {
  return <Panel widgetTitle="Marketplace" sections={[
    { key: 'editor-copy-heading', label: 'Results heading', fallback: "Today's picks", info: 'Heading above the listing results.' },
    { key: 'editor-copy-search-placeholder', label: 'Search placeholder', fallback: 'Search for anything', info: 'Hint text shown inside the search box before visitors type.' },
    { key: 'editor-copy-create-listing', label: 'Create listing button', fallback: 'Create listing', info: 'Text on the button that opens the new listing form.' },
    { key: 'editor-copy-inbox', label: 'Inbox button', fallback: 'Inbox', info: "Text on the button that opens the member's messages." },
    { key: 'editor-copy-account', label: 'Account button', fallback: 'Your listings', info: "Text on the button that opens the member's own listings." },
    { key: 'editor-show-search', label: 'Show search bar', fallback: 'true', type: 'toggle', info: 'Show the search box at the top of the marketplace.' },
    { key: 'editor-show-filters', label: 'Show filters', fallback: 'true', type: 'toggle', info: 'Show the category chips and filters above the results.' },
  ]} />;
}
