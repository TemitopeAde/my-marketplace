import React from 'react';
import type { FC } from 'react';
import classNames from 'classnames';
import { convertA11yKeysToHtmlFormat } from '@wix/react-component-utils';
import WidgetRuntime from '../widget-runtime';
import styles from './listing-detail-react.module.css';
import type { ListingDetailReactProps } from './listing-detail-react.props';

const loadWidget = () => import('../../widgets/listing-detail-widget/listing-detail-widget.tsx');

const ListingDetailReact: FC<ListingDetailReactProps> = (props) => {
  const { id, className, direction, a11y, backButton, contactButton, saveButton, reportButton, accentColor, accentHoverColor, accentTintColor, textColor, mutedColor, backgroundColor, surfaceColor, borderColor, cornerRadius, fontSize, padding, gap, fontFamily } = props;
  return (
    <section id={id} dir={direction} {...(a11y && convertA11yKeysToHtmlFormat(a11y))} className={classNames('listing-detail-react', styles.root, styles.fallbackDirection, className)}>
      <WidgetRuntime tagName="listing-detail-react-widget-runtime" loadWidget={loadWidget} attributes={{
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
      'editor-copy-contact-seller': contactButton,
      'editor-copy-save': saveButton,
      'editor-copy-report': reportButton
      }} />
    </section>
  );
};

export default ListingDetailReact;
