import { displayAttributes } from '../../../../lib/widget-display';
import React from 'react';
import type { FC } from 'react';
import classNames from 'classnames';
import { convertA11yKeysToHtmlFormat } from '@wix/react-component-utils';
import WidgetRuntime from '../widget-runtime';
import styles from './add-listing-react.module.css';
import type { AddListingReactProps } from './add-listing-react.props';

const loadWidget = () => import('../../widgets/add-listing-widget/add-listing-widget.tsx');

const AddListingReact: FC<AddListingReactProps> = (props) => {
  const { wix, id, className, direction, a11y, heading, submitButton, cancelButton, cornerRadius, fontSize, padding, gap } = props;
  return (
    <div {...wix?.presetsWrapperProps}>
      <section id={id} dir={direction} {...(a11y && convertA11yKeysToHtmlFormat(a11y))} className={classNames('add-listing-react', styles.root, styles.fallbackDirection, className)}>
        <WidgetRuntime tagName="add-listing-react-widget-runtime" loadWidget={loadWidget} attributes={{
        ...displayAttributes(props),
        'editor-copy-photos-heading': props.photosHeading,
        'editor-copy-details-heading': props.detailsHeading,
        'editor-copy-location-heading': props.locationHeading,
        'editor-copy-add-photos': props.addPhotos,
        'editor-copy-use-location': props.useLocation,
        'editor-copy-item-name': props.itemName,
        'editor-copy-description-label': props.descriptionLabel,
        'editor-copy-save-changes': props.saveChanges,
        'editor-radius': cornerRadius,
        'editor-font-size': fontSize,
        'editor-padding': padding,
        'editor-gap': gap,
        'editor-copy-heading': heading,
        'editor-copy-submit': submitButton,
        'editor-copy-cancel': cancelButton
        }} />
      </section>
    </div>
  );
};

export default AddListingReact;
