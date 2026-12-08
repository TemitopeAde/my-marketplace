import React from 'react';
import type { ComponentProps, FC } from 'react';
import { withDefaults, withFallbackPlaceholder } from '@wix/react-component-utils';
import Component from './seller-profile-react';
import { defaultProps } from './seller-profile-react.props';
import styles from './seller-profile-react.module.css';
import classNames from 'classnames';
import { convertA11yKeysToHtmlFormat } from '@wix/react-component-utils';

const ComponentPreview: FC<ComponentProps<typeof Component>> = (props) => {
  const { id, className, direction, a11y, backButton, listingsHeading, reviewsHeading } = props;
  return <section id={id} dir={direction} {...(a11y && convertA11yKeysToHtmlFormat(a11y))} className={classNames('seller-profile-react', styles.root, styles.fallbackDirection, className)}><div className={styles.preview}><span className={styles.previewText}>{backButton}</span><span className={styles.previewText}>{listingsHeading}</span><span className={styles.previewText}>{reviewsHeading}</span></div></section>;
};

export default withDefaults(withFallbackPlaceholder(ComponentPreview, { requiredDataFields: ['backButton'], rootClassName: 'seller-profile-react' }), defaultProps);
