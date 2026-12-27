import { extensions } from '@wix/astro/builders'

export default extensions.embeddedScript({
  id: '1d448946-28fd-4a95-b3c8-5944b4c30643',
  name: 'Offline Banner',
  placement: 'BODY_END',
  scriptType: 'FUNCTIONAL',
  source: './extensions/site/embedded-scripts/offline-banner/offline-banner.html',
});
