import type { A11y, Direction, Wix } from '@wix/editor-react-types';

type PartProps = { className?: string };
export type ListingDetailReactProps = {
  id: string; className?: string; direction?: Direction; a11y?: A11y; wix?: Wix;
  backButton: string; contactButton: string; saveButton: string; reportButton: string;
  cornerRadius: number; fontSize: number; padding: number; gap: number;
  elementProps?: { backButton?: PartProps; contactButton?: PartProps; saveButton?: PartProps; reportButton?: PartProps };
};

export const defaultProps = {
  cornerRadius: 14, fontSize: 15, padding: 24, gap: 16,
  backButton: 'Back to Marketplace', contactButton: 'Send message', saveButton: 'Save', reportButton: 'Report'
} as const satisfies Omit<ListingDetailReactProps, 'id' | 'className'>;
