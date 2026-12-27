import type { DataCollection } from '@wix/astro/builders'

export const collectionIdSuffix = 'audit-log';

export default {
  idSuffix: collectionIdSuffix,
  displayName: 'Marketplace Admin Audit Log',
  fields: [
    { type: 'TEXT', key: 'action' },
    { type: 'TEXT', key: 'entityType' },
    { type: 'TEXT', key: 'entityId' },
    { type: 'TEXT', key: 'label' },
    { type: 'TEXT', key: 'actorId' },
    { type: 'TEXT', key: 'actorName' },
    { type: 'TEXT', key: 'detail' },
    { type: 'DATETIME', key: 'createdAt' },
  ],
  displayField: 'label',
  dataPermissions: { itemInsert: 'PRIVILEGED', itemRead: 'PRIVILEGED', itemRemove: 'PRIVILEGED', itemUpdate: 'PRIVILEGED' },
  indexes: [],
  initialData: [],
} satisfies DataCollection;
