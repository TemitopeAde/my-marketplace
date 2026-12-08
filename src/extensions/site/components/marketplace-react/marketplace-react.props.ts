import type { A11y, Direction } from '@wix/editor-react-types';

type PartProps = { className?: string };
export type MarketplaceReactProps = {
  id: string; className?: string; direction?: Direction; a11y?: A11y;
  heading: string; searchPlaceholder: string; createButton: string; inboxButton: string; accountButton: string;
  accentColor: string; accentHoverColor: string; accentTintColor: string; textColor: string; mutedColor: string; backgroundColor: string; surfaceColor: string; borderColor: string; cornerRadius: number; fontSize: number; padding: number; gap: number; fontFamily: string;
  elementProps?: { heading?: PartProps; searchPlaceholder?: PartProps; createButton?: PartProps; inboxButton?: PartProps; accountButton?: PartProps };
};

export const defaultProps = {
  accentColor: '#0f766e', accentHoverColor: '#115e59', accentTintColor: '#ccfbf1', textColor: '#111827', mutedColor: '#6b7280', backgroundColor: '#f5f6f7', surfaceColor: '#ffffff', borderColor: '#e5e7eb', cornerRadius: 10, fontSize: 15, padding: 20, gap: 16, fontFamily: '-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif',
  heading: 'Today’s picks', searchPlaceholder: 'Search Marketplace', createButton: '+ Create new listing', inboxButton: '💬 Inbox', accountButton: 'Your listings'
} as const satisfies Omit<MarketplaceReactProps, 'id' | 'className'>;
