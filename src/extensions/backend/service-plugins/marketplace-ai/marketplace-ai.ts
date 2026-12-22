import { editorPanels } from './editor-panels';
import { toolsProvider } from '@wix/app-tools/service-plugins';

toolsProvider.provideHandlers({
  runTool: async ({ request }) => {
    if (request.methodName === 'marketplace-editor-panels') {
      try {
        return { response: editorPanels(request.payload ?? {}) };
      } catch (error) {
        return { response: { error: error instanceof Error ? error.message : 'Check the proposed settings.' } };
      }
    }
    if (request.methodName !== 'marketplace-guide') throw new Error(`Unknown marketplace tool: ${request.methodName}`);
    const features = [
      { name: 'Editor component settings', description: 'Use marketplace-editor-panels for component text, colors, fonts, visibility, layout and custom widget suggestions.', location: 'Wix Editor > Settings or Design' },
      { name: 'Marketplace listings', description: 'Browse and search listings, categories, filters, location, and listing details.', location: 'Marketplace widget and listing detail widget' },
      { name: 'Seller applications', description: 'Applicants submit business details; admins review, approve, reject, or suspend sellers.', location: 'Add Listing widget; Dashboard > Applications and Sellers' },
      { name: 'Seller listing tools', description: 'Create and manage listings, inventory, images, and seller profile.', location: 'Add Listing widget and seller account' },
      { name: 'Buyer accounts', description: 'Manage favorites, saved searches, notifications, orders, and reviews.', location: 'Marketplace Account widget' },
      { name: 'Cart and checkout', description: 'Cart, discount codes, checkout, order creation, and payment processing.', location: 'Marketplace cart and checkout' },
      { name: 'Order fulfillment', description: 'Sellers can add shipment tracking or mark pickup orders handed over; buyers can confirm receipt.', location: 'Marketplace Account > Orders' },
      { name: 'Returns and order issues', description: 'Buyers can open a request, sellers can refund or decline, and buyers can escalate or withdraw.', location: 'Marketplace Account > Orders; Dashboard > Orders' },
      { name: 'Seller payouts', description: 'Connect Stripe accounts and manage payout readiness.', location: 'Seller account and Dashboard > Payments' },
      { name: 'Promotions and discounts', description: 'Configure paid listing promotions and manage seller discount codes.', location: 'Dashboard > Pricing; seller account' },
      { name: 'Marketplace insights and moderation', description: 'Review performance, reports, categories, applications, sellers, orders, audit activity, and settings.', location: 'Marketplace Dashboard' },
      { name: 'Plans and limits', description: 'Marketplace app plans determine active listing allowances and trial state.', location: 'Dashboard > Pricing' },
      { name: 'Localization and site widgets', description: 'The marketplace includes translated site and dashboard content with configurable widgets and seller profiles.', location: 'Wix Editor and Marketplace Dashboard > Settings' },
    ];
    const topic = typeof request.payload?.topic === 'string' ? request.payload.topic.trim().toLowerCase() : '';
    const relevant = topic ? features.filter((feature) => `${feature.name} ${feature.description} ${feature.location}`.toLowerCase().includes(topic)) : features;
    return { response: { features: relevant.length ? relevant : features } };
  },
});
