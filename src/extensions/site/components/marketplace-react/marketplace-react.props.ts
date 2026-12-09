import type { A11y, Direction, Wix } from '@wix/editor-react-types';

type PartProps = { className?: string };
export type MarketplaceReactProps = {
  id: string; className?: string; direction?: Direction; a11y?: A11y; wix?: Wix;
  heading: string; searchPlaceholder: string; createButton: string; inboxButton: string; accountButton: string;
  cornerRadius: number; fontSize: number; padding: number; gap: number;
  elementProps?: { heading?: PartProps; searchPlaceholder?: PartProps; createButton?: PartProps; inboxButton?: PartProps; accountButton?: PartProps };
};

/** Text props default to empty: the component then shows its text in the marketplace language. */
export const defaultProps = {
  cornerRadius: 14, fontSize: 15, padding: 24, gap: 16,
  heading: '', searchPlaceholder: '', createButton: '', inboxButton: '', accountButton: ''
} as const satisfies Omit<MarketplaceReactProps, 'id' | 'className'>;
