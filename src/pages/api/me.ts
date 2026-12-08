import type { APIRoute } from 'astro';
import { currentMember, getSettings, handleError, json } from '../../lib/server';
import { unreadTotal } from '../../lib/messaging';

/** Who is signed in, plus the unread message badge count. Visitors get signedIn: false. */
export const GET: APIRoute = async () => {
  try {
    const [member, settings] = await Promise.all([currentMember().catch(() => null), getSettings()]);
    const marketplace = { defaultCurrency: settings.defaultCurrency, requireApproval: settings.requireApproval };
    if (!member) return json({ signedIn: false, unread: 0, marketplace });
    return json({ signedIn: true, memberId: member.id, name: member.name, photo: member.photo, unread: await unreadTotal(member.id), marketplace });
  } catch (error) { return handleError(error); }
};
