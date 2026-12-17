/**
 * Content and behavior settings of the Side Cart checkout plugin: the editor panel writes them as
 * attributes on the plugin element. Text left empty uses the default in the marketplace language.
 */
export const TEXT_SETTINGS = {
  checkout: 'editor-copy-checkout',
  viewCart: 'editor-copy-view-cart',
  /** `{count}` in the text is replaced with the number of items. */
  itemCount: 'editor-copy-item-count',
} as const;

/** Show-or-hide settings, with what applies until the site owner changes them. */
export const TOGGLE_SETTINGS = {
  itemCount: { attribute: 'editor-show-item-count', default: true },
  total: { attribute: 'editor-show-total', default: true },
  /** A View cart button next to Check out. */
  viewCart: { attribute: 'editor-show-view-cart', default: false },
  /** With nothing payable now: show a View cart button, or hide the plugin. */
  unavailable: { attribute: 'editor-show-unavailable', default: true },
  testMode: { attribute: 'editor-show-test-mode', default: true },
} as const;

export const PLUGIN_ATTRIBUTES: string[] = [
  ...Object.values(TEXT_SETTINGS),
  ...Object.values(TOGGLE_SETTINGS).map((setting) => setting.attribute),
];
