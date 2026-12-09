import { extensions } from '@wix/astro/builders'
import { LAYOUT } from '@wix/react-component-schema';
import { withEditorElementDefaults } from '@wix/react-component-utils';
import merge from 'deepmerge';
import { editorElement } from './marketplace-react.generated';
import { defaultProps } from './marketplace-react.props';
import componentUrl from './component.tsx?url';
import componentPreviewUrl from './component.preview.tsx?url';

const editorElementWithDefaults = withEditorElementDefaults(
  editorElement,
  defaultProps
);

export default extensions.editorReactComponent({
  id: 'e88fee7e-6105-4270-b2f8-d9f0ec4a83df',
  type: 'my_marketplace.MarketplaceReact',
  displayName: 'Marketplace React',
  description: 'Customizable marketplace browse and search component',
  editorElement: merge(
    editorElementWithDefaults,
    {
      layout: {
        resizeDirection: LAYOUT.RESIZE_DIRECTION.horizontalAndVertical,
        contentResizeDirection: LAYOUT.CONTENT_RESIZE_DIRECTION.vertical,
      },
      presets: {
        default: {
          displayName: 'Marketplace',
          thumbnailUrl: '{{BASE_URL}}/marketplace-react-banner.png',
        },
      },
      // Typed so the Design panel shows the native Wix color and font pickers.
      cssCustomProperties: {
        'marketplace-accent': { displayName: 'Accent color', defaultValue: '#4f46e5', cssPropertyType: 'color' },
        'marketplace-accent-hover': { displayName: 'Accent hover color', defaultValue: '#4338ca', cssPropertyType: 'color' },
        'marketplace-accent-tint': { displayName: 'Accent tint', defaultValue: '#eef2ff', cssPropertyType: 'color' },
        'marketplace-text': { displayName: 'Text color', defaultValue: '#0f172a', cssPropertyType: 'color' },
        'marketplace-muted': { displayName: 'Secondary text color', defaultValue: '#64748b', cssPropertyType: 'color' },
        'marketplace-background': { displayName: 'Background color', defaultValue: '#f8fafc', cssPropertyType: 'color' },
        'marketplace-surface': { displayName: 'Card and field background', defaultValue: '#ffffff', cssPropertyType: 'color' },
        'marketplace-border': { displayName: 'Border color', defaultValue: '#e2e8f0', cssPropertyType: 'color' },
        'marketplace-font': { displayName: 'Font', defaultValue: "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif", cssPropertyType: 'fontFamily' },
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
