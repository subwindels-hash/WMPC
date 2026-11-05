/**
 * Assistant conversation ownership against real PostgreSQL (WMPC_RUN_DB_TESTS=1).
 *
 * Regression for the cross-customer write defect: a follow-up turn on another
 * customer's session was accepted because the marketplace path caught the 404 of
 * the ownership check and then wrote the transcript to the unverified session id.
 * Every rejected session id must return 404 and must write nothing.
 */
import { expect } from 'vitest';
import { beforeAllDb, afterAllDb, describeDb, itDb, tenantPrisma, uniq } from './dbGate.js';
import { assistantTurn } from '../src/services/aiPlatformAssistant.service.js';
import { sendMessage } from '../src/services/aiAgent.service.js';
import { getServiceContext, runWithTenantContext } from '../src/config/database.js';

function inTenant<T>(tenantId: number, fn: () => Promise<T>): Promise<T> {
  return runWithTenantContext({ ...getServiceContext('assistant-ownership-test'), tenantId } as Parameters<typeof runWithTenantContext>[0], fn);
}

const db = tenantPrisma();
const tag = `ownership-${uniq()}`;
const users: number[] = [];
let ownerA: number;
let otherB: number;
let tenantTwoUser: number;
let tenantlessUser: number;
const sessions: number[] = [];

async function customer(tenantId: number | null, label: string) {
  if (tenantId !== null) await db.tenant.upsert({ where: { id: tenantId }, update: {}, create: { id: tenantId, name: `Tenant ${tenantId}`, slug: `tenant-${tenantId}-${tag}` } });
  const role = await db.role.findUniqueOrThrow({ where: { name: 'CUSTOMER' } });
  const user = await db.user.create({
    data: { tenant_id: tenantId, email: `${tag}-${label}@example.test`, password_hash: 'not-a-login-hash', first_name: 'Ownership', last_name: label, role_id: role.id, account_status: 'ACTIVE' },
  });
  users.push(user.id);
  return user.id;
}

async function ownSession(userId: number, tenantId: number | null, status = 'ACTIVE') {
  const session = await db.aiCopilotSession.create({ data: { tenant_id: tenantId, user_id: userId, role: 'CUSTOMER', context_type: 'marketplace_assistant', status } });
  sessions.push(session.id);
  return session.id;
}

async function transcript(sessionId: number) {
  return db.aiCopilotMessage.findMany({ where: { session_id: sessionId }, orderBy: { id: 'asc' }, select: { sender: true, message: true } });
}

function turn(userId: number, message: string, sessionId?: number) {
  return assistantTurn({ userId, roleName: 'CUSTOMER', message, ...(sessionId ? { sessionId } : {}) });
}

describeDb('assistant session ownership (live PostgreSQL)', () => {
  beforeAllDb(async () => {
    ownerA = await customer(1, 'owner');
    otherB = await customer(1, 'other');
    tenantTwoUser = await customer(2, 'tenant-two');
    tenantlessUser = await customer(null, 'tenantless');
  }, 30000);

  afterAllDb(async () => {
    await db.aiCopilotMessage.deleteMany({ where: { session_id: { in: sessions } } });
    await db.aiCopilotSession.deleteMany({ where: { id: { in: sessions } } });
    await db.user.deleteMany({ where: { id: { in: users } } });
  });

  itDb('the owner continues their own session and the transcript grows by one exchange', async () => {
    const first = await turn(ownerA, 'Hello');
    expect(first.sessionId).toBeTruthy();
    sessions.push(first.sessionId!);
    const before = (await transcript(first.sessionId!)).length;

    const second = await turn(ownerA, 'Thanks, one more question', first.sessionId!);
    expect(second.sessionId).toBe(first.sessionId);
    const after = await transcript(first.sessionId!);
    expect(after).toHaveLength(before + 2);
    expect(after.slice(-2).map((row) => row.sender)).toEqual(['user', 'ai']);
  });

  itDb('a different customer in the same tenant gets 404 on a follow-up and the owner transcript is unchanged', async () => {
    const sessionId = await ownSession(ownerA, 1);
    await turn(ownerA, 'owner question', sessionId);
    const before = await transcript(sessionId);

    await expect(turn(otherB, 'injected-by-other-customer', sessionId)).rejects.toMatchObject({ statusCode: 404 });

    const after = await transcript(sessionId);
    expect(after).toEqual(before);
    expect(after.some((row) => row.message.includes('injected-by-other-customer'))).toBe(false);
  });

  itDb('a different customer gets 404 on the history of this session', async () => {
    const sessionId = await ownSession(ownerA, 1);
    await turn(ownerA, 'private question', sessionId);
    const { history } = await import('../src/services/aiAgent.service.js');
    await expect(history(sessionId, otherB)).rejects.toMatchObject({ statusCode: 404 });
  });

  itDb('a customer of another tenant cannot write into this session', async () => {
    const sessionId = await ownSession(ownerA, 1);
    await turn(ownerA, 'tenant one question', sessionId);
    const before = await transcript(sessionId);

    await expect(turn(tenantTwoUser, 'injected-cross-tenant', sessionId)).rejects.toMatchObject({ statusCode: 404 });

    expect(await transcript(sessionId)).toEqual(before);
  });

  itDb('the owner cannot write into a session row whose tenant does not match their tenant', async () => {
    const mismatched = await ownSession(ownerA, 2);
    await expect(turn(ownerA, 'owner but wrong tenant', mismatched)).rejects.toMatchObject({ statusCode: 404 });
    expect(await transcript(mismatched)).toHaveLength(0);
  });

  itDb('an unknown session id returns 404 and nothing is written', async () => {
    const before = await db.aiCopilotMessage.count({ where: { session: { user_id: ownerA } } });
    const sessionCount = await db.aiCopilotSession.count({ where: { user_id: ownerA } });

    await expect(turn(ownerA, 'hello', 2147480000)).rejects.toMatchObject({ statusCode: 404 });

    expect(await db.aiCopilotMessage.count({ where: { session: { user_id: ownerA } } })).toBe(before);
    expect(await db.aiCopilotSession.count({ where: { user_id: ownerA } })).toBe(sessionCount);
  });

  itDb('a closed session the owner owns is not reused: the turn starts a fresh thread', async () => {
    const closed = await ownSession(ownerA, 1, 'CLOSED');
    const before = await transcript(closed);

    const result = await turn(ownerA, 'start again', closed);

    expect(result.sessionId).toBeTruthy();
    expect(result.sessionId).not.toBe(closed);
    expect(await transcript(closed)).toEqual(before);
    const fresh = await db.aiCopilotSession.findUniqueOrThrow({ where: { id: result.sessionId! } });
    sessions.push(fresh.id);
    expect(fresh.user_id).toBe(ownerA);
    expect(fresh.status).toBe('ACTIVE');
  });

  itDb('a turn without a session id creates a new session owned by the caller', async () => {
    const result = await turn(otherB, 'fresh conversation');
    expect(result.sessionId).toBeTruthy();
    sessions.push(result.sessionId!);
    const row = await db.aiCopilotSession.findUniqueOrThrow({ where: { id: result.sessionId! } });
    expect(row.user_id).toBe(otherB);
    expect(row.tenant_id).toBe(1);
  });

  itDb('a customer with no tenant of their own can use the assistant under a request tenant and continue that session', async () => {
    const first = await inTenant(1, () => turn(tenantlessUser, 'Hello from a tenantless account'));
    expect(first.sessionId).toBeTruthy();
    sessions.push(first.sessionId!);
    const row = await db.aiCopilotSession.findUniqueOrThrow({ where: { id: first.sessionId! } });
    expect(row.tenant_id).toBe(1);
    const second = await inTenant(1, () => turn(tenantlessUser, 'Follow-up', first.sessionId!));
    expect(second.sessionId).toBe(first.sessionId);
  });

  itDb('a session created under one request tenant is not usable under another request tenant', async () => {
    const created = await inTenant(1, () => turn(tenantlessUser, 'tenant one thread'));
    sessions.push(created.sessionId!);
    const before = await transcript(created.sessionId!);
    await expect(inTenant(2, () => turn(tenantlessUser, 'cross-tenant follow-up', created.sessionId!))).rejects.toMatchObject({ statusCode: 404 });
    expect(await transcript(created.sessionId!)).toEqual(before);
  });

  itDb('the transcript-writing service refuses another customer session with 404', async () => {
    const sessionId = await ownSession(ownerA, 1);
    await expect(sendMessage(sessionId, 'injected-direct', { userId: otherB, roleName: 'CUSTOMER' })).rejects.toMatchObject({ statusCode: 404 });
    expect(await transcript(sessionId)).toHaveLength(0);
  });
});
