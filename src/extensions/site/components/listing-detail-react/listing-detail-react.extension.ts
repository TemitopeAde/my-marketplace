import { marketplaceDesign } from '../marketplace-design';
import { extensions } from '@wix/astro/builders'
import { LAYOUT } from '@wix/react-component-schema';
import { withEditorElementDefaults } from '@wix/react-component-utils';
import merge from 'deepmerge';
import { editorElement } from './listing-detail-react.generated';
import { defaultProps } from './listing-detail-react.props';
import componentUrl from './component.tsx?url';
import componentPreviewUrl from './component.preview.tsx?url';

const editorElementWithDefaults = withEditorElementDefaults(
  editorElement,
  defaultProps
);

export default extensions.editorReactComponent({
  id: 'bfdee721-d0a7-43e8-be55-d23319c71b25',
  type: 'my_marketplace.ListingDetailReact',
  displayName: 'Listing Detail React',
  description: 'Customizable listing detail and seller contact component',
  editorElement: merge(
    editorElementWithDefaults,
    {
      layout: {
        resizeDirection: LAYOUT.RESIZE_DIRECTION.horizontalAndVertical,
        contentResizeDirection: LAYOUT.CONTENT_RESIZE_DIRECTION.vertical,
      },
      presets: {
        default: {
          displayName: 'Listing detail',
          thumbnailUrl: '{{BASE_URL}}/listing-detail-react-banner.png',
        },
      },
      cssCustomProperties: marketplaceDesign
    }
  ),
  installation: {
    autoAdd: false,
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
