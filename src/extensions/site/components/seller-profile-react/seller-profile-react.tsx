import { displayAttributes } from '../../../../lib/widget-display';
import React from 'react';
import type { FC } from 'react';
import classNames from 'classnames';
import { convertA11yKeysToHtmlFormat } from '@wix/react-component-utils';
import WidgetRuntime from '../widget-runtime';
import styles from './seller-profile-react.module.css';
import type { SellerProfileReactProps } from './seller-profile-react.props';

const loadWidget = () => import('../../widgets/seller-profile-widget/seller-profile-widget.tsx');

const SellerProfileReact: FC<SellerProfileReactProps> = (props) => {
  const { wix, id, className, direction, a11y, backButton, listingsHeading, reviewsHeading, cornerRadius, fontSize, padding, gap } = props;
  return (
    <div {...wix?.presetsWrapperProps}>
      <section id={id} dir={direction} {...(a11y && convertA11yKeysToHtmlFormat(a11y))} className={classNames('seller-profile-react', styles.root, styles.fallbackDirection, className)}>
        <WidgetRuntime tagName="seller-profile-react-widget-runtime" loadWidget={loadWidget} attributes={{
        ...displayAttributes(props),
        'editor-copy-submit-rating': props.submitRating,
        'editor-copy-active-listings': props.activeListings,
        'editor-copy-items-sold': props.itemsSold,
        'editor-copy-member-since': props.memberSince,
        'editor-radius': cornerRadius,
        'editor-font-size': fontSize,
        'editor-padding': padding,
        'editor-gap': gap,
        'editor-copy-back': backButton,
        'editor-copy-listings': listingsHeading,
        'editor-copy-reviews': reviewsHeading
        }} />
      </section>
    </div>
  );
};

export default SellerProfileReact;
