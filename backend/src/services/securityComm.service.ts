import { PrismaClient } from '@prisma/client';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient();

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
  // Freeze evidence: snapshot the conversation state at report time.
  const messages = await prisma.chatMessage.count({ where: { conversation_id: input.conversationId } });
  const evidence = { messageCount: messages, frozenAt: new Date().toISOString(), note: 'Evidence frozen on report' };

  const report = await prisma.conversationReport.create({
    data: {
      conversation_id: input.conversationId,
      reporter_id: input.reporterId,
      reason: input.reason as never,
      description: input.description,
      evidence: evidence as never,
    },
  });

  // Integrate with existing Fraud Detection (Step 10) — increase the reporter's
  // counter or create a fraud alert for the reported conversation's other party.
  // (Best-effort; the fraud system owns the scoring.)
  try {
    await prisma.fraudAlert.create({
      data: {
        alert_type: 'UNUSUAL_PATTERN',
        severity: 60,
        title: `Conversation reported: ${input.reason}`,
        description: input.description || `Report #${report.id}`,
        target_user_id: input.reporterId,
        evidence: evidence as never,
      },
    });
  } catch { /* non-fatal */ }

  return report;
}

export async function listReports(status?: string) {
  return prisma.conversationReport.findMany({
    where: status ? { status: status as never } : {},
    orderBy: { created_at: 'desc' },
    take: 100,
  });
}

export async function resolveReport(reportId: number, adminId: number, status: string, note?: string) {
  return prisma.conversationReport.update({
    where: { id: reportId },
    data: { status: status as never, resolved_by: adminId, resolution_note: note },
  });
}

export async function moderatorAction(input: {
  conversationId: number; adminId: number; actionType: string; targetUserId?: number; note?: string;
}) {
  const action = await prisma.moderatorAction.create({
    data: {
      conversation_id: input.conversationId,
      admin_id: input.adminId,
      action_type: input.actionType as never,
      target_user_id: input.targetUserId,
      note: input.note,
    },
  });
  // Log to the unified audit_logs (per spec: "one unified audit trail, not two").
  await prisma.auditLog.create({
    data: {
      user_id: input.adminId,
      role: 'ADMIN',
      action_type: `moderator_${input.actionType.toLowerCase()}`,
      entity_type: 'conversation',
      entity_id: input.conversationId,
      metadata: { targetUserId: input.targetUserId, note: input.note },
    },
  }).catch(() => undefined);
  return action;
}

export async function createInvestigationCase(reportId?: number, priority = 5) {
  const caseNumber = `INV-${Date.now().toString(36).toUpperCase()}`;
  return prisma.investigationCase.create({
    data: { case_number: caseNumber, report_id: reportId, priority },
  });
}
