import { extensions } from '@wix/astro/builders'

export default extensions.embeddedScript({
  id: 'f9b89e18-36df-4289-b4be-24c16638ae06',
  name: 'Cart Button',
  placement: 'BODY_END',
  scriptType: 'FUNCTIONAL',
  source: './extensions/site/embedded-scripts/cart-button/cart-button.html',
});
