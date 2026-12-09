import { auth } from '@wix/essentials';
import { activations } from '@wix/automations';
import { members } from '@wix/members';
import { PAGES } from './pages';
import { serverTranslator } from './server';

/**
 * Key of the "New marketplace message" automation trigger configured in the app dashboard.
 * Site owners attach actions to it in Wix Automations: send an email, a push notification
 * to the Wix member app, an SMS, and so on.
 */
export const NEW_MESSAGE_TRIGGER_KEY = 'marketplace_new_message';

const elevatedReportEvent = auth.elevate(activations.reportEvent);
const elevatedGetMember = auth.elevate(members.getMember);

/** Only links back to a real https site; anything else is dropped from the alert. */
export function safeSiteUrl(origin: string | null): string {
  try {
    const url = new URL(origin ?? '');
    return url.protocol === 'https:' ? url.origin : '';
  } catch { return ''; }
}

interface NewMessageAlert {
  conversation: { _id: string; listingTitle?: string; buyerId?: string; buyerName?: string; sellerName?: string };
  messageId: string; recipientId: string; senderName: string; text: string; siteUrl: string;
}

/** Reports the new-message trigger for the recipient's contact so the site's automations can alert them. */
export async function notifyNewMessage(alert: NewMessageAlert): Promise<void> {
  const member = await elevatedGetMember(alert.recipientId);
  if (!member.contactId) return;
  const recipientName = alert.recipientId === alert.conversation.buyerId ? alert.conversation.buyerName : alert.conversation.sellerName;
  const { t } = await serverTranslator();
  await elevatedReportEvent(NEW_MESSAGE_TRIGGER_KEY, {
    externalEntityId: alert.conversation._id,
    idempotency: { key: alert.messageId },
    payload: {
      contactId: member.contactId,
      recipientName: recipientName ?? '',
      senderName: alert.senderName,
      listingTitle: alert.conversation.listingTitle ?? t('notification.yourListingLower'),
      messagePreview: alert.text.slice(0, 140),
      conversationUrl: alert.siteUrl ? `${alert.siteUrl}${PAGES.account}?tab=inbox&c=${encodeURIComponent(alert.conversation._id)}` : '',
    },
  });
}
