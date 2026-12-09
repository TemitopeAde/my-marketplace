import React from 'react';
import type { FC } from 'react';
import classNames from 'classnames';
import { convertA11yKeysToHtmlFormat } from '@wix/react-component-utils';
import WidgetRuntime from '../widget-runtime';
import styles from './listing-detail-react.module.css';
import type { ListingDetailReactProps } from './listing-detail-react.props';

const loadWidget = () => import('../../widgets/listing-detail-widget/listing-detail-widget.tsx');

const ListingDetailReact: FC<ListingDetailReactProps> = (props) => {
  const { wix, id, className, direction, a11y, backButton, contactButton, saveButton, reportButton, cornerRadius, fontSize, padding, gap } = props;
  return (
    <div {...wix?.presetsWrapperProps}>
      <section id={id} dir={direction} {...(a11y && convertA11yKeysToHtmlFormat(a11y))} className={classNames('listing-detail-react', styles.root, styles.fallbackDirection, className)}>
        <WidgetRuntime tagName="listing-detail-react-widget-runtime" loadWidget={loadWidget} attributes={{
        'editor-radius': cornerRadius,
        'editor-font-size': fontSize,
        'editor-padding': padding,
        'editor-gap': gap,
        'editor-copy-back': backButton,
        'editor-copy-contact-seller': contactButton,
        'editor-copy-save': saveButton,
        'editor-copy-report': reportButton
        }} />
      </section>
    </div>
  );
};

export default ListingDetailReact;
