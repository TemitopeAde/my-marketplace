import type { APIRoute } from 'astro';
import { auth } from '@wix/essentials';
import { emailTransmissions } from '@wix/email-transmissions';
import { members } from '@wix/members';
import { appInstances } from '@wix/app-management';
import { IMPORTANT_EMAIL_KINDS, type ImportantEmailInput, type ImportantEmailKind } from '../../lib/important-email';
import { HttpError, cleanText, handleError, json, readJson, apiError, serverTranslator } from '../../lib/server';
import { emailSeller } from '../../lib/seller-email-server';

// Send Email Transmission only accepts the app identity (scope SCOPE.DC-PROMOTE.EMAIL-MARKETING).
const elevatedSendEmail = auth.elevate(emailTransmissions.sendEmailTransmission);
// Read Members (SCOPE.DC-MEMBERS.READ-MEMBERS): resolves the seller's contact, which holds their email.
const elevatedGetMember = auth.elevate(members.getMember);
// The site's name and URL for the email's header and button.
const elevatedGetAppInstance = auth.elevate(appInstances.getAppInstance);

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

    const result = await emailSeller({ getMember: elevatedGetMember, sendEmail: elevatedSendEmail, getAppInstance: elevatedGetAppInstance }, await serverTranslator(), memberId,
      { kind: kind as ImportantEmailKind, listingTitle: cleanText(body.listingTitle, 200), reason: cleanText(body.reason, 500) });
    return json(result);
  } catch (error) { return handleError(error); }
};
