import React from 'react';
import type { ComponentProps, FC } from 'react';
import { withDefaults, withFallbackPlaceholder } from '@wix/react-component-utils';
import Component from './marketplace-react';
import { defaultProps } from './marketplace-react.props';
import styles from './marketplace-react.module.css';
import classNames from 'classnames';
import { convertA11yKeysToHtmlFormat } from '@wix/react-component-utils';

const ComponentPreview: FC<ComponentProps<typeof Component>> = (props) => {
  const { id, className, direction, a11y, heading, searchPlaceholder, createButton, inboxButton, accountButton } = props;
  return <section id={id} dir={direction} {...(a11y && convertA11yKeysToHtmlFormat(a11y))} className={classNames('marketplace-react', styles.root, styles.fallbackDirection, className)}><div className={styles.preview}><span className={styles.previewText}>{heading}</span><span className={styles.previewText}>{searchPlaceholder}</span><span className={styles.previewText}>{createButton}</span><span className={styles.previewText}>{inboxButton}</span><span className={styles.previewText}>{accountButton}</span></div></section>;
};

export default withDefaults(withFallbackPlaceholder(ComponentPreview, { requiredDataFields: ['heading'], rootClassName: 'marketplace-react' }), defaultProps);
