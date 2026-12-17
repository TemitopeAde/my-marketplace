import type { DataCollection } from '@wix/astro/builders'

export const collectionIdSuffix = 'messages';

export default {
  idSuffix: collectionIdSuffix,
  displayName: 'Marketplace Messages',
  fields: [
    { type: 'TEXT', displayName: 'Conversation', key: 'conversationId' },
    { type: 'TEXT', displayName: 'Sender', key: 'senderId' },
    { type: 'TEXT', displayName: 'Receiver', key: 'receiverId' },
    { type: 'TEXT', displayName: 'Message', key: 'message' },
    { type: 'TEXT', displayName: 'Type', key: 'messageType' },
    { type: 'DATETIME', displayName: 'Created', key: 'createdAt' },
    { type: 'BOOLEAN', displayName: 'Read', key: 'read' },
    { type: 'DATETIME', displayName: 'Read at', key: 'readAt' },
    { type: 'TEXT', displayName: 'Read marker', key: 'readMarker' },
    // Offer messages (messageType OFFER): what happened to which offer, and the amount.
    { type: 'TEXT', displayName: 'Offer', key: 'offerId' },
    { type: 'TEXT', displayName: 'Offer event', key: 'offerEvent' },
    { type: 'NUMBER', displayName: 'Amount', key: 'amount' },
    { type: 'TEXT', displayName: 'Currency', key: 'currency' },
  ],
  displayField: 'message',
  dataPermissions: {
    itemInsert: 'PRIVILEGED',
    itemRead: 'PRIVILEGED',
    itemRemove: 'PRIVILEGED',
    itemUpdate: 'PRIVILEGED',
  },
  indexes: [],
  initialData: [],
} satisfies DataCollection;
