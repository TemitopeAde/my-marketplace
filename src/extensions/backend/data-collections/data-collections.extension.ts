import { extensions } from '@wix/astro/builders'

import listingsCollection from './listings';

import categoriesCollection from './categories';

import sellerProfilesCollection from './seller-profiles';

import favoritesCollection from './favorites';

import conversationsCollection from './conversations';

import messagesCollection from './messages';

import reportsCollection from './reports';

import marketplaceSettingsCollection from './marketplace-settings';

import translationsCollection from './translations';

import reviewsCollection from './reviews';
import auditLogCollection from './audit-log';
import notificationsCollection from './notifications';
import listingStatsDailyCollection from './listing-stats-daily';
import vendorApplicationsCollection from './vendor-applications';
import paymentSettingsCollection from './payment-settings';
import stripeAccountsCollection from './stripe-accounts';
import cartItemsCollection from './cart-items';
import ordersCollection from './orders';
import offersCollection from './offers';
import savedSearchesCollection from './saved-searches';
import promotionsCollection from './promotions';
import discountCodesCollection from './discount-codes';

export default extensions.dataCollections({
  id: 'aab01451-1812-4fee-accf-f57aa3a124b1',
  name: 'Data Collections',
  collections: [
    listingsCollection,
    categoriesCollection,
    sellerProfilesCollection,
    favoritesCollection,
    conversationsCollection,
    messagesCollection,
    reportsCollection,
    marketplaceSettingsCollection,
    translationsCollection,
    reviewsCollection,
    auditLogCollection,
    notificationsCollection,
    listingStatsDailyCollection,
    vendorApplicationsCollection,
    paymentSettingsCollection,
    stripeAccountsCollection,
    cartItemsCollection,
    ordersCollection,
    offersCollection,
    savedSearchesCollection,
    promotionsCollection,
    discountCodesCollection,
  ],
});
