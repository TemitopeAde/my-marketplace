import { extensions } from '@wix/astro/builders'

export default extensions.customElement({
  id: '333f496e-fc33-4c9c-b1b6-b5a5ab9076d4',
  name: 'Add Listing Widget',
  width: {
    defaultWidth: 720,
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
      id: '1479f7fb-6e0b-4422-a87b-85c459afd957',
      name: 'default',
      thumbnailUrl: '{{BASE_URL}}/add-listing-widget-thumbnail.png',
    },
  ],
  
  tagName: 'add-listing-widget',
  element: './extensions/site/widgets/add-listing-widget/add-listing-widget.tsx',
  settings: './extensions/site/widgets/add-listing-widget/add-listing-widget.panel.tsx',
});
