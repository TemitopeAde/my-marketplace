import { extensions } from '@wix/astro/builders'
import { LAYOUT } from '@wix/react-component-schema';
import { withEditorElementDefaults } from '@wix/react-component-utils';
import merge from 'deepmerge';
import { editorElement } from './seller-profile-react.generated';
import { defaultProps } from './seller-profile-react.props';
import componentUrl from './component.tsx?url';
import componentPreviewUrl from './component.preview.tsx?url';

const editorElementWithDefaults = withEditorElementDefaults(
  editorElement,
  defaultProps
);

export default extensions.editorReactComponent({
  id: 'b154e5cf-1936-4194-a1dd-1d2f92be7152',
  type: 'my_marketplace.SellerProfileReact',
  displayName: 'Seller Profile React',
  description: 'Customizable seller profile and reviews component',
  editorElement: merge(
    editorElementWithDefaults,
    {
      layout: {
        resizeDirection: LAYOUT.RESIZE_DIRECTION.horizontalAndVertical,
        contentResizeDirection: LAYOUT.CONTENT_RESIZE_DIRECTION.vertical,
      },
      presets: {
        default: {
          displayName: 'Seller profile',
          thumbnailUrl: '{{BASE_URL}}/seller-profile-react-banner.png',
        },
      },
      // Typed so the Design panel shows the native Wix color and font pickers.
      cssCustomProperties: {
        'marketplace-accent': { displayName: 'Accent color', defaultValue: '#4f46e5', cssPropertyType: 'color' },
        'marketplace-accent-hover': { displayName: 'Accent hover color', defaultValue: '#4338ca', cssPropertyType: 'color' },
        'marketplace-accent-tint': { displayName: 'Accent tint', defaultValue: '#eef2ff', cssPropertyType: 'color' },
        'marketplace-text': { displayName: 'Text color', defaultValue: '#0f172a', cssPropertyType: 'color' },
        'marketplace-muted': { displayName: 'Secondary text color', defaultValue: '#64748b', cssPropertyType: 'color' },
        'marketplace-background': { displayName: 'Background color', defaultValue: 'transparent', cssPropertyType: 'color' },
        'marketplace-surface': { displayName: 'Card and field background', defaultValue: '#ffffff', cssPropertyType: 'color' },
        'marketplace-border': { displayName: 'Border color', defaultValue: '#e2e8f0', cssPropertyType: 'color' },
        'marketplace-font': { displayName: 'General font (all text)', defaultValue: "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif", cssPropertyType: 'fontFamily' },
        // Per-element fonts (native Wix font picker). No default: unset groups keep their own
        // size and weight and use the general font family.
        'marketplace-font-title': { displayName: 'Page titles font', cssPropertyType: 'font' },
        'marketplace-font-section': { displayName: 'Section headings font', cssPropertyType: 'font' },
        'marketplace-font-listing': { displayName: 'Listing titles font', cssPropertyType: 'font' },
        'marketplace-font-price': { displayName: 'Prices font', cssPropertyType: 'font' },
        'marketplace-font-button': { displayName: 'Buttons, chips and tabs font', cssPropertyType: 'font' },
        'marketplace-font-input': { displayName: 'Form fields font', cssPropertyType: 'font' },
        'marketplace-font-label': { displayName: 'Labels font', cssPropertyType: 'font' },
      },
    }
  ),
  installation: {
    presets: { large: 'default', small: 'default' },
    initialSize: {
      width: {
        sizingType: LAYOUT.SIZING_TYPE.pixels,
        pixels: 980,
      },
      height: {
        sizingType: LAYOUT.SIZING_TYPE.content,
      },
    },
  },
  resources: {
    client: {
      componentUrl,
    },
    editor: {
      componentUrl: componentPreviewUrl,
    },
  },
});
