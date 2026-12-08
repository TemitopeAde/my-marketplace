import { extensions } from '@wix/astro/builders'

export default extensions.customElement({
  id: '013a9cb5-3ef3-4c13-ae97-aa8b909a0198',
  name: 'Marketplace Account',
  width: {
    defaultWidth: 1000,
    allowStretch: true
  },
  height: {
    defaultHeight: 720
  },
  installation: {
    autoAdd: false
  },
  presets: [
    {
      id: '4796bdca-41f4-40ba-a837-315f0321c6df',
      name: 'default',
      thumbnailUrl: '{{BASE_URL}}/marketplace-account-widget-thumbnail.png',
    },
  ],
  
  tagName: 'marketplace-account-widget',
  element: './extensions/site/widgets/marketplace-account-widget/marketplace-account-widget.tsx',
  settings: './extensions/site/widgets/marketplace-account-widget/marketplace-account-widget.panel.tsx',
});
