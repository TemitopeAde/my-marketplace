import type { APIRoute } from 'astro';
import { auth } from '@wix/essentials';
import { emailTransmissions } from '@wix/email-transmissions';
import { members } from '@wix/members';
import { IMPORTANT_EMAIL_KINDS, type ImportantEmailInput, type ImportantEmailKind } from '../../lib/important-email';
import { HttpError, cleanText, handleError, json, readJson, apiError, serverTranslator } from '../../lib/server';
import { sellerEmailText } from '../../lib/seller-notifications';
import { textDirection, type Locale } from '../../lib/i18n/locales';

// Send Email Transmission only accepts the app identity (scope SCOPE.DC-PROMOTE.EMAIL-MARKETING).
const elevatedSendEmail = auth.elevate(emailTransmissions.sendEmailTransmission);
// Read Members (SCOPE.DC-MEMBERS.READ-MEMBERS): resolves the seller's contact, which holds their email.
const elevatedGetMember = auth.elevate(members.getMember);

const escapeHtml = (value: string) => value
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

function toHtml(locale: Locale, sender: string, heading: string, paragraphs: string[]): string {
  const body = paragraphs.map((text) => `<p style="margin:0 0 12px;line-height:1.5">${escapeHtml(text)}</p>`).join('');
  return `<!DOCTYPE html><html lang="${locale}" dir="${textDirection(locale)}"><body style="font-family:Arial,sans-serif;color:#1f2937;padding:24px"><h2 style="margin:0 0 16px">${escapeHtml(heading)}</h2>${body}<p style="margin:24px 0 0;color:#6b7280;font-size:13px">${escapeHtml(sender)}</p></body></html>`;
}

/** Emails a seller about an important change to their listing or account, in the marketplace language. Dashboard (Wix user) callers only. */
export const POST: APIRoute = async ({ request }) => {
  try {
    // Elevation skips Wix's permission check, so only site collaborators in the dashboard may trigger emails.
    const caller = await auth.getTokenInfo();
    if (!caller.active || caller.subjectType !== 'USER') throw new HttpError(403, 'api.adminsOnlyEmail');

    const body = await readJson<ImportantEmailInput>(request);
    const kind = body.kind;
    if (!kind || !(IMPORTANT_EMAIL_KINDS as readonly string[]).includes(kind)) return apiError(400, 'api.unknownEmailType');
    const memberId = cleanText(body.memberId, 100);
    if (!memberId) return apiError(400, 'api.memberRequired');

    const member = await elevatedGetMember(memberId);
    if (!member?.contactId) return apiError(404, 'api.sellerNoContact');

    const translator = await serverTranslator(), sender = translator.t('email.sender');
    const { subject, heading, paragraphs } = sellerEmailText({ kind: kind as ImportantEmailKind, listingTitle: cleanText(body.listingTitle, 200), reason: cleanText(body.reason, 500) }, translator.t);
    const result = await elevatedSendEmail({
      type: 'TRANSACTIONAL',
      emailSubject: subject,
      emailHtmlContent: toHtml(translator.locale, sender, heading, paragraphs),
      emailTextContent: [heading, ...paragraphs].join('\n\n'),
      senderName: sender,
      toRecipients: [{ contactId: member.contactId }],
      metadata: { kind, memberId },
    });
    return json({ transmissionId: result.emailTransmission?._id, status: result.emailTransmission?.status });
  } catch (error) { return handleError(error); }
};
