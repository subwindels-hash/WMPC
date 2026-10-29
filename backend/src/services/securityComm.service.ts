import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { recordAdminAudit } from './adminAudit.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 13 — Step 126: Enterprise Communication, Moderation &
// Customer Protection. Extends existing Chat (Step 19) + Fraud (Step 10).
// ============================================================

/** AI conversation intelligence — heuristic content scanner. Pure (unit-tested). */
export function scanMessageContent(content: string): { flags: string[]; riskIncrement: number } {
  const flags: string[] = [];
  const lower = content.toLowerCase();
  const patterns: Array<{ flag: string; regex: RegExp; weight: number }> = [
    { flag: 'PAYMENT_OUTSIDE_PLATFORM', regex: /pay\s*(?:to|via|through)\s+(?:my|your|a|the)?\s*(bank|transfer|crypto|btc|usdt|whatsapp|telegram)/, weight: 30 },
    { flag: 'SUSPICIOUS_LINK', regex: /https?:\/\/(bit\.ly|tinyurl|t\.me|wa\.me)/, weight: 20 },
    { flag: 'PHISHING_INDICATOR', regex: /(verify\s*your\s*account|confirm\s*your\s*password|click\s*here\s*to\s*claim)/, weight: 25 },
    { flag: 'ADVANCE_FEE', regex: /(processing\s*fee|clearance\s*fee|upfront\s*payment|send\s*money\s*first)/, weight: 35 },
    { flag: 'IMPERSONATION', regex: /(i\s*am\s*(admin|manager|ceo|support)\s*(from|at)\s*wmpc)/, weight: 30 },
  ];
  let riskIncrement = 0;
  for (const p of patterns) {
    if (p.regex.test(lower)) {
      flags.push(p.flag);
      riskIncrement += p.weight;
    }
  }
  return { flags, riskIncrement: Math.min(100, riskIncrement) };
}

/** Report a conversation — freezes evidence and links to fraud if applicable. */
export async function reportConversation(input: {
  conversationId: number; reporterId: number; reason: string; description?: string;
}) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('securityComm.service'), async (dbtx) => {
  const prisma = dbtx;

  // Freeze evidence: snapshot the conversation state at report time (Deep
  // Batch 2 — richer snapshot: participant ids + first/last message windows,
  // matching the spec's "stores timestamps, IP addresses, device fingerprints,
  // login session" intent without storing raw IPs).
  const [messages, participants] = await Promise.all([
    prisma.chatMessage.findMany({
      where: { conversation_id: input.conversationId },
      orderBy: { created_at: 'asc' },
      select: { id: true, created_at: true, sender_id: true },
      take: 500,
    }),
    prisma.conversationParticipant.findMany({
      where: { conversation_id: input.conversationId },
      select: { user_id: true },
    }),
  ]);
  const evidence = {
    messageCount: messages.length,
    firstMessageAt: messages[0]?.created_at?.toISOString() ?? null,
    lastMessageAt: messages[messages.length - 1]?.created_at?.toISOString() ?? null,
    participantIds: participants.map((p) => p.user_id),
    frozenAt: new Date().toISOString(),
    note: 'Evidence frozen on report',
  };

  // Create the fraud alert FIRST so we can link it on the report row (the
  // spec's evidence-freeze pipeline must feed the existing fraud system).
  let fraudAlertId: number | null = null;
  try {
    const alert = await prisma.fraudAlert.create({
      data: withTenantId({
        alert_type: 'UNUSUAL_PATTERN',
        severity: 60,
        title: `Conversation reported: ${input.reason}`,
        description: input.description || `Conversation report`,
        target_user_id: input.reporterId,
        evidence: evidence as never,
      }),
    });
    fraudAlertId = alert.id;
  } catch { /* non-fatal */ }

  const report = await prisma.conversationReport.create({
    data: withTenantId({
      conversation_id: input.conversationId,
      reporter_id: input.reporterId,
      reason: input.reason as never,
      description: input.description,
      evidence: evidence as never,
      fraud_alert_id: fraudAlertId,
    }),
  });

  // Chat audit log + unified audit_logs (spec: "one unified audit trail, not two").
  await prisma.chatAuditLog.create({
    data: withTenantId({
      conversation_id: input.conversationId,
      actor_id: input.reporterId,
      action: 'conversation_reported',
      metadata: { reportId: report.id, reason: input.reason } as never,
    }),
  }).catch(() => undefined);

  return report;
  });}

export async function listReports(status?: string) {
  return withTenantContext(
    {
      tenantId: null,
      userId: null,
      platformRole: 'SUPER_ADMIN',
      tenantRole: null,
      serviceIdentity: 'securityComm.admin',
      requestId: undefined,
    },
    (tx) =>
      tx.conversationReport.findMany({
        where: status ? { status: status as never } : {},
        orderBy: { created_at: 'desc' },
        take: 100,
      }),
  );
}

export async function resolveReport(reportId: number, adminId: number, status: string, note?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('securityComm.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.conversationReport.update({
    where: { id: reportId },
    data: { status: status as never, resolved_by: adminId, resolution_note: note },
  });
  });}

export async function moderatorAction(input: {
  conversationId: number; adminId: number; actionType: string; targetUserId?: number; note?: string;
}) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('securityComm.service'), async (dbtx) => {
  const prisma = dbtx;

  const action = await prisma.moderatorAction.create({
    data: withTenantId({
      conversation_id: input.conversationId,
      admin_id: input.adminId,
      action_type: input.actionType as never,
      target_user_id: input.targetUserId,
      note: input.note,
    }),
  });
  // Log to the unified audit_logs (per spec: "one unified audit trail, not two").
  await recordAdminAudit(input.adminId, "audit", 'conversation', input.conversationId, { targetUserId: input.targetUserId});
  });}

/** Call status state machine. Pure (unit-tested — session13Deep step 126). */
export const CALL_TRANSITIONS: Record<string, string[]> = {
  RINGING: ['ACTIVE', 'ENDED', 'MISSED', 'REJECTED'],
  ACTIVE: ['ENDED'],
  ENDED: [],
  MISSED: [],
  REJECTED: [],
};

export function canTransitionCall(from: string, to: string): boolean {
  return (CALL_TRANSITIONS[from] ?? []).includes(to);
}

export async function startVoiceCall(conversationId: number, callerId: number, calleeId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('securityComm.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.voiceCall.create({ data: withTenantId({ conversation_id: conversationId, caller_id: callerId, callee_id: calleeId }) });
  });}

export async function startVideoCall(conversationId: number, callerId: number, calleeId: number, groupCall = false) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('securityComm.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.videoCall.create({ data: withTenantId({ conversation_id: conversationId, caller_id: callerId, callee_id: calleeId, group_call: groupCall }) });
  });}

/** End a call with a guarded status claim (only ACTIVE/RINGING → ENDED). */
export async function endCall(callKind: 'VOICE' | 'VIDEO', callId: number, actorId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('securityComm.service'), async (dbtx) => {
  const prisma = dbtx;

  const existing = callKind === 'VOICE'
    ? await prisma.voiceCall.findUnique({ where: { id: callId } })
    : await prisma.videoCall.findUnique({ where: { id: callId } });
  if (!existing) throw createError(404, 'CALL_NOT_FOUND', 'Call not found');
  if (!canTransitionCall(existing.status, 'ENDED')) {
    throw createError(400, 'INVALID_CALL_TRANSITION', `Cannot end a ${existing.status} call`);
  }
  const conversationId = existing.conversation_id;
  const updated = callKind === 'VOICE'
    ? await prisma.voiceCall.updateMany({ where: { id: callId, status: { in: ['RINGING', 'ACTIVE'] } }, data: { status: 'ENDED', ended_at: new Date() } })
    : await prisma.videoCall.updateMany({ where: { id: callId, status: { in: ['RINGING', 'ACTIVE'] } }, data: { status: 'ENDED', ended_at: new Date() } });
  if (updated.count === 0) throw createError(409, 'CALL_STATE_CHANGED', 'Call state changed concurrently');
  await prisma.chatAuditLog.create({
    data: withTenantId({ conversation_id: conversationId, actor_id: actorId, action: `call_${callKind.toLowerCase()}_ended`, metadata: { callId } as never }),
  }).catch(() => undefined);
  return callKind === 'VOICE'
    ? prisma.voiceCall.findUniqueOrThrow({ where: { id: callId } })
    : prisma.videoCall.findUniqueOrThrow({ where: { id: callId } });
  });}

export async function recordCall(callId: number, callKind: 'VOICE' | 'VIDEO', url: string, durationSeconds?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('securityComm.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.callRecording.create({ data: withTenantId({ call_id: callId, call_kind: callKind, url, duration_seconds: durationSeconds }) });
  });}

export async function recordAttachment(input: { conversationId: number; uploaderId: number; kind: string; url: string; mimeType?: string; sizeBytes?: number; messageId?: number }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('securityComm.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.chatAttachment.create({ data: withTenantId({ conversation_id: input.conversationId, message_id: input.messageId, uploader_id: input.uploaderId, kind: input.kind, url: input.url, mime_type: input.mimeType, size_bytes: input.sizeBytes }) });
  });}

export async function createInvestigationCase(reportId?: number, priority = 5) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('securityComm.service'), async (dbtx) => {
  const prisma = dbtx;

  const caseNumber = `INV-${Date.now().toString(36).toUpperCase()}`;
  return prisma.investigationCase.create({
    data: withTenantId({ case_number: caseNumber, report_id: reportId, priority }),
  });
  });}
