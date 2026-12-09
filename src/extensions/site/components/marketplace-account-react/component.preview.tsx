import React from 'react';
import type { ComponentProps, FC } from 'react';
import classNames from 'classnames';
import { convertA11yKeysToHtmlFormat, withDefaults, withFallbackPlaceholder } from '@wix/react-component-utils';
import Component from './marketplace-account-react';
import { defaultProps } from './marketplace-account-react.props';
import { useSiteLocale } from '../../../../lib/i18n/react';
import styles from './marketplace-account-react.module.css';
import { AccountMock } from '../preview-mockups';

/** Editor-only preview: a static mockup in the live design, themed by the component's props. */
const ComponentPreview: FC<ComponentProps<typeof Component>> = (props) => {
  useSiteLocale(); // Re-render in the marketplace language once it loads.
  const { id, className, direction, a11y } = props;
  return (
    <section id={id} dir={direction} {...(a11y && convertA11yKeysToHtmlFormat(a11y))} className={classNames('marketplace-account-react', styles.root, styles.fallbackDirection, className)}>
      <AccountMock {...props} />
    </section>
  );
};

export default withDefaults(withFallbackPlaceholder(ComponentPreview, { rootClassName: 'marketplace-account-react' }), defaultProps);
