import { extensions } from '@wix/astro/builders'

export default extensions.sitePlugin({
  id: '3d19ad88-f2e8-42c9-8756-17696ac7119c',
  name: 'Marketplace Stripe Checkout',
  marketData: {
    name: 'Marketplace Stripe Checkout',
    description: 'Shows the marketplace cart total in the Side Cart, with a button that pays for it on Stripe Checkout.',
    logoUrl: '{{BASE_URL}}/marketplace-checkout-plugin-logo.svg',
  },
  // Below the Side Cart's own checkout buttons; above them if that slot is taken.
  placements: [{
    appDefinitionId: '1380b703-ce81-ff05-f115-39571d94dfcd',
    widgetId: '49dbb2d9-d9e5-4605-a147-e926605bf164',
    slotId: 'side-cart:footer:actions:after-1',
  }, {
    appDefinitionId: '1380b703-ce81-ff05-f115-39571d94dfcd',
    widgetId: '49dbb2d9-d9e5-4605-a147-e926605bf164',
    slotId: 'side-cart:footer:actions:before-1',
  }],
  installation: { autoAdd: true },
  tagName: 'marketplace-checkout-plugin',
  element: './extensions/site/plugins/marketplace-checkout-plugin/marketplace-checkout-plugin.tsx',
  settings: './extensions/site/plugins/marketplace-checkout-plugin/marketplace-checkout-plugin.panel.tsx',
});
