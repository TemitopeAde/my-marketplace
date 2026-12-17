import { displayKeys, hiddenSections } from './widget-display';
import { applyLanguageTo } from './i18n';

export type EditorFont = { font: string; textDecoration?: string };

/**
 * Reads the `editor-font-family` value. The panel stores the Wix font picker result as
 * JSON (`{ font, textDecoration }`); older values and Editor React components pass a plain
 * CSS font-family string, which is still accepted.
 */
export function parseEditorFont(raw: string | null | undefined): EditorFont | null {
  const value = raw?.trim();
  if (!value) return null;
  if (value.startsWith('{')) {
    try {
      const parsed = JSON.parse(value) as Partial<EditorFont>;
      return typeof parsed.font === 'string' && parsed.font.trim()
        ? { font: parsed.font, textDecoration: parsed.textDecoration ?? '' }
        : null;
    } catch {
      return null;
    }
  }
  return { font: value, textDecoration: '' };
}

/** The picker's `font` may be a full CSS shorthand ("font:normal normal 700 16px/1.4em lato,sans-serif;"). */
function normalizeFont(font: string) {
  return font.trim().replace(/^font\s*:\s*/i, '').replace(/;\s*$/, '').trim();
}

/** True when the value carries a size (so it is a `font` shorthand, not just a family list). */
function isFontShorthand(font: string) {
  return /\d(px|em|rem|pt|%)/i.test(font.split(',')[0]);
}

/** Short human label for the panel, e.g. "lato, 700". */
export function describeEditorFont(font: EditorFont | null) {
  if (!font) return '';
  const value = normalizeFont(font.font);
  if (!isFontShorthand(value)) return value.split(',')[0].replace(/["']/g, '').trim();
  const sizeIndex = value.search(/\S*\d(px|em|rem|pt|%)\S*\s/i);
  const family = (sizeIndex >= 0 ? value.slice(sizeIndex).replace(/^\S+\s+/, '') : value).split(',')[0].replace(/["']/g, '').trim();
  const weight = value.slice(0, Math.max(sizeIndex, 0)).match(/\b(bold|[1-9]00)\b/i)?.[1];
  return weight && weight !== '400' ? `${family}, ${weight}` : family;
}

/** The family list at the end of a `font` shorthand, or the whole value when it is only a family. */
function fontFamilyOf(value: string) {
  if (!isFontShorthand(value)) return value;
  const sizeIndex = value.search(/\S*\d(px|em|rem|pt|%)\S*\s/i);
  return sizeIndex >= 0 ? value.slice(sizeIndex).replace(/^\S+\s+/, '').trim() : value;
}

/**
 * General font: applied whole (size, weight, style, decoration) to body text, and its family
 * becomes the fallback (--mp-font) for every element group that has no font of its own.
 */
function applyEditorFont(root: HTMLElement, raw: string | null) {
  const font = parseEditorFont(raw);
  root.style.removeProperty('font');
  root.style.removeProperty('text-decoration');
  root.style.removeProperty('--mp-font');
  if (!font) return;
  const value = normalizeFont(font.font);
  if (isFontShorthand(value)) root.style.font = value;
  else root.style.fontFamily = value;
  root.style.setProperty('--mp-font', fontFamilyOf(value));
  if (font.textDecoration) root.style.textDecoration = font.textDecoration;
}

/**
 * Per-element fonts. Each group's CSS reads `font: var(--mp-font-<key>, <its default>)`, so a
 * picked font (a `font` shorthand from the Wix font picker) replaces the group's family, size,
 * weight, style and line height, and an unset group keeps its default with the general family.
 */
export const FONT_GROUPS = [
  { key: 'title', label: 'panel.font.title' },
  { key: 'section', label: 'panel.font.section' },
  { key: 'listing', label: 'panel.font.listing' },
  { key: 'price', label: 'panel.font.price' },
  { key: 'button', label: 'panel.font.button' },
  { key: 'input', label: 'panel.font.input' },
  { key: 'label', label: 'panel.font.label' },
] as const;

function applyElementFonts(host: HTMLElement, root: HTMLElement) {
  for (const { key } of FONT_GROUPS) {
    const variable = `--mp-font-${key}`;
    const font = parseEditorFont(host.getAttribute(`editor-font-${key}`));
    const value = font && normalizeFont(font.font);
    // The `font` shorthand needs a size and family; anything else leaves the group's default.
    if (value && isFontShorthand(value)) root.style.setProperty(variable, value);
    else root.style.removeProperty(variable);
  }
}

/**
 * A color from the Wix color picker, ready for a CSS custom property, or null. The picker returns any
 * CSS color: hex (with or without alpha), rgb()/rgba() when opacity changes, or a theme color reference.
 */
export function editorColor(raw: string | null | undefined): string | null {
  const value = raw?.trim();
  if (!value || value.length > 200 || /[;{}<>]/.test(value)) return null;
  // Classic theme colors come as "color_11"; sites expose them as --color_11 (an "r,g,b" triplet).
  if (/^color_\d+$/.test(value)) return `rgb(var(--${value}))`;
  if (typeof CSS !== 'undefined' && typeof CSS.supports === 'function') return CSS.supports('color', value) ? value : null;
  return /^(#[\da-f]{3,8}|rgba?\([^)]*\)|hsla?\([^)]*\)|var\(--[\w-]+\)|transparent)$/i.test(value) ? value : null;
}

/** Applies settings authored in the Wix widget panel to a widget's shared UI root. */
const COLOR_PROPERTIES: Record<string, string | string[]> = {
  'editor-accent': '--mp-accent',
  'editor-accent-hover': '--mp-accent-hover',
  'editor-accent-soft': '--mp-accent-soft',
  'editor-text': '--mp-text',
  'editor-muted': '--mp-muted',
  // The widget background paints the main container (transparent by default) and, when a
  // color is chosen, also tints inner panels that sit on the page color.
  'editor-page': ['--mp-root-bg', '--mp-page'],
  'editor-surface': '--mp-surface',
  'editor-border': '--mp-border',
};

const originalText = new WeakMap<HTMLElement, string>();

export function applyWidgetEditorSettings(host: HTMLElement) {
  const root = host.querySelector<HTMLElement>('[data-widget-root]');
  if (!root) return;
  applyLanguageTo(root);

  for (const [attribute, variables] of Object.entries(COLOR_PROPERTIES)) {
    const value = editorColor(host.getAttribute(attribute));
    for (const variable of ([] as string[]).concat(variables)) {
      // Removing it when cleared lets the theme default (or transparent background) apply again.
      if (value) root.style.setProperty(variable, value);
      else root.style.removeProperty(variable);
    }
  }

  for (const property of ['--mp-radius', '--mp-gap', 'padding', 'font-size']) root.style.removeProperty(property);
  const radius = Number(host.getAttribute('editor-radius') ?? NaN);
  if (Number.isFinite(radius) && radius >= 0 && radius <= 32) root.style.setProperty('--mp-radius', `${radius}px`);
  applyEditorFont(root, host.getAttribute('editor-font-family'));
  applyElementFonts(host, root);
  const fontSize = Number(host.getAttribute('editor-font-size') ?? NaN);
  if (Number.isFinite(fontSize) && fontSize >= 12 && fontSize <= 24) root.style.fontSize = `${fontSize}px`;
  const padding = Number(host.getAttribute('editor-padding') ?? NaN);
  if (Number.isFinite(padding) && padding >= 0 && padding <= 48) root.style.padding = `${padding}px`;
  const gap = Number(host.getAttribute('editor-gap') ?? NaN);
  if (Number.isFinite(gap) && gap >= 4 && gap <= 40) root.style.setProperty('--mp-gap', `${gap}px`);

  // Keep application state (e.g. hidden until data arrives) independent of editor visibility.
  root.dataset.editorHidden = hiddenSections((name) => host.getAttribute(name));

  for (const element of root.querySelectorAll<HTMLElement>('[data-editor-text]')) {
    const value = customCopy(host, 'editor-copy-' + element.dataset.editorText);
    if (value && !originalText.has(element)) originalText.set(element, element.textContent ?? '');
    if (value) element.textContent = value;
    else if (originalText.has(element)) {
      element.textContent = originalText.get(element) ?? '';
      originalText.delete(element);
    }
  }
  for (const input of root.querySelectorAll<HTMLInputElement>('[data-editor-placeholder]')) {
    input.dataset.originalPlaceholder ??= input.placeholder;
    input.placeholder = customCopy(host, 'editor-copy-' + input.dataset.editorPlaceholder + '-placeholder') || input.dataset.originalPlaceholder;
  }
}

/**
 * The English texts that earlier versions saved as panel and component defaults. They are treated
 * as "not customised", so the widget shows its text in the marketplace language instead.
 */
const LEGACY_DEFAULT_COPY = new Set([
  'Today’s picks', "Today's picks", 'Search for anything', 'Create listing', 'Your listings',
  'Back to Marketplace', 'Save', 'Report', 'Listings', 'Ratings & reviews',
  'Item for sale', 'Publish listing', 'Cancel', 'Your Marketplace', 'Browse',
]);

/** True for a saved copy value that is really an old English default rather than the owner's own text. */
export const isLegacyDefaultCopy = (value: string | null | undefined) => LEGACY_DEFAULT_COPY.has(value?.trim() ?? '');

/** Text the site owner typed for an `editor-copy-*` attribute, or '' to use the translated default. */
export function customCopy(host: Element, attribute: string): string {
  const value = host.getAttribute(attribute)?.trim() ?? '';
  return isLegacyDefaultCopy(value) ? '' : value;
}

export const EDITOR_ATTRIBUTES = [
  'editor-accent', 'editor-accent-hover', 'editor-accent-soft', 'editor-text', 'editor-muted',
  'editor-page', 'editor-surface', 'editor-border', 'editor-radius', 'editor-font-size',
  'editor-padding', 'editor-gap', 'editor-font-family', 
  ...displayKeys.map((key) => 'editor-show-' + key),
  ...FONT_GROUPS.map(({ key }) => `editor-font-${key}`),
];

export const EDITOR_COPY_ATTRIBUTES = [
  'editor-copy-active-listings', 'editor-copy-add-photos', 'editor-copy-add-to-cart',
  'editor-copy-banner-title', 'editor-copy-cart-label', 'editor-copy-city-placeholder',
  'editor-copy-copy-link', 'editor-copy-description-label', 'editor-copy-details-heading',
  'editor-copy-eyebrow', 'editor-copy-item-name', 'editor-copy-items-sold',
  'editor-copy-location-heading', 'editor-copy-map-heading', 'editor-copy-member-since',
  'editor-copy-orders-label', 'editor-copy-photos-heading', 'editor-copy-report-heading',
  'editor-copy-safety', 'editor-copy-save-changes', 'editor-copy-save-search',
  'editor-copy-saved-label', 'editor-copy-search-button', 'editor-copy-seller-heading',
  'editor-copy-selling-label', 'editor-copy-share-button', 'editor-copy-share-heading',
  'editor-copy-similar-heading', 'editor-copy-submit-rating', 'editor-copy-submit-report',
  'editor-copy-updates-label', 'editor-copy-use-location', 'editor-copy-view-cart',
  'editor-copy-heading', 'editor-copy-search-placeholder', 'editor-copy-create-listing',
  'editor-copy-account', 'editor-copy-back', 'editor-copy-save',
  'editor-copy-report', 'editor-copy-listings', 'editor-copy-reviews', 'editor-copy-submit',
  'editor-copy-cancel', 'editor-copy-profile-heading', 'editor-copy-browse',
];
