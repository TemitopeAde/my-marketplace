import React from 'react';
import type { ComponentProps, FC } from 'react';
import { withDefaults, withFallbackPlaceholder } from '@wix/react-component-utils';
import Component from './add-listing-react';
import { defaultProps } from './add-listing-react.props';
import styles from './add-listing-react.module.css';
import classNames from 'classnames';
import { convertA11yKeysToHtmlFormat } from '@wix/react-component-utils';

const ComponentPreview: FC<ComponentProps<typeof Component>> = (props) => {
  const { id, className, direction, a11y, heading, submitButton, cancelButton } = props;
  return <section id={id} dir={direction} {...(a11y && convertA11yKeysToHtmlFormat(a11y))} className={classNames('add-listing-react', styles.root, styles.fallbackDirection, className)}><div className={styles.preview}><span className={styles.previewText}>{heading}</span><span className={styles.previewText}>{submitButton}</span><span className={styles.previewText}>{cancelButton}</span></div></section>;
};

export default withDefaults(withFallbackPlaceholder(ComponentPreview, { requiredDataFields: ['heading'], rootClassName: 'add-listing-react' }), defaultProps);
