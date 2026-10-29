import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';
import { resolveAdminReadContext, resolveUserReadContext } from './admin.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 20 Step 188 — Real-Time Collaboration Platform
// Team chat, secure messaging, voice/video calls, screen sharing, shared
// whiteboards, live document collaboration, shared workspaces, presence/
// cursors, file collaboration, meeting recording, AI meeting summaries,
// translation/live captions. Distinct from customer-facing Step 126 — this
// is internal enterprise collaboration. Reuses Socket.io infra (Step 3/20)
// + Notification Center delivery.
// ============================================================

export const SESSION_TYPES = ['CHAT','VOICE','VIDEO','SCREEN_SHARE','WHITEBOARD'] as const;
export const WORKSPACE_TYPES = ['TEAM','PROJECT','DEPARTMENT'] as const;

export function workspacePermission(role: string, action: 'invite' | 'message' | 'delete' | 'record' | 'manage'): boolean {
  if (role === 'OWNER') return true;
  if (role === 'ADMIN') return action !== 'delete';
  if (role === 'MEMBER') return action === 'message' || action === 'record';
  if (role === 'GUEST') return action === 'message';
  return false;
}

export function sessionTypeValid(type: string): boolean {
  return SESSION_TYPES.includes(type as any);
}

export function messageSanitize(content: string, maxLength = 4000): { ok: boolean; trimmed?: string; error?: string } {
  if (!content.trim()) return { ok: false, error: 'empty message' };
  if (content.length > maxLength) return { ok: false, error: `exceeds ${maxLength} chars` };
  return { ok: true, trimmed: content.trim() };
}

export function presenceState(online: string[], workspaceMemberIds: number[]): { online: number; offline: number; presencePct: number } {
  const onlineCount = workspaceMemberIds.filter(id => online.includes(String(id))).length;
  return { online: onlineCount, offline: workspaceMemberIds.length - onlineCount, presencePct: workspaceMemberIds.length ? Math.round((onlineCount / workspaceMemberIds.length) * 100) : 0 };
}

export function aiMeetingSummary(messages: Array<{ content: string; user_id: number }>): { summary: string; actionItems: string[]; participants: number } {
  const participants = new Set(messages.map(m => m.user_id)).size;
  const all = messages.map(m => m.content).join(' ');
  const actionItems = (all.match(/\b(todo|action|follow up|please|need to)\b/gi) ?? []).slice(0, 5);
  const summary = messages.length ? `Meeting with ${participants} participant(s), ${messages.length} messages, ${actionItems.length} action keyword(s) detected.` : 'No messages yet.';
  return { summary, actionItems: actionItems.length ? actionItems : [], participants };
}

// ---- Prisma wrappers ----

export async function createWorkspace(name: string, workspaceType = 'TEAM', ownerId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('collaboration.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!WORKSPACE_TYPES.includes(workspaceType as any)) throw createError(400, 'INVALID_WORKSPACE_TYPE', `workspace_type must be one of ${WORKSPACE_TYPES.join(', ')}`);
  const ws = await prisma.workspace.create({ data: withTenantId({ name, workspace_type: workspaceType, owner_id: ownerId }) });
  await prisma.workspaceMember.create({ data: withTenantId({ workspace_id: ws.id, user_id: ownerId, role: 'OWNER' }) });
  return ws;
  });}

export async function listWorkspaces(userId: number) {
  return withTenantContext(await resolveUserReadContext(userId), async (tx) => {
    const memberships = await tx.workspaceMember.findMany({ where: { user_id: userId } });
    return tx.workspace.findMany({ where: { id: { in: memberships.map(m => m.workspace_id) }, is_archived: false }, orderBy: { name: 'asc' } });
  });
}

export async function addWorkspaceMember(workspaceId: number, userId: number, role = 'MEMBER') {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('collaboration.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.workspaceMember.create({ data: withTenantId({ workspace_id: workspaceId, user_id: userId, role }) }).catch(() => prisma.workspaceMember.update({ where: { workspace_id_user_id: { workspace_id: workspaceId, user_id: userId } }, data: { role } }));
  });}

export async function listWorkspaceMembers(workspaceId: number) {
  return withTenantContext(resolveAdminReadContext(), (tx) =>
    tx.workspaceMember.findMany({ where: { workspace_id: workspaceId } }),
  );
}

export async function openSession(workspaceId: number, sessionType: string, recordingUrl?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('collaboration.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!sessionTypeValid(sessionType)) throw createError(400, 'INVALID_SESSION_TYPE', `session_type must be one of ${SESSION_TYPES.join(', ')}`);
  return prisma.collaborationSession.create({ data: withTenantId({ workspace_id: workspaceId, session_type: sessionType, recording_url: recordingUrl }) });
  });}

export async function sendMessage(sessionId: number, userId: number, content: string, messageType = 'TEXT', metadata?: Record<string, unknown>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('collaboration.service'), async (dbtx) => {
  const prisma = dbtx;

  const clean = messageSanitize(content);
  if (!clean.ok) throw createError(400, 'INVALID_MESSAGE', clean.error!);
  return prisma.collaborationMessage.create({ data: withTenantId({ session_id: sessionId, user_id: userId, content: clean.trimmed!, message_type: messageType, metadata: metadata as Prisma.InputJsonValue }) });
  });}

export async function listMessages(sessionId: number, limit = 100) {
  return withTenantContext(resolveAdminReadContext(), (tx) =>
    tx.collaborationMessage.findMany({ where: { session_id: sessionId }, orderBy: { sent_at: 'asc' }, take: limit }),
  );
}

export async function createWhiteboard(sessionId: number, name: string, createdBy?: number, boardData?: Record<string, unknown>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('collaboration.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.whiteboard.create({ data: withTenantId({ session_id: sessionId, name, created_by: createdBy, board_data: (boardData ?? {}) as Prisma.InputJsonValue }) });
  });}

export async function listWhiteboards(sessionId: number) {
  return withTenantContext(resolveAdminReadContext(), (tx) =>
    tx.whiteboard.findMany({ where: { session_id: sessionId }, orderBy: { updated_at: 'desc' } }),
  );
}

export async function addMeetingNote(sessionId: number, noteType: string, content: string, createdBy?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('collaboration.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.meetingNote.create({ data: withTenantId({ session_id: sessionId, note_type: noteType, content, created_by: createdBy }) });
  });}

export async function listMeetingNotes(sessionId: number) {
  return withTenantContext(resolveAdminReadContext(), (tx) =>
    tx.meetingNote.findMany({ where: { session_id: sessionId }, orderBy: { created_at: 'desc' } }),
  );
}
