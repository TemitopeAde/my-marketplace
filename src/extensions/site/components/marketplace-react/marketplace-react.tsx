import React from 'react';
import type { FC } from 'react';
import classNames from 'classnames';
import { convertA11yKeysToHtmlFormat } from '@wix/react-component-utils';
import WidgetRuntime from '../widget-runtime';
import styles from './marketplace-react.module.css';
import type { MarketplaceReactProps } from './marketplace-react.props';

const loadWidget = () => import('../../widgets/marketplace-widget/marketplace-widget.tsx');

const MarketplaceReact: FC<MarketplaceReactProps> = (props) => {
  const { id, className, direction, a11y, heading, searchPlaceholder, createButton, inboxButton, accountButton, accentColor, accentHoverColor, accentTintColor, textColor, mutedColor, backgroundColor, surfaceColor, borderColor, cornerRadius, fontSize, padding, gap, fontFamily } = props;
  return (
    <section id={id} dir={direction} {...(a11y && convertA11yKeysToHtmlFormat(a11y))} className={classNames('marketplace-react', styles.root, styles.fallbackDirection, className)}>
      <WidgetRuntime tagName="marketplace-react-widget-runtime" loadWidget={loadWidget} attributes={{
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
      'editor-copy-search-placeholder': searchPlaceholder,
      'editor-copy-create-listing': createButton,
      'editor-copy-inbox': inboxButton,
      'editor-copy-account': accountButton
      }} />
    </section>
  );
};

export default MarketplaceReact;
