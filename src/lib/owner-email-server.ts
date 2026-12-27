import { auth } from '@wix/essentials';
import { appInstances } from '@wix/app-management';
import { contacts } from '@wix/crm';
import { emailTransmissions } from '@wix/email-transmissions';
import { serverTranslator } from './server';
import { emailMetadataValue } from './email-metadata';
import { renderEmailHtml, renderEmailText, type EmailContent, type EmailTone } from './email-layout';
import { emailSite } from './email-site-server';

/*
 * Emails the site owner. The owner is a Wix user, not a member, so their address comes from the
 * app instance (permission: Read Site Owner Email) and is resolved to a site contact (Read and
 * Manage Contacts), because email transmissions are addressed to contacts.
 */
const elevatedGetAppInstance = auth.elevate(appInstances.getAppInstance);
const elevatedQueryContacts = auth.elevate(contacts.queryContacts as (query: { filter: Record<string, unknown> }, options?: object) => Promise<{ contacts?: { _id?: string | null }[] }>);
const elevatedCreateContact = auth.elevate(contacts.createContact);
const elevatedSendEmail = auth.elevate(emailTransmissions.sendEmailTransmission);

async function ownerContactId(): Promise<string> {
  const { site } = await elevatedGetAppInstance();
  const email = site?.ownerInfo?.email?.trim().toLowerCase();
  if (!email) throw new Error('Site owner email is unavailable (needs the Read Site Owner Email permission)');
  const found = await elevatedQueryContacts({ filter: { 'primaryInfo.email': email } }, {});
  const existing = found.contacts?.[0]?._id;
  if (existing) return existing;
  const created = await elevatedCreateContact({ emails: { items: [{ email, tag: 'MAIN' }] } }, { allowDuplicates: false });
  if (!created.contact?._id) throw new Error('Unable to create a contact for the site owner');
  return created.contact._id;
}

export interface OwnerEmail {
  subject: string; heading: string;
  /** Label/value rows shown as a table. */
  rows: [string, string][];
  action?: { label: string; url: string };
  kind: string;
  /** Defaults to `info`; use `warning` for something the owner must act on. */
  tone?: EmailTone;
  /** A short summary line above the details. */
  intro?: string;
}

/** Emails the site owner, signed in the marketplace language (callers write the content in it too). */
export async function emailSiteOwner(email: OwnerEmail): Promise<void> {
  const [contactId, translator] = await Promise.all([ownerContactId(), serverTranslator()]);
  const site = await emailSite(elevatedGetAppInstance);
  const brand = site.name || translator.t('common.marketplace');
  const content: EmailContent = {
    locale: translator.locale, brand, tone: email.tone ?? 'info', heading: email.heading,
    paragraphs: email.intro ? [email.intro] : [], rows: email.rows, action: email.action,
    preheader: email.intro ?? email.heading,
    footer: translator.t('ownerEmail.footer', { site: brand }),
  };
  await elevatedSendEmail({
    type: 'TRANSACTIONAL',
    emailSubject: email.subject,
    emailHtmlContent: renderEmailHtml(content),
    emailTextContent: renderEmailText(content),
    senderName: brand,
    toRecipients: [{ contactId }],
    metadata: { kind: emailMetadataValue(email.kind) },
  });
}
