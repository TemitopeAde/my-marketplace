import React from 'react';
import type { FC } from 'react';
import classNames from 'classnames';
import { convertA11yKeysToHtmlFormat } from '@wix/react-component-utils';
import WidgetRuntime from '../widget-runtime';
import styles from './marketplace-account-react.module.css';
import type { MarketplaceAccountReactProps } from './marketplace-account-react.props';

const loadWidget = () => import('../../widgets/marketplace-account-widget/marketplace-account-widget.tsx');

const MarketplaceAccountReact: FC<MarketplaceAccountReactProps> = (props) => {
  const { wix, id, className, direction, a11y, heading, browseButton, createButton, cornerRadius, fontSize, padding, gap } = props;
  return (
    <div {...wix?.presetsWrapperProps}>
      <section id={id} dir={direction} {...(a11y && convertA11yKeysToHtmlFormat(a11y))} className={classNames('marketplace-account-react', styles.root, styles.fallbackDirection, className)}>
        <WidgetRuntime tagName="marketplace-account-react-widget-runtime" loadWidget={loadWidget} attributes={{
        'editor-radius': cornerRadius,
        'editor-font-size': fontSize,
        'editor-padding': padding,
        'editor-gap': gap,
        'editor-copy-heading': heading,
        'editor-copy-browse': browseButton,
        'editor-copy-create-listing': createButton
        }} />
      </section>
    </div>
  );
};

export default MarketplaceAccountReact;
