import React from 'react';
import type { ComponentProps, FC } from 'react';
import { withDefaults, withFallbackPlaceholder } from '@wix/react-component-utils';
import Component from './listing-detail-react';
import { defaultProps } from './listing-detail-react.props';
import styles from './listing-detail-react.module.css';
import classNames from 'classnames';
import { convertA11yKeysToHtmlFormat } from '@wix/react-component-utils';

const ComponentPreview: FC<ComponentProps<typeof Component>> = (props) => {
  const { id, className, direction, a11y, backButton, contactButton, saveButton, reportButton } = props;
  return <section id={id} dir={direction} {...(a11y && convertA11yKeysToHtmlFormat(a11y))} className={classNames('listing-detail-react', styles.root, styles.fallbackDirection, className)}><div className={styles.preview}><span className={styles.previewText}>{backButton}</span><span className={styles.previewText}>{contactButton}</span><span className={styles.previewText}>{saveButton}</span><span className={styles.previewText}>{reportButton}</span></div></section>;
};

export default withDefaults(withFallbackPlaceholder(ComponentPreview, { requiredDataFields: ['backButton'], rootClassName: 'listing-detail-react' }), defaultProps);
