/**
 * Site page paths the widgets link between (and that message alerts link to).
 * Create these pages in the Wix editor and drop the matching widget on each.
 */
export const PAGES = {
  browse: '/',
  /** Public page holding the Listing Detail widget; clicking any listing opens it. */
  listing: '/listing-detail',
  sell: '/sell',
  account: '/my-marketplace',
  seller: '/seller',
} as const;
