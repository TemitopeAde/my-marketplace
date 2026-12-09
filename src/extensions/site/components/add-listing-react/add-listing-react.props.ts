import type { A11y, Direction, Wix } from '@wix/editor-react-types';

type PartProps = { className?: string };
export type AddListingReactProps = {
  id: string; className?: string; direction?: Direction; a11y?: A11y; wix?: Wix;
  heading: string; submitButton: string; cancelButton: string;
  cornerRadius: number; fontSize: number; padding: number; gap: number;
  elementProps?: { heading?: PartProps; submitButton?: PartProps; cancelButton?: PartProps };
};

/** Text props default to empty: the component then shows its text in the marketplace language. */
export const defaultProps = {
  cornerRadius: 14, fontSize: 15, padding: 24, gap: 16,
  heading: '', submitButton: '', cancelButton: ''
} as const satisfies Omit<AddListingReactProps, 'id' | 'className'>;
