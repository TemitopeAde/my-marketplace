import { app } from '@wix/astro/builders';
import myPage from './extensions/dashboard/pages/my-page/my-page.extension.ts';

import dataCollections from './extensions/backend/data-collections/data-collections.extension.ts';

import marketplaceWidget from './extensions/site/widgets/marketplace-widget/marketplace-widget.extension.ts';

import listingDetailWidget from './extensions/site/widgets/listing-detail-widget/listing-detail-widget.extension.ts';


import addListingWidget from './extensions/site/widgets/add-listing-widget/add-listing-widget.extension.ts';

import appInstalled from './extensions/backend/events/app-installed/app-installed.extension.ts';

import paidPlanPurchased from './extensions/backend/events/paid-plan-purchased/paid-plan-purchased.extension.ts';

import paidPlanChanged from './extensions/backend/events/paid-plan-changed/paid-plan-changed.extension.ts';

import appRemoved from './extensions/backend/events/app-removed/app-removed.extension.ts';

import paidPlanAutoRenewalCancelled from './extensions/backend/events/paid-plan-auto-renewal-cancelled/paid-plan-auto-renewal-cancelled.extension.ts';

import planConvertedToPaid from './extensions/backend/events/plan-converted-to-paid/plan-converted-to-paid.extension.ts';

import planReactivated from './extensions/backend/events/plan-reactivated/plan-reactivated.extension.ts';

import planTransferred from './extensions/backend/events/plan-transferred/plan-transferred.extension.ts';

import marketplaceAccountWidget from './extensions/site/widgets/marketplace-account-widget/marketplace-account-widget.extension.ts';

import sellerProfileWidget from './extensions/site/widgets/seller-profile-widget/seller-profile-widget.extension.ts';

import marketplaceReact from './extensions/site/components/marketplace-react/marketplace-react.extension.ts';

import listingDetailReact from './extensions/site/components/listing-detail-react/listing-detail-react.extension.ts';

import marketplaceAccountReact from './extensions/site/components/marketplace-account-react/marketplace-account-react.extension.ts';

import sellerProfileReact from './extensions/site/components/seller-profile-react/seller-profile-react.extension.ts';

import addListingReact from './extensions/site/components/add-listing-react/add-listing-react.extension.ts';

import marketplaceCheckoutPlugin from './extensions/site/plugins/marketplace-checkout-plugin/marketplace-checkout-plugin.extension.ts';

import savedItemsSidebar from './extensions/site/embedded-scripts/saved-items-sidebar/saved-items-sidebar.extension.ts';

import cartButton from './extensions/site/embedded-scripts/cart-button/cart-button.extension.ts';
import offlineBanner from './extensions/site/embedded-scripts/offline-banner/offline-banner.extension.ts';

import marketplaceTools from './extensions/backend/app-tools/marketplace-tools/marketplace-tools.extension.ts';

import marketplaceAi from './extensions/backend/service-plugins/marketplace-ai/marketplace-ai.extension.ts';

export default app()
  .use(myPage).use(dataCollections).use(marketplaceWidget).use(listingDetailWidget).use(addListingWidget).use(appInstalled).use(paidPlanPurchased).use(paidPlanChanged).use(appRemoved).use(paidPlanAutoRenewalCancelled).use(planConvertedToPaid).use(planReactivated).use(planTransferred).use(marketplaceAccountWidget).use(sellerProfileWidget).use(marketplaceReact).use(listingDetailReact).use(marketplaceAccountReact).use(sellerProfileReact).use(addListingReact).use(marketplaceCheckoutPlugin).use(savedItemsSidebar).use(cartButton).use(offlineBanner).use(marketplaceTools).use(marketplaceAi);
