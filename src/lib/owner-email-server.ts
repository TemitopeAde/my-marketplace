import { auth } from '@wix/essentials';
import { appInstances } from '@wix/app-management';
import { contacts } from '@wix/crm';
import { emailTransmissions } from '@wix/email-transmissions';
import { serverTranslator } from './server';
import { textDirection } from './i18n/locales';
import { emailMetadataValue } from './email-metadata';

/*
 * Emails the site owner. The owner is a Wix user, not a member, so their address comes from the
 * app instance (permission: Read Site Owner Email) and is resolved to a site contact (Read and
 * Manage Contacts), because email transmissions are addressed to contacts.
 */
const elevatedGetAppInstance = auth.elevate(appInstances.getAppInstance);
const elevatedQueryContacts = auth.elevate(contacts.queryContacts as (query: { filter: Record<string, unknown> }, options?: object) => Promise<{ contacts?: { _id?: string | null }[] }>);
const elevatedCreateContact = auth.elevate(contacts.createContact);
const elevatedSendEmail = auth.elevate(emailTransmissions.sendEmailTransmission);

const escapeHtml = (value: string) => value
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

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
}

/** Emails the site owner, signed in the marketplace language (callers write the content in it too). */
export async function emailSiteOwner(email: OwnerEmail): Promise<void> {
  const [contactId, translator] = await Promise.all([ownerContactId(), serverTranslator()]);
  const dir = textDirection(translator.locale);
  const rows = email.rows.filter(([, value]) => value);
  const table = rows.map(([label, value]) => `<tr><td style="padding-block:6px;padding-inline-end:16px;color:#6b7280;vertical-align:top;white-space:nowrap">${escapeHtml(label)}</td><td style="padding:6px 0;white-space:pre-wrap">${escapeHtml(value)}</td></tr>`).join('');
  const button = email.action ? `<p style="margin:24px 0 0"><a href="${escapeHtml(email.action.url)}" style="display:inline-block;background:#4f46e5;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">${escapeHtml(email.action.label)}</a></p>` : '';
  await elevatedSendEmail({
    type: 'TRANSACTIONAL',
    emailSubject: email.subject,
    emailHtmlContent: `<!DOCTYPE html><html lang="${translator.locale}" dir="${dir}"><body style="font-family:Arial,sans-serif;color:#1f2937;padding:24px"><h2 style="margin:0 0 16px">${escapeHtml(email.heading)}</h2><table style="border-collapse:collapse;font-size:14px">${table}</table>${button}</body></html>`,
    emailTextContent: [email.heading, ...rows.map(([label, value]) => `${label}: ${value}`), email.action ? `${email.action.label}: ${email.action.url}` : ''].filter(Boolean).join('\n'),
    senderName: translator.t('common.marketplace'),
    toRecipients: [{ contactId }],
    metadata: { kind: emailMetadataValue(email.kind) },
  });
}
