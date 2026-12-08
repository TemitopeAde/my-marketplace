import React from 'react';
import type { ComponentProps, FC } from 'react';
import { withDefaults, withFallbackPlaceholder } from '@wix/react-component-utils';
import Component from './marketplace-account-react';
import { defaultProps } from './marketplace-account-react.props';
import styles from './marketplace-account-react.module.css';
import classNames from 'classnames';
import { convertA11yKeysToHtmlFormat } from '@wix/react-component-utils';

const ComponentPreview: FC<ComponentProps<typeof Component>> = (props) => {
  const { id, className, direction, a11y, heading, browseButton, createButton } = props;
  return <section id={id} dir={direction} {...(a11y && convertA11yKeysToHtmlFormat(a11y))} className={classNames('marketplace-account-react', styles.root, styles.fallbackDirection, className)}><div className={styles.preview}><span className={styles.previewText}>{heading}</span><span className={styles.previewText}>{browseButton}</span><span className={styles.previewText}>{createButton}</span></div></section>;
};

export default withDefaults(withFallbackPlaceholder(ComponentPreview, { requiredDataFields: ['heading'], rootClassName: 'marketplace-account-react' }), defaultProps);
