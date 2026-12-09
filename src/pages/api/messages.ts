import type { APIRoute } from 'astro';
import { COLLECTIONS, assertMemberActive, cleanText, currentMember, currentMemberId, elevatedQuery, handleError, json, readJson, apiError } from '../../lib/server';
import { getParticipantConversation, markConversationRead, sendMessage } from '../../lib/messaging';
import { safeSiteUrl } from '../../lib/notifications';

/** Messages in a conversation, oldest first. Reading marks them read for the caller. */
export const GET: APIRoute = async ({ url }) => {
  try {
    const memberId = await currentMemberId(), conversation = await getParticipantConversation(cleanText(url.searchParams.get('conversationId'), 100), memberId);
    const result = await elevatedQuery(COLLECTIONS.messages, { filter: { conversationId: conversation._id }, sort: [{ fieldName: 'createdAt', order: 'DESC' }], paging: { limit: 200 } });
    const messages = result.items.reverse();
    await markConversationRead(conversation, memberId, messages);
    return json({ messages, conversation, memberId });
  } catch (error) { return handleError(error); }
};

export const POST: APIRoute = async ({ request }) => {
  try {
    const sender = await currentMember(); await assertMemberActive(sender.id);
    const senderId = sender.id, body = await readJson<{ conversationId: string; message: string }>(request);
    const messageText = cleanText(body.message, 2000);
    if (!messageText) return apiError(400, 'api.writeMessageFirst');
    const conversation = await getParticipantConversation(cleanText(body.conversationId, 100), senderId);
    return json({ message: await sendMessage(conversation, senderId, messageText, { senderName: sender.name, siteUrl: safeSiteUrl(request.headers.get('origin')) }) }, 201);
  } catch (error) { return handleError(error); }
};
