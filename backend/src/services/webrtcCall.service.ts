import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// WMPC in-app WebRTC voice calls (session 35)
//
// Caller → socket signaling (offer/answer/ICE relayed by WMPC) →
// real browser RTCPeerConnection between the two WMPC users.
// Every call is recorded in voice_calls (conversation-scoped,
// RINGING → ACTIVE → ENDED/MISSED/REJECTED) so call logs and
// analytics share the platform's existing call model. PSTN dialing
// still routes through the Twilio/Vonage Nigerian-services VOIP
// adapters — this module is the in-app dialer.
// ============================================================

export function webrtcCallPlatformContext(): RequestContext {
  return {
    tenantId: null, userId: null, platformRole: 'SUPER_ADMIN', tenantRole: null,
    serviceIdentity: 'webrtcCall.platform', requestId: undefined,
  };
}

/** Initiate a call to another WMPC user (creates the direct conversation). */
export async function initiateCall(callerId: number, calleeUserId: number) {
  if (callerId === calleeUserId) throw createError(400, 'INVALID_CALLEE', 'Cannot call yourself');
  const { createDirectConversation } = await import('./chat.service.js');
  const conversation = await createDirectConversation(callerId, calleeUserId);
  return withTenantContext(getServiceContext('webrtcCall.service'), async (dbtx) => {
    const db = dbtx;
    const callee = await db.user.findUnique({ where: { id: calleeUserId } });
    if (!callee) throw createError(404, 'USER_NOT_FOUND', 'User not found');
    const call = await db.voiceCall.create({
      data: withTenantId({ conversation_id: conversation.id, caller_id: callerId, callee_id: calleeUserId, status: 'RINGING' }),
    });
    return { call, conversationId: conversation.id };
  });
}

async function assertParticipant(call: { caller_id: number; callee_id: number }, userId: number) {
  if (call.caller_id !== userId && call.callee_id !== userId) {
    throw createError(403, 'FORBIDDEN', 'Not a participant of this call');
  }
}

export async function acceptCall(userId: number, callId: number) {
  return withTenantContext(getServiceContext('webrtcCall.service'), async (dbtx) => {
    const db = dbtx;
    const call = await db.voiceCall.findUnique({ where: { id: callId } });
    if (!call) throw createError(404, 'CALL_NOT_FOUND', 'Call not found');
    await assertParticipant(call, userId);
    if (call.callee_id !== userId) throw createError(403, 'FORBIDDEN', 'Only the callee can accept');
    const claimed = await db.voiceCall.updateMany({
      where: { id: callId, status: 'RINGING' },
      data: { status: 'ACTIVE' },
    });
    if (claimed.count === 0) throw createError(409, 'CALL_STATE_CHANGED', 'Call is no longer ringing');
    return db.voiceCall.findUniqueOrThrow({ where: { id: callId } });
  });
}

export async function rejectCall(userId: number, callId: number) {
  return withTenantContext(getServiceContext('webrtcCall.service'), async (dbtx) => {
    const db = dbtx;
    const call = await db.voiceCall.findUnique({ where: { id: callId } });
    if (!call) throw createError(404, 'CALL_NOT_FOUND', 'Call not found');
    await assertParticipant(call, userId);
    const claimed = await db.voiceCall.updateMany({
      where: { id: callId, status: 'RINGING' },
      data: { status: 'REJECTED', ended_at: new Date() },
    });
    if (claimed.count === 0) throw createError(409, 'CALL_STATE_CHANGED', 'Call is no longer ringing');
    return db.voiceCall.findUniqueOrThrow({ where: { id: callId } });
  });
}

export async function endCall(userId: number, callId: number) {
  return withTenantContext(getServiceContext('webrtcCall.service'), async (dbtx) => {
    const db = dbtx;
    const call = await db.voiceCall.findUnique({ where: { id: callId } });
    if (!call) throw createError(404, 'CALL_NOT_FOUND', 'Call not found');
    await assertParticipant(call, userId);
    const claimed = await db.voiceCall.updateMany({
      where: { id: callId, status: { in: ['RINGING', 'ACTIVE'] } },
      data: { status: 'ENDED', ended_at: new Date() },
    });
    if (claimed.count === 0) return db.voiceCall.findUniqueOrThrow({ where: { id: callId } }); // already ended — idempotent
    return db.voiceCall.findUniqueOrThrow({ where: { id: callId } });
  });
}

/** Mark an unanswered ringing call MISSED (used when the callee is offline too long). */
export async function markCallMissed(callId: number) {
  return withTenantContext(getServiceContext('webrtcCall.service'), async (dbtx) => {
    const db = dbtx;
    await db.voiceCall.updateMany({
      where: { id: callId, status: 'RINGING' },
      data: { status: 'MISSED', ended_at: new Date() },
    });
    return db.voiceCall.findUniqueOrThrow({ where: { id: callId } });
  });
}

/** Call logs for a user (both directions), newest first. */
export async function listMyCallLogs(userId: number) {
  return withTenantContext(webrtcCallPlatformContext(), async (dbtx) =>
    dbtx.voiceCall.findMany({
      where: { OR: [{ caller_id: userId }, { callee_id: userId }] },
      orderBy: { started_at: 'desc' },
      take: 100,
    })
  );
}

export async function getCall(callId: number, userId: number, userRole?: string) {
  return withTenantContext(webrtcCallPlatformContext(), async (dbtx) => {
    const db = dbtx;
    const call = await db.voiceCall.findUnique({ where: { id: callId } });
    if (!call) throw createError(404, 'CALL_NOT_FOUND', 'Call not found');
    if (userRole !== 'ADMIN' && userRole !== 'SUPER_ADMIN' && call.caller_id !== userId && call.callee_id !== userId) {
      throw createError(403, 'FORBIDDEN', 'Not a participant of this call');
    }
    return call;
  });
}

/**
 * REST signal relay (native dialer): validates participation and returns the
 * peer to forward the signal to. The controller emits via the socket layer.
 */
export async function relayCallSignal(
  callId: number,
  userId: number,
  kind: 'offer' | 'answer' | 'ice',
  payload: unknown,
): Promise<{ callId: number; from: number; targetUserId: number; kind: string; payload: unknown }> {
  return withTenantContext(webrtcCallPlatformContext(), async (dbtx) => {
    const db = dbtx;
    const call = await db.voiceCall.findUnique({ where: { id: callId } });
    if (!call) throw createError(404, 'CALL_NOT_FOUND', 'Call not found');
    if (call.caller_id !== userId && call.callee_id !== userId) {
      throw createError(403, 'FORBIDDEN', 'Not a participant of this call');
    }
    const targetUserId = call.caller_id === userId ? call.callee_id : call.caller_id;
    return { callId, from: userId, targetUserId, kind, payload };
  });
}
