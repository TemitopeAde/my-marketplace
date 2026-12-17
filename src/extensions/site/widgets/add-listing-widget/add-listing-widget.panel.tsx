import Panel, { toggles } from '../widget-settings-panel';

export default function WidgetPanel() {
  return <Panel widgetTitle="panel.widget.addListing" sections={[
    { key: 'editor-copy-heading', label: 'panel.copy.formHeading', fallback: '', defaultText: 'sell.heading', info: 'panel.copy.formHeadingInfo' },
    { key: 'editor-copy-submit', label: 'panel.copy.submit', fallback: '', defaultText: 'sell.publish', info: 'panel.copy.submitInfo' },
    { key: 'editor-copy-cancel', label: 'panel.copy.cancel', fallback: '', defaultText: 'common.cancel', info: 'panel.copy.cancelInfo' },
    { key: 'editor-copy-photos-heading', label: 'panel.element.photosHeading', fallback: '', defaultText: 'sell.photos' },
    { key: 'editor-copy-details-heading', label: 'panel.element.detailsHeading', fallback: '', defaultText: 'detail.details' },
    { key: 'editor-copy-location-heading', label: 'panel.element.locationHeading', fallback: '', defaultText: 'sell.locationSection' },
    { key: 'editor-copy-add-photos', label: 'panel.element.addPhotos', fallback: '', defaultText: 'sell.addPhotos' },
    { key: 'editor-copy-use-location', label: 'panel.element.useLocation', fallback: '', defaultText: 'sell.useLocation' },
    { key: 'editor-copy-item-name', label: 'panel.element.itemName', fallback: '', defaultText: 'sell.itemName' },
    { key: 'editor-copy-description-label', label: 'panel.element.descriptionLabel', fallback: '', defaultText: 'sell.description' },
    { key: 'editor-copy-save-changes', label: 'panel.element.saveChanges', fallback: '', defaultText: 'sell.saveChanges' },
    ...toggles('panel.group.visibility',
      'eyebrow', 'heading', 'introduction', 'section-headings', 'hints', 'area',
      'use-location', 'options', 'condition', 'cancel',
    ),
  ]} />;
}
