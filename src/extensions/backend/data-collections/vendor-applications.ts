import type { DataCollection } from '@wix/astro/builders'

export const collectionIdSuffix = 'vendor-applications';

/**
 * One application per member who wants to sell. A rejected applicant updates and resubmits the
 * same item, which goes back to PENDING. Only the backend (elevated) and the dashboard read it.
 */
export default {
  idSuffix: collectionIdSuffix,
  displayName: 'Marketplace Seller Applications',
  fields: [
    { type: 'TEXT', displayName: 'Member', key: 'memberId' },
    { type: 'TEXT', displayName: 'Member name', key: 'memberName' },
    { type: 'TEXT', displayName: 'Email', key: 'email' },
    { type: 'TEXT', displayName: 'Business name', key: 'businessName' },
    { type: 'TEXT', displayName: 'Phone', key: 'phone' },
    { type: 'TEXT', displayName: 'City', key: 'city' },
    { type: 'TEXT', displayName: 'Website or social link', key: 'website' },
    { type: 'TEXT', displayName: 'What they sell', key: 'about' },
    { type: 'TEXT', displayName: 'Status', key: 'status' },
    { type: 'TEXT', displayName: 'Feedback to applicant', key: 'feedback' },
    { type: 'DATETIME', displayName: 'Submitted at', key: 'submittedAt' },
    { type: 'DATETIME', displayName: 'Reviewed at', key: 'reviewedAt' },
  ],
  displayField: 'businessName',
  dataPermissions: {
    itemInsert: 'PRIVILEGED',
    itemRead: 'PRIVILEGED',
    itemRemove: 'PRIVILEGED',
    itemUpdate: 'PRIVILEGED',
  },
  indexes: [],
  initialData: [],
} satisfies DataCollection;
