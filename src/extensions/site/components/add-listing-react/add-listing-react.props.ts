import type { A11y, Direction, Wix } from '@wix/editor-react-types';

type PartProps = { className?: string };
export type AddListingReactProps = {
  id: string; className?: string; direction?: Direction; a11y?: A11y; wix?: Wix;
  heading: string; submitButton: string; cancelButton: string;
  photosHeading: string; detailsHeading: string; locationHeading: string;
  addPhotos: string; useLocation: string; itemName: string;
  descriptionLabel: string; saveChanges: string; showEyebrow: boolean;
  showHeading: boolean; showIntroduction: boolean; showSectionHeadings: boolean;
  showHints: boolean; showArea: boolean; showUseLocation: boolean;
  showOptions: boolean; showCondition: boolean; showCancel: boolean;
  cornerRadius: number; fontSize: number; padding: number; gap: number;
  elementProps?: { heading?: PartProps; submitButton?: PartProps; cancelButton?: PartProps };
};

/** Text props default to empty: the component then shows its text in the marketplace language. */
export const defaultProps = {
  photosHeading: '', detailsHeading: '', locationHeading: '',
  addPhotos: '', useLocation: '', itemName: '',
  descriptionLabel: '', saveChanges: '', showEyebrow: true,
  showHeading: true, showIntroduction: true, showSectionHeadings: true,
  showHints: true, showArea: true, showUseLocation: true,
  showOptions: true, showCondition: true, showCancel: true,
  cornerRadius: 14, fontSize: 15, padding: 24, gap: 16,
  heading: '', submitButton: '', cancelButton: ''
} as const satisfies Omit<AddListingReactProps, 'id' | 'className'>;
