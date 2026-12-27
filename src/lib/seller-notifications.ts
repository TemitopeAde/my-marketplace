import type { Params } from './i18n/core';
import type { SiteKey } from './i18n/types';
import { IMPORTANT_EMAIL_KINDS, type ImportantEmailKind } from './important-email';

type Translate = (key: SiteKey, params?: Params) => string;

/**
 * Updates about orders, requests and alerts. Buyers get them as well as sellers; they
 * render from the same `notification.<KIND>.title|message` keys, in app and by email.
 */
export const MEMBER_UPDATE_KINDS = [
  'ORDER_SHIPPED', 'ORDER_RECEIVED', 'ISSUE_OPENED', 'ISSUE_REFUNDED', 'ISSUE_DECLINED', 'ISSUE_ESCALATED', 'ISSUE_CLOSED',
  'SEARCH_MATCH', 'PRICE_DROP',
] as const;
export type MemberUpdateKind = typeof MEMBER_UPDATE_KINDS[number];
export type UpdateKind = ImportantEmailKind | MemberUpdateKind;

/** What changed for the member. Stored on each update so it can be shown in the current language. */
export interface SellerUpdateDetails {
  kind: UpdateKind;
  listingTitle?: string;
  /** Rejection or suspension reason, the admin's feedback on a seller application, or a shipment's tracking. */
  reason?: string;
  /** An amount already formatted in the marketplace language (refunds, price drops). */
  amount?: string;
  /** The saved search a new listing matched. */
  search?: string;
}

export const isSellerUpdateKind = (value: unknown): value is UpdateKind =>
  (IMPORTANT_EMAIL_KINDS as readonly unknown[]).includes(value) || (MEMBER_UPDATE_KINDS as readonly unknown[]).includes(value);
const isMemberUpdateKind = (value: UpdateKind): value is MemberUpdateKind => (MEMBER_UPDATE_KINDS as readonly string[]).includes(value);

/** Title and message of an update in the member's "Updates" tab, in the language of `translate`. */
export function sellerUpdateText({ kind, listingTitle, reason, amount, search }: SellerUpdateDetails, translate: Translate): { title: string; message: string } {
  const title = listingTitle?.trim() || translate('notification.yourListing');
  const details = reason?.trim() ?? '';
  if (isMemberUpdateKind(kind)) {
    const params = { title, amount: amount ?? '', search: search?.trim() || translate('saved.untitledSearch') };
    return { title: translate(`notification.${kind}.title`), message: translate(`notification.${kind}.message`, params) };
  }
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

/** Which account tab an email's button opens. */
export type EmailTab = 'selling' | 'orders' | 'notifications';

export interface SellerEmailText {
  subject: string; heading: string; paragraphs: string[];
  /** The reason, feedback or note from the marketplace team, shown apart from the message. */
  callout?: string;
  tone: 'success' | 'warning' | 'danger' | 'info';
  tab: EmailTab;
}

/** Subject, heading, message and look of the email that goes with an update. */
export function sellerEmailText(update: SellerUpdateDetails, translate: Translate): SellerEmailText {
  const { kind, listingTitle, reason } = update;
  const title = listingTitle?.trim() || translate('notification.yourListing');
  const details = reason?.trim() ?? '';
  if (isMemberUpdateKind(kind)) {
    const text = sellerUpdateText(update, translate);
    const tone = kind === 'ISSUE_DECLINED' || kind === 'ISSUE_OPENED' || kind === 'ISSUE_ESCALATED' ? 'warning'
      : kind === 'ORDER_RECEIVED' || kind === 'ISSUE_REFUNDED' ? 'success' : 'info';
    const tab: EmailTab = kind === 'SEARCH_MATCH' || kind === 'PRICE_DROP' ? 'notifications' : 'orders';
    return {
      subject: text.title, heading: text.title, paragraphs: [text.message, translate('email.update.next')], tone, tab,
      callout: kind === 'ORDER_SHIPPED' && details ? translate('email.tracking', { tracking: details }) : undefined,
    };
  }
  switch (kind) {
    case 'LISTING_APPROVED':
      return { subject: translate('email.LISTING_APPROVED.subject'), heading: translate('email.LISTING_APPROVED.heading'), paragraphs: [translate('email.LISTING_APPROVED.body', { title })], tone: 'success', tab: 'selling' };
    case 'LISTING_REJECTED':
      return {
        subject: translate('email.LISTING_REJECTED.subject'),
        heading: translate('email.LISTING_REJECTED.heading'),
        paragraphs: [translate('email.LISTING_REJECTED.body', { title }), translate('email.LISTING_REJECTED.next')],
        callout: details ? translate('email.reason', { reason: details }) : undefined,
        tone: 'warning', tab: 'selling',
      };
    case 'SELLER_SUSPENDED':
      return {
        subject: translate('email.SELLER_SUSPENDED.subject'),
        heading: translate('email.SELLER_SUSPENDED.heading'),
        paragraphs: [translate('email.SELLER_SUSPENDED.body'), translate('email.SELLER_SUSPENDED.contact')],
        callout: details ? translate('email.reason', { reason: details }) : undefined,
        tone: 'danger', tab: 'selling',
      };
    case 'SELLER_REINSTATED':
      return { subject: translate('email.SELLER_REINSTATED.subject'), heading: translate('email.SELLER_REINSTATED.heading'), paragraphs: [translate('email.SELLER_REINSTATED.body')], tone: 'success', tab: 'selling' };
    case 'VENDOR_APPROVED':
      return {
        subject: translate('email.VENDOR_APPROVED.subject'),
        heading: translate('email.VENDOR_APPROVED.heading'),
        paragraphs: [translate('email.VENDOR_APPROVED.body')],
        callout: details ? translate('email.VENDOR_APPROVED.note', { note: details }) : undefined,
        tone: 'success', tab: 'selling',
      };
    case 'ITEM_SOLD':
      return {
        subject: translate('email.ITEM_SOLD.subject', { title }),
        heading: translate('email.ITEM_SOLD.heading'),
        paragraphs: [translate('email.ITEM_SOLD.body', { title }), translate('email.ITEM_SOLD.next')],
        tone: 'success', tab: 'orders',
      };
    case 'VENDOR_REJECTED':
      return {
        subject: translate('email.VENDOR_REJECTED.subject'),
        heading: translate('email.VENDOR_REJECTED.heading'),
        paragraphs: [translate('email.VENDOR_REJECTED.body'), translate('email.VENDOR_REJECTED.next')],
        callout: details ? translate('email.VENDOR_REJECTED.feedback', { feedback: details }) : undefined,
        tone: 'warning', tab: 'selling',
      };
  }
}
