import { displayAttributes } from '../../../../lib/widget-display';
import React from 'react';
import type { FC } from 'react';
import classNames from 'classnames';
import { convertA11yKeysToHtmlFormat } from '@wix/react-component-utils';
import WidgetRuntime from '../widget-runtime';
import styles from './marketplace-react.module.css';
import type { MarketplaceReactProps } from './marketplace-react.props';

const loadWidget = () => import('../../widgets/marketplace-widget/marketplace-widget.tsx');

const MarketplaceReact: FC<MarketplaceReactProps> = (props) => {
  const { wix, id, className, direction, a11y, heading, searchPlaceholder, createButton, accountButton, cornerRadius, fontSize, padding, gap } = props;
  return (
    <div {...wix?.presetsWrapperProps}>
      <section id={id} dir={direction} {...(a11y && convertA11yKeysToHtmlFormat(a11y))} className={classNames('marketplace-react', styles.root, styles.fallbackDirection, className)}>
        <WidgetRuntime tagName="marketplace-react-widget-runtime" loadWidget={loadWidget} attributes={{
        ...displayAttributes(props),
        'editor-copy-banner-title': props.bannerTitle,
        'editor-copy-eyebrow': props.eyebrow,
        'editor-copy-search-button': props.searchButton,
        'editor-copy-save-search': props.saveSearch,
        'editor-copy-city-placeholder': props.cityPlaceholder,
        'editor-radius': cornerRadius,
        'editor-font-size': fontSize,
        'editor-padding': padding,
        'editor-gap': gap,
        'editor-copy-heading': heading,
        'editor-copy-search-placeholder': searchPlaceholder,
        'editor-copy-create-listing': createButton,
        'editor-copy-account': accountButton
        }} />
      </section>
    </div>
  );
};

export default MarketplaceReact;
