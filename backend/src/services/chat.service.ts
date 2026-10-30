import { PrismaClient, ChatMessageType, ModerationStatus } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, withFreshTenantContext, getServiceContext, requestTenantForUser } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { authIdentityContext } from './auth.service.js';
import { createError } from '../middleware/errorHandler.js';
import { getPagination, paginationMeta } from '../utils/pagination.js';
import { recordAdminAudit } from './adminAudit.service.js';
import { appendRealtimeEvent } from './realtimeEvent.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ---- Step 19 — Real-time chat ----
// Conversations (direct/group/support), participants with unread counters,
// messages with read receipts, typing indicators (via Socket.io), file
// sharing (multer uploads), and moderation flags.

// ---- Conversations ----


// ------------------------------------------------------------------
// Module 18 (2026-08-12) — Chat read posture.
// Conversations/messages are USER-owned rows (participant-scoped) served
// to header-less clients (socket.io, mobile, API). Post-FORCE, a NULL-GUC
// read returns zero rows — the chat would silently empty. These reads
// resolve the caller's OWN tenant (record-derived via authIdentityContext,
// module-12 doctrine) and run under chatUserContext(<user.tenant_id>);
// the participant check inside each function still enforces ownership.
// ------------------------------------------------------------------
export function chatUserContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'chat.user',
    requestId: undefined,
  };
}

export async function resolveUserTenant(userId: number): Promise<number | null> {
  // Reuse the tenant already resolved for this user by the auth middleware in
  // this request (same row, same request); only fall back to a second identity
  // transaction when there is no authenticated request context.
  const requestTenant = requestTenantForUser(userId);
  if (requestTenant !== null) return requestTenant;
  const u = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { id: userId }, select: { tenant_id: true } }),
  );
  return u?.tenant_id ?? null;
}

export async function createDirectConversation(userId: number, otherUserId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('chat.service'), async (dbtx) => {
  const prisma = dbtx;

  if (userId === otherUserId) throw createError(400, 'INVALID_PARTICIPANT', 'Cannot chat with yourself');
  const other = await prisma.user.findUnique({ where: { id: otherUserId } });
  if (!other) throw createError(404, 'USER_NOT_FOUND', 'User not found');

  // Reuse an existing direct conversation between the pair
  const existing = await prisma.conversation.findFirst({
    where: {
      type: 'DIRECT',
      participants: { every: { user_id: { in: [userId, otherUserId] } } },
    },
    include: { participants: true },
  });
  if (existing && existing.participants.length === 2) return getConversationForUser(existing.id, userId);

  const conversation = await prisma.conversation.create({
    data: withTenantId({
      type: 'DIRECT',
      participants: {
        create: [withTenantId({ user_id: userId }), withTenantId({ user_id: otherUserId })],
      },
    }),
  });
  return getConversationForUser(conversation.id, userId);
  });}

// ---- Stream live chat (Session 5, Step 43) ----
// A GROUP conversation linked 1:1 to a live stream (conversations.stream_id).
// Open-join: any authenticated viewer becomes a participant; everything else
// (messages, sockets, reads, unread counters) reuses the existing chat path —
// no parallel chat system.

/** Title for a stream's public live chat room. Pure (unit-tested). */
export function streamChatTitle(streamId: number, streamTitle: string | null | undefined): string {
  const base = (streamTitle ?? '').trim().slice(0, 60) || 'Live stream';
  return `🔴 ${base} · #${streamId}`;
}

/**
 * What the join endpoint must do given current state. Pure (unit-tested).
 */
export function streamChatJoinDecision(
  conversationExists: boolean,
  alreadyParticipant: boolean
): 'create_and_join' | 'join' | 'already_member' {
  if (!conversationExists) return 'create_and_join';
  if (!alreadyParticipant) return 'join';
  return 'already_member';
}

/** Resolve (never creates) the stream's chat conversation with viewer's membership status. */
export async function getStreamChat(streamId: number, viewerId: number) {
  // Module 18 — user-owned chat read under the viewer's OWN tenant.
  return withTenantContext(chatUserContext(await resolveUserTenant(viewerId)), async (dbtx) => {
    const prisma = dbtx;
    const conversation = await prisma.conversation.findUnique({
      where: { stream_id: streamId },
      select: { id: true, title: true, type: true },
    });
    if (!conversation) return { conversation: null, joined: false };
    const participant = await prisma.conversationParticipant.findUnique({
      where: { conversation_id_user_id: { conversation_id: conversation.id, user_id: viewerId } },
    });
    return { conversation, joined: Boolean(participant) };
  });
}

/**
 * Open-join the stream's live chat: creates the room lazily on first join
 * and upserts the caller as a participant. Idempotent (unique stream_id +
 * unique participant pair; concurrent first-joins lose at P2002 and retry
 * through the find path).
 */
export async function joinStreamChat(streamId: number, viewerId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('chat.service'), async (dbtx) => {
  const prisma = dbtx;

  const stream = await prisma.liveStream.findUnique({ where: { id: streamId }, select: { id: true, title: true } });
  if (!stream) throw createError(404, 'STREAM_NOT_FOUND', 'Live stream not found');

  for (let attempt = 0; attempt < 2; attempt++) {
    let conversation = await prisma.conversation.findUnique({ where: { stream_id: streamId } });
    if (!conversation) {
      try {
        conversation = await prisma.conversation.create({
          data: withTenantId({ type: 'GROUP', title: streamChatTitle(streamId, stream.title), stream_id: streamId }),
        });
      } catch (error) {
        // Concurrent first-join created it — fall through to the find path.
        if ((error as { code?: string }).code !== 'P2002') throw error;
        continue;
      }
    }
    await prisma.conversationParticipant.upsert({
      where: { conversation_id_user_id: { conversation_id: conversation.id, user_id: viewerId } },
      update: {},
      create: withTenantId({ conversation_id: conversation.id, user_id: viewerId }),
    });
    return { conversation, conversation_id: conversation.id, joined: true };
  }
  // Unreachable in practice (two attempts), but keep TS honest.
  throw createError(409, 'CHAT_JOIN_RACE', 'Chat room is being created — retry');
  });}

export async function createSupportConversation(userId: number, title?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('chat.service'), async (dbtx) => {
  const prisma = dbtx;

  const conversation = await prisma.conversation.create({
    data: withTenantId({
      type: 'SUPPORT',
      title: title ?? 'Support request',
      participants: { create: withTenantId({ user_id: userId }) },
    }),
  });
  return getConversationForUser(conversation.id, userId);
  });}

export async function addParticipant(conversationId: number, adminId: number, newUserId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('chat.service'), async (dbtx) => {
  const prisma = dbtx;

  const conv = await prisma.conversation.findUnique({ where: { id: conversationId }, include: { participants: true } });
  if (!conv) throw createError(404, 'NOT_FOUND', 'Conversation not found');
  // Module 12 doctrine — identity resolution is a PLATFORM read: under a
  // service context there is no tenant GUC, so RLS hides the caller's own
  // user row and a valid user is rejected as though unauthorised.
  const isAdmin = await withFreshTenantContext(authIdentityContext(), async (idtx) =>
    idtx.user.findFirst({ where: { id: adminId, role: { name: { in: ['ADMIN', 'SUPER_ADMIN'] } } } }),
  );
  if (!isAdmin && !conv.participants.some((p) => p.user_id === adminId)) {
    throw createError(403, 'FORBIDDEN', 'Not a participant');
  }
  return prisma.conversationParticipant.upsert({
    where: { conversation_id_user_id: { conversation_id: conversationId, user_id: newUserId } },
    update: {},
    create: withTenantId({ conversation_id: conversationId, user_id: newUserId }),
  });
  });}

// ---- Messages ----

export async function sendMessage(input: {
  conversationId: number;
  senderId: number;
  type?: ChatMessageType;
  body?: string;
  attachmentUrl?: string;
  attachmentName?: string;
  attachmentSize?: number;
}) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('chat.service'), async (dbtx) => {
  const prisma = dbtx;

  const participant = await prisma.conversationParticipant.findUnique({
    where: { conversation_id_user_id: { conversation_id: input.conversationId, user_id: input.senderId } },
  });
  if (!participant) throw createError(403, 'NOT_PARTICIPANT', 'You are not a participant of this conversation');

  if (!input.body && !input.attachmentUrl) {
    throw createError(400, 'EMPTY_MESSAGE', 'Message body or attachment is required');
  }

  const message = await prisma.chatMessage.create({
    data: withTenantId({
      conversation_id: input.conversationId,
      sender_id: input.senderId,
      type: input.type ?? 'TEXT',
      body: input.body,
      attachment_url: input.attachmentUrl,
      attachment_name: input.attachmentName,
      attachment_size: input.attachmentSize,
      moderation_status: 'CLEAN',
    }),
    include: { sender: { select: { id: true, first_name: true, last_name: true, avatar_url: true } } },
  });

  // Increment unread for all other participants
  await prisma.conversationParticipant.updateMany({
    where: { conversation_id: input.conversationId, user_id: { not: input.senderId } },
    data: { unread_count: { increment: 1 } },
  });

  await prisma.conversation.update({
    where: { id: input.conversationId },
    data: { updated_at: new Date() },
  });
  const participantIds = await prisma.conversationParticipant.findMany({
    where: { conversation_id: input.conversationId }, select: { user_id: true },
  });
  await appendRealtimeEvent(prisma, {
    eventType: 'message.created', entityType: 'conversation', entityId: input.conversationId,
    userIds: participantIds.map((participant) => participant.user_id),
    payload: { messageId: message.id, version: message.created_at.toISOString() },
  });

  return message;
  });}

export async function listMessages(conversationId: number, userId: number, query: { page?: number; limit?: number }) {
  // Module 18 — user-owned chat read under the caller's OWN tenant; the
  // participant check below still enforces ownership.
  return withTenantContext(chatUserContext(await resolveUserTenant(userId)), async (dbtx) => {
    const prisma = dbtx;
    const participant = await prisma.conversationParticipant.findUnique({
      where: { conversation_id_user_id: { conversation_id: conversationId, user_id: userId } },
    });
    if (!participant) throw createError(403, 'NOT_PARTICIPANT', 'You are not a participant of this conversation');

    const { page, limit, skip } = getPagination(query);
    const where = { conversation_id: conversationId, is_deleted: false };
    const [items, total] = await Promise.all([
      prisma.chatMessage.findMany({
        where,
        include: { sender: { select: { id: true, first_name: true, last_name: true, avatar_url: true } } },
        orderBy: { created_at: 'desc' },
        skip,
        take: limit,
      }),
      prisma.chatMessage.count({ where }),
    ]);

    return { items: items.reverse(), meta: paginationMeta(page, limit, total) };
  });
}

export async function markConversationRead(conversationId: number, userId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('chat.service'), async (dbtx) => {
  const prisma = dbtx;

  const participant = await prisma.conversationParticipant.findUnique({
    where: { conversation_id_user_id: { conversation_id: conversationId, user_id: userId } },
  });
  if (!participant) throw createError(403, 'NOT_PARTICIPANT', 'You are not a participant of this conversation');

  const readAt = new Date();
  await prisma.conversationParticipant.update({
    where: { conversation_id_user_id: { conversation_id: conversationId, user_id: userId } },
    data: { last_read_at: readAt, unread_count: 0 },
  });
  const participantIds = await prisma.conversationParticipant.findMany({
    where: { conversation_id: conversationId }, select: { user_id: true },
  });
  await appendRealtimeEvent(prisma, {
    eventType: 'message.read', entityType: 'conversation', entityId: conversationId,
    userIds: participantIds.map((participant) => participant.user_id),
    payload: { userId, version: readAt.toISOString() },
  });
  return { readAt: readAt.toISOString() };
  });}

export async function getConversationForUser(conversationId: number, userId: number) {
  // Module 18 — user-owned chat read under the caller's OWN tenant.
  return withTenantContext(chatUserContext(await resolveUserTenant(userId)), async (dbtx) => {
    const prisma = dbtx;
    const conversation = await prisma.conversation.findUnique({
      where: { id: conversationId },
      include: {
        participants: {
          include: { user: { select: { id: true, first_name: true, last_name: true, avatar_url: true, vendor_profile: { select: { business_name: true } } } } },
        },
        messages: { orderBy: { created_at: 'desc' }, take: 50 },
      },
    });
    if (!conversation) throw createError(404, 'NOT_FOUND', 'Conversation not found');
    if (!conversation.participants.some((p) => p.user_id === userId)) {
      throw createError(403, 'NOT_PARTICIPANT', 'You are not a participant of this conversation');
    }
    return conversation;
  });
}

export async function listMyConversations(userId: number, query: { page?: number; limit?: number }) {
  // Module 18 — user-owned chat read under the caller's OWN tenant.
  return withTenantContext(chatUserContext(await resolveUserTenant(userId)), async (dbtx) => {
    const prisma = dbtx;
    const { page, limit, skip } = getPagination(query);
    const where = { participants: { some: { user_id: userId } } };
    const [items, total] = await Promise.all([
      prisma.conversation.findMany({
        where,
        include: {
          participants: {
            include: { user: { select: { id: true, first_name: true, last_name: true, avatar_url: true, vendor_profile: { select: { business_name: true } } } } },
          },
          messages: { orderBy: { created_at: 'desc' }, take: 1 },
        },
        orderBy: { updated_at: 'desc' },
        skip,
        take: limit,
      }),
      prisma.conversation.count({ where }),
    ]);
    return { items, meta: paginationMeta(page, limit, total) };
  });
}

// ---- Moderation (admin) ----

export async function flagMessage(messageId: number, flaggerId: number, reason?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('chat.service'), async (dbtx) => {
  const prisma = dbtx;

  const message = await prisma.chatMessage.findUnique({ where: { id: messageId } });
  if (!message) throw createError(404, 'NOT_FOUND', 'Message not found');
  const updated = await prisma.chatMessage.update({
    where: { id: messageId },
    data: { moderation_status: 'FLAGGED', flagged_by: flaggerId },
  });
  await recordAdminAudit(flaggerId, 'chat_message_flagged', 'chat_message', messageId, { reason});
  const participants = await prisma.conversationParticipant.findMany({ where: { conversation_id: message.conversation_id }, select: { user_id: true } });
  await appendRealtimeEvent(prisma, {
    eventType: 'message.moderation_updated', entityType: 'conversation', entityId: message.conversation_id,
    userIds: [...participants.map((participant) => participant.user_id), flaggerId], roles: ['ADMIN', 'SUPER_ADMIN'],
    payload: { messageId, version: updated.created_at.toISOString() },
  });

  return updated;
  });}

// ---- Hide message (moderation) ----

export async function hideMessage(messageId: number, moderatorId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('chat.service'), async (dbtx) => {
  const prisma = dbtx;

  const message = await prisma.chatMessage.findUnique({ where: { id: messageId } });
  if (!message) throw createError(404, 'NOT_FOUND', 'Message not found');
  const updated = await prisma.chatMessage.update({
    where: { id: messageId },
    data: { moderation_status: 'HIDDEN' },
  });
  await prisma.auditLog.create({
    data: withTenantId({
      user_id: moderatorId,
      action_type: 'chat_message_hidden',
      entity_type: 'chat_message',
      entity_id: messageId,
    }),
  });
  const participants = await prisma.conversationParticipant.findMany({ where: { conversation_id: message.conversation_id }, select: { user_id: true } });
  await appendRealtimeEvent(prisma, {
    eventType: 'message.moderation_updated', entityType: 'conversation', entityId: message.conversation_id,
    userIds: [...participants.map((participant) => participant.user_id), moderatorId], roles: ['ADMIN', 'SUPER_ADMIN'],
    payload: { messageId, version: updated.created_at.toISOString() },
  });
  return { hidden: true };
  });}

export async function adminListFlagged(query: { page?: number; limit?: number; status?: ModerationStatus }) {
  const { page, limit, skip } = getPagination(query);
  const where = { moderation_status: query.status ?? 'FLAGGED' as ModerationStatus };
  const adminCtx: RequestContext = {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'chat.admin',
    requestId: undefined,
  };
  const [items, total] = await withTenantContext(adminCtx, (tx) =>
    Promise.all([
      tx.chatMessage.findMany({
        where,
        include: {
          conversation: { select: { id: true, type: true } },
          sender: { select: { id: true, email: true, first_name: true, last_name: true } },
        },
        orderBy: { created_at: 'desc' },
        skip,
        take: limit,
      }),
      tx.chatMessage.count({ where }),
    ]),
  );
  return { items, meta: paginationMeta(page, limit, total) };
}
