import Panel, { toggles, cardSettings } from '../widget-settings-panel';

export default function WidgetPanel() {
  return <Panel widgetTitle="panel.widget.sellerProfile" sections={[
    { key: 'editor-copy-back', label: 'panel.copy.back', fallback: '', defaultText: 'common.backToMarketplace', info: 'panel.copy.backInfo' },
    { key: 'editor-copy-listings', label: 'panel.copy.listingsHeading', fallback: '', defaultText: 'seller.listings', info: 'panel.copy.listingsHeadingInfo' },
    { key: 'editor-copy-reviews', label: 'panel.copy.reviewsHeading', fallback: '', defaultText: 'seller.reviews', info: 'panel.copy.reviewsHeadingInfo' },
    { key: 'editor-show-profile', label: 'panel.show.profileCard', fallback: 'true', type: 'toggle', info: 'panel.show.profileCardInfo' },
    { key: 'editor-show-reviews', label: 'panel.show.reviews', fallback: 'true', type: 'toggle', info: 'panel.show.reviewsInfo' },
    { key: 'editor-copy-submit-rating', label: 'panel.element.submitRating', fallback: '', defaultText: 'seller.submitRating' },
    { key: 'editor-copy-active-listings', label: 'panel.element.activeListings', fallback: '', defaultText: 'seller.activeListings' },
    { key: 'editor-copy-items-sold', label: 'panel.element.itemsSold', fallback: '', defaultText: 'seller.itemsSold' },
    { key: 'editor-copy-member-since', label: 'panel.element.memberSince', fallback: '', defaultText: 'seller.memberSince' },
    ...toggles('panel.group.visibility',
      'back', 'cover', 'avatar', 'seller-name', 'rating', 'city',
      'bio', 'statistics', 'active-listings', 'items-sold', 'member-since', 'listings',
      'review-form', 'replies',
    ),
    ...cardSettings,
  ]} />;
}
