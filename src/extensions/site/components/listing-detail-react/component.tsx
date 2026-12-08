// This file wires your component with its default props and exports it for use by the extension.
// Please do not modify the structure or logic of this file

import { withDefaults } from '@wix/react-component-utils';
import Component from './listing-detail-react';
import { defaultProps } from './listing-detail-react.props';

const ListingDetailReact = withDefaults(
  Component,
  defaultProps
);

export default ListingDetailReact;
