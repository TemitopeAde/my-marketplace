/** Emails sellers about important updates, in the marketplace language (Wix Email Transmissions). */
import type { members } from '@wix/members';
import type { emailTransmissions } from '@wix/email-transmissions';
import type { Translator } from './i18n/core';
import type { SiteKey } from './i18n/types';
import { sellerEmailText, type SellerUpdateDetails } from './seller-notifications';
import { HttpError } from './server';
import { emailMetadataValue } from './email-metadata';
import { renderEmailHtml, renderEmailText, type EmailContent } from './email-layout';
import { emailSite, type GetAppInstance } from './email-site-server';
import { PAGES } from './pages';

/** How to reach Wix as the app: elevated calls in a request, or an app client for one site (webhooks). */
export interface SellerEmailOps {
  getMember: typeof members.getMember;
  sendEmail: typeof emailTransmissions.sendEmailTransmission;
  /** Reads the site's name and URL, for the email's header and button. Without it the email has no button. */
  getAppInstance?: GetAppInstance;
}

/** Sends one seller the email for an update. Throws 404 when the member has no contact to email. */
export async function emailSeller(ops: SellerEmailOps, translator: Translator<SiteKey>, memberId: string, details: SellerUpdateDetails) {
  const member = await ops.getMember(memberId);
  if (!member?.contactId) throw new HttpError(404, 'api.sellerNoContact');
  const { t, locale } = translator;
  const [text, site] = [sellerEmailText(details, t), await emailSite(ops.getAppInstance)];
  const brand = site.name || t('common.marketplace');
  const email: EmailContent = {
    locale, brand, tone: text.tone, heading: text.heading, paragraphs: text.paragraphs, callout: text.callout,
    preheader: text.paragraphs[0],
    action: site.url ? { label: t('email.cta.account'), url: `${site.url}${PAGES.account}?tab=${text.tab}` } : undefined,
    footer: t('email.footer', { site: brand }),
  };
  const result = await ops.sendEmail({
    type: 'TRANSACTIONAL',
    emailSubject: text.subject,
    emailHtmlContent: renderEmailHtml(email),
    emailTextContent: renderEmailText(email),
    senderName: site.name || t('email.sender'),
    toRecipients: [{ contactId: member.contactId }],
    metadata: { kind: emailMetadataValue(details.kind), memberId },
  });
  return { transmissionId: result.emailTransmission?._id, status: result.emailTransmission?.status };
}
