import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';
import { getServiceContext, getTenantContext, withTenantContext, withTenantId } from '../config/database.js';
import { executePlan, runAgentTurn, type AgentActor, type AgentPlan, type PermissionTier } from './aiAgentRuntime.service.js';
import { authIdentityContext } from './auth.service.js';

const prisma = new PrismaClient(prismaClientOptions());
const CONTEXTS = ['marketplace_assistant', 'product_discovery', 'order_support', 'content_studio', 'business_analytics', 'operations'] as const;

function normalizeRole(role: string): AgentActor['role'] {
  if (role === 'SUPER_ADMIN' || role === 'ADMIN' || role === 'VENDOR') return role;
  return 'CUSTOMER';
}

/**
 * Re-read RBAC and tenant from the database; a stale JWT role can never authorize
 * an Agent tool. The tenant is the owning user's own tenant, not the request header.
 */
async function verifiedActor(userId: number): Promise<AgentActor & { tenantId: number | null }> {
  // Read the request tenant before the identity lookup replaces the ambient context.
  const requestTenantId = getTenantContext()?.tenantId ?? null;
  const user = await withTenantContext(authIdentityContext(), db => db.user.findUnique({ where: { id: userId }, select: { tenant_id: true, role: { select: { name: true } } } }));
  if (!user) throw createError(401, 'UNAUTHORIZED', 'User not found');
  // A tenant account owns its tenant. A tenant-less account uses the request tenant,
  // which is the only tenant row-level security will accept for a write.
  return { userId, role: normalizeRole(user.role.name), rawRole: user.role.name, tenantId: user.tenant_id ?? requestTenantId };
}

export async function createSession(actorInput: { userId: number; roleName: string }, contextType: string) {
  if (!CONTEXTS.includes(contextType as typeof CONTEXTS[number])) throw createError(400, 'INVALID_AGENT_CONTEXT', `contextType must be one of: ${CONTEXTS.join(', ')}`);
  const actor = await verifiedActor(actorInput.userId);
  return withTenantContext(getServiceContext('aiAgent.service'), db => db.aiCopilotSession.create({
    // Existing table names are retained as a zero-downtime storage migration detail.
    // The owner's tenant is stamped explicitly so ownership is tenant-bound.
    data: { tenant_id: actor.tenantId, user_id: actor.userId, role: actor.role, context_type: contextType, status: 'ACTIVE' },
  }));
}

export async function listSessions(userId: number) {
  return withTenantContext(getServiceContext('aiAgent.service'), db => db.aiCopilotSession.findMany({ where: { user_id: userId }, orderBy: { created_at: 'desc' }, take: 20, include: { messages: { take: 1, orderBy: { created_at: 'desc' } } } }));
}

/**
 * Ownership boundary for every read and every transcript write. A session is the
 * caller's only when it is owned by the caller AND belongs to the caller's tenant.
 * Anything else is reported as not found, so foreign ids are indistinguishable from
 * missing ones.
 */
async function ownedSession(db: Prisma.TransactionClient, sessionId: number, actor: { userId: number; tenantId: number | null }) {
  const session = await db.aiCopilotSession.findFirst({ where: { id: sessionId, user_id: actor.userId, tenant_id: actor.tenantId } });
  if (!session) throw createError(404, 'AGENT_SESSION_NOT_FOUND', 'AI Agent session not found');
  if (session.status !== 'ACTIVE') throw createError(409, 'AGENT_SESSION_CLOSED', 'AI Agent session is closed');
  return session;
}

export interface SendMessageOptions {
  entityType?: 'product' | 'service' | 'order' | 'vendor';
  entityId?: number;
  route?: string;
  plan?: AgentPlan;
  permission?: PermissionTier;
  grounding?: Record<string, unknown>;
}

export async function sendMessage(sessionId: number, message: string, actorInput: { userId: number; roleName: string }, options?: SendMessageOptions) {
  const actor = await verifiedActor(actorInput.userId);
  return withTenantContext(getServiceContext('aiAgent.service'), async db => {
    const session = await ownedSession(db, sessionId, actor);
    const previous = await db.aiCopilotMessage.findMany({ where: { session_id: sessionId }, orderBy: { created_at: 'desc' }, take: 10 });
    const history = previous.reverse().filter(item => item.sender === 'user' || item.sender === 'ai').map(item => ({ role: item.sender === 'ai' ? 'assistant' as const : 'user' as const, content: item.message }));
    const userMessage = await db.aiCopilotMessage.create({ data: withTenantId({ session_id: sessionId, sender: 'user', message }) });
    // Callers may pass either a page context or a pre-grounded plan override
    // (the platform assistant refines booking plans against real slots first).
    const pageContext = options ? { entityType: options.entityType, entityId: options.entityId, route: options.route } : undefined;
    const turn = await runAgentTurn({ message, contextType: session.context_type, actor, history, pageContext, plan: options?.plan });
    const aiMessage = await db.aiCopilotMessage.create({ data: withTenantId({ session_id: sessionId, sender: 'ai', message: turn.response, intent: turn.plan.intent, tools_used: {
      plan: turn.plan,
      results: turn.toolResults,
      runtime: turn.runtime,
      ...(options?.permission ? { permission: options.permission } : {}),
      ...(options?.grounding ? { grounding: options.grounding } : {}),
    } as unknown as Prisma.InputJsonValue }) });
    return { userMessage, aiMessage, ...turn };
  });
}

export async function approveAction(sessionId: number, messageId: number, actorInput: { userId: number; roleName: string }) {
  const actor = await verifiedActor(actorInput.userId);
  return withTenantContext(getServiceContext('aiAgent.service'), async db => {
    await ownedSession(db, sessionId, actor);
    const message = await db.aiCopilotMessage.findFirst({ where: { id: messageId, session_id: sessionId, sender: 'ai' } });
    const metadata = message?.tools_used as unknown as { plan?: AgentPlan; results?: Array<{ status: string }> } | null;
    if (!metadata?.plan || !metadata.results?.some(result => result.status === 'AWAITING_APPROVAL')) throw createError(409, 'NO_PENDING_APPROVAL', 'This AI Agent message has no pending action');
    const results = await executePlan(metadata.plan, actor, true);
    await db.aiCopilotMessage.update({ where: { id: messageId }, data: { tools_used: { ...metadata, approval: { approvedBy: actor.userId, approvedAt: new Date().toISOString() }, results } as unknown as Prisma.InputJsonValue } });
    const failed = results.some(result => result.status === 'FAILED');
    const confirmation = await db.aiCopilotMessage.create({ data: withTenantId({ session_id: sessionId, sender: 'system', message: failed ? 'Approved action finished with an error. Review the tool result.' : 'Approved action completed.', intent: metadata.plan.intent, tools_used: results as unknown as Prisma.InputJsonValue }) });
    return { status: failed ? 'FAILED' : 'COMPLETED', results, message: confirmation };
  });
}

export async function history(sessionId: number, userId: number) {
  const actor = await verifiedActor(userId);
  return withTenantContext(getServiceContext('aiAgent.service'), async db => {
    await ownedSession(db, sessionId, actor);
    return db.aiCopilotMessage.findMany({ where: { session_id: sessionId }, orderBy: { created_at: 'asc' } });
  });
}

/**
 * Transcript-writing boundary for turns that are recorded outside `sendMessage`.
 * The ownership check and the write run in one transaction, so a session id that is
 * not the caller's own (or not in their tenant) can never receive a row.
 */
export async function appendOwnedTranscript(sessionId: number, userId: number, rows: Array<{ sender: 'user' | 'ai'; message: string }>) {
  const actor = await verifiedActor(userId);
  return withTenantContext(getServiceContext('aiAgent.service'), async db => {
    await ownedSession(db, sessionId, actor);
    return db.aiCopilotMessage.createMany({ data: rows.map(row => withTenantId({ session_id: sessionId, sender: row.sender, message: row.message })) });
  });
}
