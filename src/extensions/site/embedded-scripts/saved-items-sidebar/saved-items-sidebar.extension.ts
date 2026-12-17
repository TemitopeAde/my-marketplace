import { extensions } from '@wix/astro/builders'

export default extensions.embeddedScript({
  id: 'e3788192-b9b4-47fd-b198-abf9ebaf62fa',
  name: 'Saved Items Sidebar',
  placement: 'BODY_END',
  scriptType: 'FUNCTIONAL',
  source: './extensions/site/embedded-scripts/saved-items-sidebar/saved-items-sidebar.html',
});
