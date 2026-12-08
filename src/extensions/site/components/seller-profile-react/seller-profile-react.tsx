import React from 'react';
import type { FC } from 'react';
import classNames from 'classnames';
import { convertA11yKeysToHtmlFormat } from '@wix/react-component-utils';
import WidgetRuntime from '../widget-runtime';
import styles from './seller-profile-react.module.css';
import type { SellerProfileReactProps } from './seller-profile-react.props';

const loadWidget = () => import('../../widgets/seller-profile-widget/seller-profile-widget.tsx');

const SellerProfileReact: FC<SellerProfileReactProps> = (props) => {
  const { id, className, direction, a11y, backButton, listingsHeading, reviewsHeading, accentColor, accentHoverColor, accentTintColor, textColor, mutedColor, backgroundColor, surfaceColor, borderColor, cornerRadius, fontSize, padding, gap, fontFamily } = props;
  return (
    <section id={id} dir={direction} {...(a11y && convertA11yKeysToHtmlFormat(a11y))} className={classNames('seller-profile-react', styles.root, styles.fallbackDirection, className)}>
      <WidgetRuntime tagName="seller-profile-react-widget-runtime" loadWidget={loadWidget} attributes={{
      'editor-accent': accentColor,
      'editor-accent-hover': accentHoverColor,
      'editor-accent-soft': accentTintColor,
      'editor-text': textColor,
      'editor-muted': mutedColor,
      'editor-page': backgroundColor,
      'editor-surface': surfaceColor,
      'editor-border': borderColor,
      'editor-radius': cornerRadius,
      'editor-font-size': fontSize,
      'editor-padding': padding,
      'editor-gap': gap,
      'editor-font-family': fontFamily,
      'editor-copy-back': backButton,
      'editor-copy-listings': listingsHeading,
      'editor-copy-reviews': reviewsHeading
      }} />
    </section>
  );
};

export default SellerProfileReact;
