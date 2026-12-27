/** Emails sellers about important updates, in the marketplace language (Wix Email Transmissions). */
import type { members } from '@wix/members';
import type { emailTransmissions } from '@wix/email-transmissions';
import type { Translator } from './i18n/core';
import type { SiteKey } from './i18n/types';
import { textDirection, type Locale } from './i18n/locales';
import { sellerEmailText, type SellerUpdateDetails } from './seller-notifications';
import { HttpError } from './server';
import { emailMetadataValue } from './email-metadata';

/** How to reach Wix as the app: elevated calls in a request, or an app client for one site (webhooks). */
export interface SellerEmailOps {
  getMember: typeof members.getMember;
  sendEmail: typeof emailTransmissions.sendEmailTransmission;
}

const escapeHtml = (value: string) => value
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

function toHtml(locale: Locale, sender: string, heading: string, paragraphs: string[]): string {
  const body = paragraphs.map((text) => `<p style="margin:0 0 12px;line-height:1.5">${escapeHtml(text)}</p>`).join('');
  return `<!DOCTYPE html><html lang="${locale}" dir="${textDirection(locale)}"><body style="font-family:Arial,sans-serif;color:#1f2937;padding:24px"><h2 style="margin:0 0 16px">${escapeHtml(heading)}</h2>${body}<p style="margin:24px 0 0;color:#6b7280;font-size:13px">${escapeHtml(sender)}</p></body></html>`;
}

/** Sends one seller the email for an update. Throws 404 when the member has no contact to email. */
export async function emailSeller(ops: SellerEmailOps, translator: Translator<SiteKey>, memberId: string, details: SellerUpdateDetails) {
  const member = await ops.getMember(memberId);
  if (!member?.contactId) throw new HttpError(404, 'api.sellerNoContact');
  const sender = translator.t('email.sender');
  const { subject, heading, paragraphs } = sellerEmailText(details, translator.t);
  const result = await ops.sendEmail({
    type: 'TRANSACTIONAL',
    emailSubject: subject,
    emailHtmlContent: toHtml(translator.locale, sender, heading, paragraphs),
    emailTextContent: [heading, ...paragraphs].join('\n\n'),
    senderName: sender,
    toRecipients: [{ contactId: member.contactId }],
    metadata: { kind: emailMetadataValue(details.kind), memberId },
  });
  return { transmissionId: result.emailTransmission?._id, status: result.emailTransmission?.status };
}
