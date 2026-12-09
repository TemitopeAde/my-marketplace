import type { APIRoute } from 'astro';
import { auth } from '@wix/essentials';
import { emailTransmissions } from '@wix/email-transmissions';
import { members } from '@wix/members';
import { IMPORTANT_EMAIL_KINDS, type ImportantEmailInput, type ImportantEmailKind } from '../../lib/important-email';
import { HttpError, cleanText, handleError, json, readJson } from '../../lib/server';

// Send Email Transmission only accepts the app identity (scope SCOPE.DC-PROMOTE.EMAIL-MARKETING).
const elevatedSendEmail = auth.elevate(emailTransmissions.sendEmailTransmission);
// Read Members (SCOPE.DC-MEMBERS.READ-MEMBERS): resolves the seller's contact, which holds their email.
const elevatedGetMember = auth.elevate(members.getMember);

const SENDER_NAME = 'Marketplace team';

const escapeHtml = (value: string) => value
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

function buildEmail(kind: ImportantEmailKind, listingTitle: string, reason: string): { subject: string; heading: string; paragraphs: string[] } {
  const listing = listingTitle || 'Your listing';
  switch (kind) {
    case 'LISTING_APPROVED':
      return { subject: 'Your listing is approved', heading: 'Your listing is live', paragraphs: [`“${listing}” was approved and is now visible to buyers.`] };
    case 'LISTING_REJECTED':
      return {
        subject: 'Your listing needs changes',
        heading: 'Your listing was not approved',
        paragraphs: [`“${listing}” was not approved.`, reason ? `Reason: ${reason}` : 'Update the listing and submit it again.'],
      };
    case 'SELLER_SUSPENDED':
      return {
        subject: 'Your seller account is suspended',
        heading: 'Your seller account is suspended',
        paragraphs: ['Your active listings are hidden and you can’t post new ones for now.', reason ? `Reason: ${reason}` : 'Contact the marketplace team if you think this is a mistake.'],
      };
    case 'SELLER_REINSTATED':
      return { subject: 'Your seller account is active again', heading: 'Welcome back', paragraphs: ['Your seller account was reinstated and your listings are visible again.'] };
    case 'VENDOR_APPROVED':
      return {
        subject: 'Your seller application is approved',
        heading: 'You can start selling',
        paragraphs: ['Your application to sell on the marketplace was approved. You can now post listings.', ...(reason ? [`Message from the marketplace team: ${reason}`] : [])],
      };
    case 'VENDOR_REJECTED':
      return {
        subject: 'Update on your seller application',
        heading: 'Your seller application was not approved',
        paragraphs: [reason ? `Feedback from the marketplace team: ${reason}` : 'Your application to sell on the marketplace was not approved.', 'You can update your application and submit it again.'],
      };
  }
}

function toHtml(heading: string, paragraphs: string[]): string {
  const body = paragraphs.map((text) => `<p style="margin:0 0 12px;line-height:1.5">${escapeHtml(text)}</p>`).join('');
  return `<!DOCTYPE html><html><body style="font-family:Arial,sans-serif;color:#1f2937;padding:24px"><h2 style="margin:0 0 16px">${escapeHtml(heading)}</h2>${body}<p style="margin:24px 0 0;color:#6b7280;font-size:13px">${escapeHtml(SENDER_NAME)}</p></body></html>`;
}

/** Emails a seller about an important change to their listing or account. Dashboard (Wix user) callers only. */
export const POST: APIRoute = async ({ request }) => {
  try {
    // Elevation skips Wix's permission check, so only site collaborators in the dashboard may trigger emails.
    const caller = await auth.getTokenInfo();
    if (!caller.active || caller.subjectType !== 'USER') throw new HttpError(403, 'Only site admins can send seller emails');

    const body = await readJson<ImportantEmailInput>(request);
    const kind = body.kind;
    if (!kind || !(IMPORTANT_EMAIL_KINDS as readonly string[]).includes(kind)) return json({ error: 'Unknown email type' }, 400);
    const memberId = cleanText(body.memberId, 100);
    if (!memberId) return json({ error: 'memberId is required' }, 400);

    const member = await elevatedGetMember(memberId);
    if (!member?.contactId) return json({ error: 'Seller has no contact to email' }, 404);

    const { subject, heading, paragraphs } = buildEmail(kind, cleanText(body.listingTitle, 200), cleanText(body.reason, 500));
    const result = await elevatedSendEmail({
      type: 'TRANSACTIONAL',
      emailSubject: subject,
      emailHtmlContent: toHtml(heading, paragraphs),
      emailTextContent: [heading, ...paragraphs].join('\n\n'),
      senderName: SENDER_NAME,
      toRecipients: [{ contactId: member.contactId }],
      metadata: { kind, memberId },
    });
    return json({ transmissionId: result.emailTransmission?._id, status: result.emailTransmission?.status });
  } catch (error) { return handleError(error); }
};
