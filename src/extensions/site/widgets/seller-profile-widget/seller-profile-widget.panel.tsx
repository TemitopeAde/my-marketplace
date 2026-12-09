import Panel from '../widget-settings-panel';

export default function WidgetPanel() {
  return <Panel widgetTitle="Seller profile" sections={[
    { key: 'editor-copy-back', label: 'Back link', fallback: 'Back to Marketplace', info: 'Text of the link that returns visitors to the marketplace.' },
    { key: 'editor-copy-listings', label: 'Listings heading', fallback: 'Listings', info: "Heading above the seller's listings." },
    { key: 'editor-copy-reviews', label: 'Reviews heading', fallback: 'Ratings & reviews', info: "Heading above the seller's ratings and reviews." },
    { key: 'editor-show-profile', label: 'Show seller profile card', fallback: 'true', type: 'toggle', info: "Show the card with the seller's photo, name and details." },
    { key: 'editor-show-reviews', label: 'Show ratings and reviews', fallback: 'true', type: 'toggle', info: 'Show the ratings and reviews section.' },
  ]} />;
}
