import type { A11y, Direction } from '@wix/editor-react-types';

type PartProps = { className?: string };
export type ListingDetailReactProps = {
  id: string; className?: string; direction?: Direction; a11y?: A11y;
  backButton: string; contactButton: string; saveButton: string; reportButton: string;
  accentColor: string; accentHoverColor: string; accentTintColor: string; textColor: string; mutedColor: string; backgroundColor: string; surfaceColor: string; borderColor: string; cornerRadius: number; fontSize: number; padding: number; gap: number; fontFamily: string;
  elementProps?: { backButton?: PartProps; contactButton?: PartProps; saveButton?: PartProps; reportButton?: PartProps };
};

export const defaultProps = {
  accentColor: '#0f766e', accentHoverColor: '#115e59', accentTintColor: '#ccfbf1', textColor: '#111827', mutedColor: '#6b7280', backgroundColor: '#f5f6f7', surfaceColor: '#ffffff', borderColor: '#e5e7eb', cornerRadius: 10, fontSize: 15, padding: 20, gap: 16, fontFamily: '-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif',
  backButton: '← Back to Marketplace', contactButton: 'Send a message', saveButton: '♡ Save', reportButton: '⚑ Report'
} as const satisfies Omit<ListingDetailReactProps, 'id' | 'className'>;
