import Panel from '../widget-settings-panel';

export default function WidgetPanel() {
  return <Panel widgetTitle="Seller profile" sections={[
    { key: 'editor-copy-back', label: 'Back link', fallback: '← Back to Marketplace' },
    { key: 'editor-copy-listings', label: 'Listings heading', fallback: 'Listings' },
    { key: 'editor-copy-reviews', label: 'Reviews heading', fallback: 'Ratings & reviews' },
    { key: 'editor-show-profile', label: 'Show seller profile card', fallback: 'true', type: 'toggle' },
    { key: 'editor-show-reviews', label: 'Show ratings and reviews', fallback: 'true', type: 'toggle' },
  ]} />;
}
