import { appInstances, embeddedScripts } from '@wix/app-management';
import { auth } from '@wix/essentials';
import { notifyLifecycleEvent } from '../../../../backend/notify-lifecycle-event';
import { recordLifecycleEvent } from '../../../../backend/record-lifecycle-event';
import { runInBackground } from '../../../../backend/run-in-background';

const CART_BUTTON_SCRIPT_ID = 'f9b89e18-36df-4289-b4be-24c16638ae06';

// Wix needs a fast acknowledgement; email and Sheets delivery finish after the response.
export default appInstances.onAppInstanceInstalled((event) => {
  runInBackground('Cart button embedded script', () =>
    auth.elevate(embeddedScripts.embedScript)({ parameters: { enabled: 'true' } }, { componentId: CART_BUTTON_SCRIPT_ID }),
  );
  runInBackground('AppInstalled email', () => notifyLifecycleEvent({
    eventType: 'APP_INSTALLED',
    instanceIdHint: event.metadata?.instanceId,
  }));
  runInBackground('AppInstalled Sheets record', () => recordLifecycleEvent('AppInstalled', event));
});
