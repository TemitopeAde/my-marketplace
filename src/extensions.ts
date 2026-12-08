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

import marketplaceAction from './extensions/dashboard/modals/marketplace-action/marketplace-action.extension.ts';

export default app()
  .use(myPage).use(dataCollections).use(marketplaceWidget).use(listingDetailWidget).use(addListingWidget).use(appInstalled).use(paidPlanPurchased).use(paidPlanChanged).use(appRemoved).use(paidPlanAutoRenewalCancelled).use(planConvertedToPaid).use(planReactivated).use(planTransferred).use(marketplaceAccountWidget).use(sellerProfileWidget).use(marketplaceAction);
