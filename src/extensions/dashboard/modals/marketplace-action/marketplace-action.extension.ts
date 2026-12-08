import { extensions } from '@wix/astro/builders'
import config from './marketplace-action.config.ts';

export default extensions.dashboardModal({
  id: '574f66d0-6d60-4a1c-b7bd-4f47ca3c0425',
  title: config.title,
  width: config.width,
  height: config.height,
  component: './extensions/dashboard/modals/marketplace-action/marketplace-action.tsx',
});
