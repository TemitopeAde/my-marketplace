import type { Params } from './i18n/core';
import type { SiteKey } from './i18n/types';
import { IMPORTANT_EMAIL_KINDS, type ImportantEmailKind } from './important-email';

type Translate = (key: SiteKey, params?: Params) => string;

/** What changed for the seller. Stored on each update so it can be shown in the current language. */
export interface SellerUpdateDetails {
  kind: ImportantEmailKind;
  listingTitle?: string;
  /** Rejection or suspension reason, or the admin's feedback on a seller application. */
  reason?: string;
}

export const isSellerUpdateKind = (value: unknown): value is ImportantEmailKind =>
  (IMPORTANT_EMAIL_KINDS as readonly unknown[]).includes(value);

/** Title and message of an update in the seller's "Updates" tab, in the language of `translate`. */
export function sellerUpdateText({ kind, listingTitle, reason }: SellerUpdateDetails, translate: Translate): { title: string; message: string } {
  const title = listingTitle?.trim() || translate('notification.yourListing');
  const details = reason?.trim() ?? '';
  switch (kind) {
    case 'LISTING_APPROVED':
      return { title: translate('notification.LISTING_APPROVED.title'), message: translate('notification.LISTING_APPROVED.message', { title }) };
    case 'LISTING_REJECTED':
      return {
        title: translate('notification.LISTING_REJECTED.title'),
        message: details ? translate('notification.LISTING_REJECTED.messageReason', { title, reason: details }) : translate('notification.LISTING_REJECTED.message', { title }),
      };
    case 'SELLER_SUSPENDED':
      return { title: translate('notification.SELLER_SUSPENDED.title'), message: translate('notification.SELLER_SUSPENDED.message') };
    case 'SELLER_REINSTATED':
      return { title: translate('notification.SELLER_REINSTATED.title'), message: translate('notification.SELLER_REINSTATED.message') };
    case 'VENDOR_APPROVED':
      return {
        title: translate('notification.VENDOR_APPROVED.title'),
        message: details ? translate('notification.VENDOR_APPROVED.messageFeedback', { feedback: details }) : translate('notification.VENDOR_APPROVED.message'),
      };
    case 'ITEM_SOLD':
      return { title: translate('notification.ITEM_SOLD.title'), message: translate('notification.ITEM_SOLD.message', { title }) };
    case 'VENDOR_REJECTED':
      return {
        title: translate('notification.VENDOR_REJECTED.title'),
        message: details ? translate('notification.VENDOR_REJECTED.message', { feedback: details }) : translate('notification.VENDOR_REJECTED.messageNoFeedback'),
      };
  }
}

/** Subject, heading and paragraphs of the email that goes with an update. */
export function sellerEmailText({ kind, listingTitle, reason }: SellerUpdateDetails, translate: Translate): { subject: string; heading: string; paragraphs: string[] } {
  const title = listingTitle?.trim() || translate('notification.yourListing');
  const details = reason?.trim() ?? '';
  switch (kind) {
    case 'LISTING_APPROVED':
      return { subject: translate('email.LISTING_APPROVED.subject'), heading: translate('email.LISTING_APPROVED.heading'), paragraphs: [translate('email.LISTING_APPROVED.body', { title })] };
    case 'LISTING_REJECTED':
      return {
        subject: translate('email.LISTING_REJECTED.subject'),
        heading: translate('email.LISTING_REJECTED.heading'),
        paragraphs: [translate('email.LISTING_REJECTED.body', { title }), details ? translate('email.reason', { reason: details }) : translate('email.LISTING_REJECTED.next')],
      };
    case 'SELLER_SUSPENDED':
      return {
        subject: translate('email.SELLER_SUSPENDED.subject'),
        heading: translate('email.SELLER_SUSPENDED.heading'),
        paragraphs: [translate('email.SELLER_SUSPENDED.body'), details ? translate('email.reason', { reason: details }) : translate('email.SELLER_SUSPENDED.contact')],
      };
    case 'SELLER_REINSTATED':
      return { subject: translate('email.SELLER_REINSTATED.subject'), heading: translate('email.SELLER_REINSTATED.heading'), paragraphs: [translate('email.SELLER_REINSTATED.body')] };
    case 'VENDOR_APPROVED':
      return {
        subject: translate('email.VENDOR_APPROVED.subject'),
        heading: translate('email.VENDOR_APPROVED.heading'),
        paragraphs: [translate('email.VENDOR_APPROVED.body'), ...(details ? [translate('email.VENDOR_APPROVED.note', { note: details })] : [])],
      };
    case 'ITEM_SOLD':
      return {
        subject: translate('email.ITEM_SOLD.subject', { title }),
        heading: translate('email.ITEM_SOLD.heading'),
        paragraphs: [translate('email.ITEM_SOLD.body', { title }), translate('email.ITEM_SOLD.next')],
      };
    case 'VENDOR_REJECTED':
      return {
        subject: translate('email.VENDOR_REJECTED.subject'),
        heading: translate('email.VENDOR_REJECTED.heading'),
        paragraphs: [details ? translate('email.VENDOR_REJECTED.feedback', { feedback: details }) : translate('email.VENDOR_REJECTED.body'), translate('email.VENDOR_REJECTED.next')],
      };
  }
}
