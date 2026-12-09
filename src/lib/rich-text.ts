/**
 * Listing descriptions are written in a small WYSIWYG editor and stored as HTML.
 * Only formatting tags without attributes survive sanitizing, so stored HTML can't carry
 * scripts, event handlers, styles or links. Works without a DOM (server and browser).
 */
const ALLOWED_TAGS = new Set(['p', 'div', 'br', 'b', 'strong', 'i', 'em', 'u', 's', 'ul', 'ol', 'li']);
const DROPPED_WITH_CONTENT = /<(script|style|iframe|object|embed|template|noscript|textarea|title)\b[\s\S]*?<\/\1\s*>/gi;

const escapeText = (text: string) =>
  text.replace(/&(?!(?:#\d+|#x[0-9a-f]+|[a-z][a-z0-9]*);)/gi, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Keeps allowed formatting tags (stripped of attributes) and escapes everything else. */
export function sanitizeRichText(input: unknown): string {
  if (typeof input !== 'string') return '';
  const source = input.replace(/<!--[\s\S]*?-->/g, '').replace(DROPPED_WITH_CONTENT, '');
  let output = '', last = 0;
  for (const match of source.matchAll(/<[^>]*>/g)) {
    output += escapeText(source.slice(last, match.index));
    last = (match.index ?? 0) + match[0].length;
    const tag = /^<\s*(\/?)\s*([a-z][a-z0-9]*)/i.exec(match[0]);
    const name = tag?.[2].toLowerCase();
    if (!tag || !name || !ALLOWED_TAGS.has(name)) continue;
    output += name === 'br' ? (tag[1] ? '' : '<br>') : `<${tag[1]}${name}>`;
  }
  output += escapeText(source.slice(last));
  return output.replace(/^(?:\s|&nbsp;|<br>)+|(?:\s|&nbsp;|<br>)+$/g, '').trim();
}

const ENTITIES: Record<string, string> = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/** The description's text without markup, e.g. for length checks and previews. */
export function richTextToPlain(html: unknown): string {
  if (typeof html !== 'string') return '';
  return html
    .replace(/<br\s*\/?>|<\/(?:p|div|li)>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (entity, code: string) => {
      if (code[0] !== '#') return ENTITIES[code.toLowerCase()] ?? entity;
      const point = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      try { return String.fromCodePoint(point); } catch { return entity; }
    })
    .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

const hasMarkup = (value: string) => /<\/?[a-z][a-z0-9]*\b[^>]*>/i.test(value);

/**
 * Safe HTML for showing a description. Descriptions written before the rich editor are plain text:
 * they are escaped and keep their line breaks.
 */
export function richTextToHtml(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) return '';
  if (hasMarkup(value)) return sanitizeRichText(value);
  return escapeText(value.trim()).replace(/"/g, '&quot;').replace(/\r?\n/g, '<br>');
}

/** Editor content for a stored description, converting older plain-text descriptions. */
export const richTextForEditor = richTextToHtml;
