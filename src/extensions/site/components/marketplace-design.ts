// Shared by the native Design panels and the Aria settings guide.
export const marketplaceDesign = {
  'marketplace-accent': { displayName: 'Accent color', defaultValue: '#4f46e5', cssPropertyType: 'color' },
  'marketplace-accent-hover': { displayName: 'Accent hover color', defaultValue: '#4338ca', cssPropertyType: 'color' },
  'marketplace-accent-tint': { displayName: 'Accent tint', defaultValue: '#eef2ff', cssPropertyType: 'color' },
  'marketplace-text': { displayName: 'Text color', defaultValue: '#0f172a', cssPropertyType: 'color' },
  'marketplace-muted': { displayName: 'Secondary text color', defaultValue: '#64748b', cssPropertyType: 'color' },
  'marketplace-background': { displayName: 'Background color', defaultValue: 'transparent', cssPropertyType: 'color' },
  'marketplace-surface': { displayName: 'Card and field background', defaultValue: '#ffffff', cssPropertyType: 'color' },
  'marketplace-border': { displayName: 'Border color', defaultValue: '#e2e8f0', cssPropertyType: 'color' },
  'marketplace-font': { displayName: 'General font (all text)', defaultValue: "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif", cssPropertyType: 'fontFamily' },
  // Per-element fonts (native Wix font picker). No default: unset groups keep their own
  // size and weight and use the general font family.
  'marketplace-font-title': { displayName: 'Page titles font', cssPropertyType: 'font' },
  'marketplace-font-section': { displayName: 'Section headings font', cssPropertyType: 'font' },
  'marketplace-font-listing': { displayName: 'Listing titles font', cssPropertyType: 'font' },
  'marketplace-font-price': { displayName: 'Prices font', cssPropertyType: 'font' },
  'marketplace-font-button': { displayName: 'Buttons, chips and tabs font', cssPropertyType: 'font' },
  'marketplace-font-input': { displayName: 'Form fields font', cssPropertyType: 'font' },
  'marketplace-font-label': { displayName: 'Labels font', cssPropertyType: 'font' },
} as const;
