/**
 * The one layout every marketplace email uses (seller updates and site-owner alerts): a branded
 * header, a white card with a coloured status strip and icon, the message, an optional highlighted
 * note, an optional details table, a call-to-action button and a footer.
 *
 * Email clients ignore most CSS, so the markup is table-based with inline styles only, a 600px
 * maximum width, and a "bulletproof" button that still works in Outlook. Right-to-left languages
 * get `dir="rtl"` and mirrored alignment.
 */
import { textDirection, type Locale } from './i18n/locales';

export type EmailTone = 'success' | 'warning' | 'danger' | 'info';

export interface EmailContent {
  locale: Locale;
  /** The marketplace's name, shown in the header and footer. */
  brand: string;
  /** Hidden text that inbox lists show after the subject. */
  preheader?: string;
  tone: EmailTone;
  heading: string;
  paragraphs: string[];
  /** A reason, feedback or message from the marketplace team, set apart in a shaded box. */
  callout?: string;
  /** Label/value rows shown as a details table. Rows with an empty value are left out. */
  rows?: [string, string][];
  action?: { label: string; url: string };
  /** Why the recipient got this email. */
  footer?: string;
}

const TONES: Record<EmailTone, { color: string; soft: string; glyph: string }> = {
  success: { color: '#15803d', soft: '#dcfce7', glyph: '&#10003;' },
  warning: { color: '#b45309', soft: '#fef3c7', glyph: '!' },
  danger: { color: '#b91c1c', soft: '#fee2e2', glyph: '!' },
  info: { color: '#4338ca', soft: '#e0e7ff', glyph: 'i' },
};

const ACCENT = '#4f46e5';
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif";

const escapeHtml = (value: string) => value
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** Escaped text with line breaks kept. */
const text = (value: string) => escapeHtml(value).replace(/\r?\n/g, '<br>');

/** Only http(s) links go into a button; anything else is dropped. */
const safeUrl = (url: string) => (/^https?:\/\//i.test(url.trim()) ? url.trim() : '');

export function renderEmailHtml(email: EmailContent): string {
  const dir = textDirection(email.locale);
  const start = dir === 'rtl' ? 'right' : 'left';
  const tone = TONES[email.tone];
  const rows = (email.rows ?? []).filter(([, value]) => value?.trim());
  const url = email.action ? safeUrl(email.action.url) : '';

  const paragraphs = email.paragraphs.filter(Boolean).map((paragraph) =>
    `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#374151">${text(paragraph)}</p>`).join('');

  const callout = email.callout?.trim() ? `
            <tr><td style="padding:6px 0 18px">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate">
                <tr><td style="padding:14px 16px;background:#f9fafb;border-${start}:4px solid ${tone.color};border-radius:6px;font-size:14px;line-height:1.6;color:#1f2937">${text(email.callout.trim())}</td></tr>
              </table>
            </td></tr>` : '';

  const table = rows.length ? `
            <tr><td style="padding:6px 0 18px">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;border:1px solid #e5e7eb;border-radius:8px">
                ${rows.map(([label, value], index) => `<tr>
                  <td valign="top" style="padding:11px 16px;${index ? 'border-top:1px solid #e5e7eb;' : ''}width:34%;font-size:13px;line-height:1.5;color:#6b7280;text-align:${start}">${escapeHtml(label)}</td>
                  <td valign="top" style="padding:11px 16px;${index ? 'border-top:1px solid #e5e7eb;' : ''}font-size:14px;line-height:1.5;color:#111827;font-weight:600;text-align:${start}">${text(value.trim())}</td>
                </tr>`).join('')}
              </table>
            </td></tr>` : '';

  const button = email.action && url ? `
            <tr><td style="padding:10px 0 4px">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="${start}">
                <tr><td align="center" bgcolor="${ACCENT}" style="border-radius:8px;background:${ACCENT}">
                  <a href="${escapeHtml(url)}" target="_blank" style="display:inline-block;padding:13px 26px;font-family:${FONT};font-size:15px;font-weight:600;line-height:1;color:#ffffff;text-decoration:none;border-radius:8px">${escapeHtml(email.action.label)}</a>
                </td></tr>
              </table>
            </td></tr>
            <tr><td style="padding:14px 0 0;font-size:12px;line-height:1.5;color:#9ca3af;word-break:break-all">${escapeHtml(url)}</td></tr>` : '';

  return `<!DOCTYPE html>
<html lang="${email.locale}" dir="${dir}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="color-scheme" content="light">
  <meta name="supported-color-schemes" content="light">
  <title>${escapeHtml(email.heading)}</title>
</head>
<body style="margin:0;padding:0;background:#f3f4f6;-webkit-text-size-adjust:100%">
  ${email.preheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">${escapeHtml(email.preheader)}&#8203;&nbsp;&#8203;&nbsp;&#8203;&nbsp;</div>` : ''}
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f3f4f6">
    <tr><td align="center" style="padding:32px 16px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;font-family:${FONT};text-align:${start}" dir="${dir}">
        <tr><td style="padding:0 4px 18px;font-size:16px;font-weight:700;letter-spacing:-0.01em;color:#111827">
          <span style="display:inline-block;width:10px;height:10px;margin-${dir === 'rtl' ? 'left' : 'right'}:8px;border-radius:3px;background:${ACCENT};vertical-align:middle"></span><span style="vertical-align:middle">${escapeHtml(email.brand)}</span>
        </td></tr>
        <tr><td style="background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
            <tr><td height="4" style="height:4px;line-height:4px;font-size:0;background:${tone.color}">&nbsp;</td></tr>
            <tr><td style="padding:32px 36px 30px">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr><td style="padding:0 0 18px">
                  <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
                    <td width="40" height="40" align="center" valign="middle" style="width:40px;height:40px;border-radius:20px;background:${tone.soft};color:${tone.color};font-size:20px;font-weight:700;line-height:40px">${tone.glyph}</td>
                  </tr></table>
                </td></tr>
                <tr><td style="padding:0 0 14px;font-size:22px;line-height:1.3;font-weight:700;letter-spacing:-0.01em;color:#111827">${escapeHtml(email.heading)}</td></tr>
                <tr><td>${paragraphs}</td></tr>${callout}${table}${button}
              </table>
            </td></tr>
          </table>
        </td></tr>
        <tr><td style="padding:22px 4px 0;font-size:12px;line-height:1.6;color:#6b7280">
          ${email.footer ? `${escapeHtml(email.footer)}<br>` : ''}<span style="color:#9ca3af">&copy; ${new Date().getFullYear()} ${escapeHtml(email.brand)}</span>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

/** The plain-text part, for clients that don't show HTML. */
export function renderEmailText(email: EmailContent): string {
  const rows = (email.rows ?? []).filter(([, value]) => value?.trim());
  return [
    email.heading,
    ...email.paragraphs.filter(Boolean),
    email.callout?.trim() ?? '',
    rows.map(([label, value]) => `${label}: ${value.trim()}`).join('\n'),
    email.action && safeUrl(email.action.url) ? `${email.action.label}: ${safeUrl(email.action.url)}` : '',
    ['—', email.footer ?? '', email.brand].filter(Boolean).join('\n'),
  ].filter(Boolean).join('\n\n');
}
