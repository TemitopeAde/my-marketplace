import React from 'react';
import type { FC } from 'react';
import classNames from 'classnames';
import { convertA11yKeysToHtmlFormat } from '@wix/react-component-utils';
import WidgetRuntime from '../widget-runtime';
import styles from './marketplace-account-react.module.css';
import type { MarketplaceAccountReactProps } from './marketplace-account-react.props';

const loadWidget = () => import('../../widgets/marketplace-account-widget/marketplace-account-widget.tsx');

const MarketplaceAccountReact: FC<MarketplaceAccountReactProps> = (props) => {
  const { id, className, direction, a11y, heading, browseButton, createButton, accentColor, accentHoverColor, accentTintColor, textColor, mutedColor, backgroundColor, surfaceColor, borderColor, cornerRadius, fontSize, padding, gap, fontFamily } = props;
  return (
    <section id={id} dir={direction} {...(a11y && convertA11yKeysToHtmlFormat(a11y))} className={classNames('marketplace-account-react', styles.root, styles.fallbackDirection, className)}>
      <WidgetRuntime tagName="marketplace-account-react-widget-runtime" loadWidget={loadWidget} attributes={{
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
      'editor-copy-heading': heading,
      'editor-copy-browse': browseButton,
      'editor-copy-create-listing': createButton
      }} />
    </section>
  );
};

export default MarketplaceAccountReact;
