import type { APIRoute } from 'astro';
import { COLLECTIONS, currentMemberId, elevatedQuery, handleError, json, patchItem, setField } from '../../lib/server';

export const GET: APIRoute = async () => {
  try {
    const memberId = await currentMemberId();
    const result = await elevatedQuery(COLLECTIONS.notifications, { filter: { memberId }, sort: [{ fieldName: 'createdAt', order: 'DESC' }], paging: { limit: 100 } });
    return json({ notifications: result.items, unread: result.items.filter((item) => item.read !== true).length });
  } catch (error) { return handleError(error); }
};

export const PATCH: APIRoute = async () => {
  try {
    const memberId = await currentMemberId();
    const result = await elevatedQuery(COLLECTIONS.notifications, { filter: { memberId, read: false }, paging: { limit: 100 } });
    await Promise.all(result.items.map((item) => patchItem(COLLECTIONS.notifications, item._id, [setField('read', true)])));
    return json({ ok: true, updated: result.items.length });
  } catch (error) { return handleError(error); }
};
