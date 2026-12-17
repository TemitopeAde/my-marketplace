/** Shared by the Wix panels, custom elements and editor previews. */
export const displayKeys = [
  'account-button', 'actions', 'active-listings', 'area', 'arrows', 'avatar',
  'back', 'banner', 'banner-title', 'bio', 'browse-button', 'cancel',
  'card-arrows', 'card-badges', 'card-cart', 'card-counter', 'card-images', 'card-location',
  'card-price', 'card-save', 'card-title', 'cart-tab', 'categories', 'city',
  'city-filter', 'condition', 'condition-filter', 'copy-link', 'counter', 'cover',
  'create-button', 'description', 'details', 'email', 'eyebrow', 'facebook',
  'filters', 'gallery', 'heading', 'hints', 'instagram', 'introduction',
  'items-sold', 'linked-in', 'listed-date', 'listings', 'location', 'map',
  'member-since', 'options', 'orders-tab', 'payouts', 'price', 'price-filter',
  'profile', 'purchase', 'rating', 'replies', 'report', 'review-form',
  'reviews', 'safety', 'save', 'save-search', 'saved-searches', 'saved-tab',
  'search', 'section-headings', 'seller-name', 'seller-tools', 'selling-stats', 'selling-tab',
  'selling-trend', 'share', 'similar', 'sort', 'specifications', 'statistics',
  'status', 'subcategories', 'tab-counts', 'telegram', 'thumbnails', 'title',
  'updates-tab', 'use-location', 'whats-app', 'x',
] as const;

export type DisplayKey = typeof displayKeys[number];

export function displayAttributes(props: object): Record<string, string> {
  const attributes: Record<string, string> = {};
  for (const [name, visible] of Object.entries(props)) {
    if (/^show[A-Z]/.test(name) && typeof visible === 'boolean') {
      const key = name.slice(4).replace(/[A-Z]/g, (letter) => '-' + letter.toLowerCase());
      attributes['editor-show' + key] = String(visible);
    }
  }
  return attributes;
}

export function hiddenSections(read: (attribute: string) => string | null | undefined) {
  return displayKeys.filter((key) => read('editor-show-' + key) === 'false').join(' ');
}
