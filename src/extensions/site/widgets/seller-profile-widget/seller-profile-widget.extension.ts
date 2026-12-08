import { extensions } from '@wix/astro/builders'

export default extensions.customElement({
  id: '1a37d09d-1eff-435c-b437-012b27eaf959',
  name: 'Marketplace Seller Profile',
  width: {
    defaultWidth: 1000,
    allowStretch: true
  },
  height: {
    defaultHeight: 900
  },
  installation: {
    autoAdd: false
  },
  presets: [
    {
      id: '4fea76b8-ab47-4810-9c9a-48c42593f56b',
      name: 'default',
      thumbnailUrl: '{{BASE_URL}}/seller-profile-widget-thumbnail.png',
    },
  ],
  
  tagName: 'seller-profile-widget',
  element: './extensions/site/widgets/seller-profile-widget/seller-profile-widget.tsx',
  settings: './extensions/site/widgets/seller-profile-widget/seller-profile-widget.panel.tsx',
});
