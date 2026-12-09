import type { A11y, Direction, Wix } from '@wix/editor-react-types';

type PartProps = { className?: string };
export type MarketplaceAccountReactProps = {
  id: string; className?: string; direction?: Direction; a11y?: A11y; wix?: Wix;
  heading: string; browseButton: string; createButton: string;
  cornerRadius: number; fontSize: number; padding: number; gap: number;
  elementProps?: { heading?: PartProps; browseButton?: PartProps; createButton?: PartProps };
};

/** Text props default to empty: the component then shows its text in the marketplace language. */
export const defaultProps = {
  cornerRadius: 14, fontSize: 15, padding: 24, gap: 16,
  heading: '', browseButton: '', createButton: ''
} as const satisfies Omit<MarketplaceAccountReactProps, 'id' | 'className'>;
