import { displayAttributes } from '../../../../lib/widget-display';
import React from 'react';
import type { FC } from 'react';
import classNames from 'classnames';
import { convertA11yKeysToHtmlFormat } from '@wix/react-component-utils';
import WidgetRuntime from '../widget-runtime';
import styles from './listing-detail-react.module.css';
import type { ListingDetailReactProps } from './listing-detail-react.props';

const loadWidget = () => import('../../widgets/listing-detail-widget/listing-detail-widget.tsx');

const ListingDetailReact: FC<ListingDetailReactProps> = (props) => {
  const { wix, id, className, direction, a11y, backButton, saveButton, reportButton, cornerRadius, fontSize, padding, gap } = props;
  return (
    <div {...wix?.presetsWrapperProps}>
      <section id={id} dir={direction} {...(a11y && convertA11yKeysToHtmlFormat(a11y))} className={classNames('listing-detail-react', styles.root, styles.fallbackDirection, className)}>
        <WidgetRuntime tagName="listing-detail-react-widget-runtime" loadWidget={loadWidget} attributes={{
        ...displayAttributes(props),
        'editor-copy-share-button': props.shareButton,
        'editor-copy-share-heading': props.shareHeading,
        'editor-copy-copy-link': props.copyLink,
        'editor-copy-details-heading': props.detailsHeading,
        'editor-copy-map-heading': props.mapHeading,
        'editor-copy-seller-heading': props.sellerHeading,
        'editor-copy-similar-heading': props.similarHeading,
        'editor-copy-safety': props.safety,
        'editor-copy-report-heading': props.reportHeading,
        'editor-copy-submit-report': props.submitReport,
        'editor-copy-add-to-cart': props.addToCart,
        'editor-copy-view-cart': props.viewCart,
        'editor-radius': cornerRadius,
        'editor-font-size': fontSize,
        'editor-padding': padding,
        'editor-gap': gap,
        'editor-copy-back': backButton,
        'editor-copy-save': saveButton,
        'editor-copy-report': reportButton
        }} />
      </section>
    </div>
  );
};

export default ListingDetailReact;
