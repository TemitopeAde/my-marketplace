import React from 'react';
import type { FC } from 'react';
import classNames from 'classnames';
import { convertA11yKeysToHtmlFormat } from '@wix/react-component-utils';
import WidgetRuntime from '../widget-runtime';
import styles from './add-listing-react.module.css';
import type { AddListingReactProps } from './add-listing-react.props';

const loadWidget = () => import('../../widgets/add-listing-widget/add-listing-widget.tsx');

const AddListingReact: FC<AddListingReactProps> = (props) => {
  const { id, className, direction, a11y, heading, submitButton, cancelButton, accentColor, accentHoverColor, accentTintColor, textColor, mutedColor, backgroundColor, surfaceColor, borderColor, cornerRadius, fontSize, padding, gap, fontFamily } = props;
  return (
    <section id={id} dir={direction} {...(a11y && convertA11yKeysToHtmlFormat(a11y))} className={classNames('add-listing-react', styles.root, styles.fallbackDirection, className)}>
      <WidgetRuntime tagName="add-listing-react-widget-runtime" loadWidget={loadWidget} attributes={{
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
      'editor-copy-submit': submitButton,
      'editor-copy-cancel': cancelButton
      }} />
    </section>
  );
};

export default AddListingReact;
