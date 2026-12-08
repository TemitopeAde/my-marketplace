/** Applies settings authored in the Wix widget panel to a widget's shared UI root. */
const COLOR_PROPERTIES: Record<string, string> = {
  'editor-accent': '--mp-accent',
  'editor-accent-hover': '--mp-accent-hover',
  'editor-accent-soft': '--mp-accent-soft',
  'editor-text': '--mp-text',
  'editor-muted': '--mp-muted',
  'editor-page': '--mp-page',
  'editor-surface': '--mp-surface',
  'editor-border': '--mp-border',
};

export function applyWidgetEditorSettings(host: HTMLElement) {
  const root = host.querySelector<HTMLElement>('[data-widget-root]');
  if (!root) return;

  for (const [attribute, variable] of Object.entries(COLOR_PROPERTIES)) {
    const value = host.getAttribute(attribute);
    if (value && /^#[\da-f]{6}$/i.test(value)) root.style.setProperty(variable, value);
  }

  const radius = Number(host.getAttribute('editor-radius'));
  if (Number.isFinite(radius) && radius >= 0 && radius <= 32) root.style.setProperty('--mp-radius', `${radius}px`);
  const fontSize = Number(host.getAttribute('editor-font-size'));
  if (Number.isFinite(fontSize) && fontSize >= 12 && fontSize <= 24) root.style.fontSize = `${fontSize}px`;
  const padding = Number(host.getAttribute('editor-padding'));
  if (Number.isFinite(padding) && padding >= 0 && padding <= 48) root.style.padding = `${padding}px`;
  const gap = Number(host.getAttribute('editor-gap'));
  if (Number.isFinite(gap) && gap >= 4 && gap <= 40) root.style.setProperty('--mp-gap', `${gap}px`);
  const family = host.getAttribute('editor-font-family');
  if (family) root.style.fontFamily = family;

  for (const [attribute, selector] of [
    ['editor-show-search', '[data-editor-section="search"]'],
    ['editor-show-filters', '[data-editor-section="filters"]'],
    ['editor-show-actions', '[data-editor-section="actions"]'],
    ['editor-show-profile', '[data-editor-section="profile"]'],
    ['editor-show-reviews', '[data-editor-section="reviews"]'],
  ]) {
    const visible = host.getAttribute(attribute);
    root.querySelectorAll<HTMLElement>(selector).forEach((element) => {
      element.hidden = visible === 'false';
    });
  }

  for (const attribute of EDITOR_COPY_ATTRIBUTES) {
    const value = host.getAttribute(attribute);
    if (!value) continue;
    const key = attribute.slice('editor-copy-'.length);
    root.querySelectorAll<HTMLElement>(`[data-editor-text=\"${key}\"]`).forEach((element) => { element.textContent = value; });
    if (key === 'search-placeholder') root.querySelectorAll<HTMLInputElement>('[data-editor-placeholder=\"search\"]').forEach((input) => { input.placeholder = value; input.setAttribute('aria-label', value); });
  }
}

export const EDITOR_ATTRIBUTES = [
  'editor-accent', 'editor-accent-hover', 'editor-accent-soft', 'editor-text', 'editor-muted',
  'editor-page', 'editor-surface', 'editor-border', 'editor-radius', 'editor-font-size',
  'editor-padding', 'editor-gap', 'editor-font-family', 'editor-show-search', 'editor-show-filters',
  'editor-show-actions', 'editor-show-profile', 'editor-show-reviews',
];

export const EDITOR_COPY_ATTRIBUTES = [
  'editor-copy-heading', 'editor-copy-search-placeholder', 'editor-copy-create-listing', 'editor-copy-inbox',
  'editor-copy-account', 'editor-copy-back', 'editor-copy-contact-seller', 'editor-copy-save',
  'editor-copy-report', 'editor-copy-listings', 'editor-copy-reviews', 'editor-copy-submit',
  'editor-copy-cancel', 'editor-copy-profile-heading', 'editor-copy-browse',
];
