import { expect } from 'vitest';
import { describeDb, itDb, beforeAllDb, afterAllDb, tenantPrisma, TEST_SUPER_CONTEXT } from './dbGate.js';
import { withTenantContext } from '../src/config/database.js';
import {
  initiateCall,
  acceptCall,
  rejectCall,
  endCall,
  markCallMissed,
  listMyCallLogs,
  getCall,
} from '../src/services/webrtcCall.service.js';

const prisma = tenantPrisma();

// ---------------------------------------------------------------------------
// WMPC in-app WebRTC voice calls (session 35): call records + state machine
// behind the socket signaling layer (offer/answer/ICE relay lives in
// src/socket/index.ts). The browser dialer connects the media path
// peer-to-peer; WMPC records every call here.
// ---------------------------------------------------------------------------

const CALLER = 840001;
const CALLEE = 840002;
const STRANGER = 840003;

async function seedUsers() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const q = (tx as unknown as { $executeRawUnsafe: (s: string) => Promise<unknown> }).$executeRawUnsafe.bind(tx);
    await q(`INSERT INTO roles (id, name, updated_at) VALUES (9001, 'CUSTOMER', NOW()) ON CONFLICT DO NOTHING`);
    for (const [id, email] of [[CALLER, 'rtc-caller@example.com'], [CALLEE, 'rtc-callee@example.com'], [STRANGER, 'rtc-stranger@example.com']]) {
      await q(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, updated_at)
               VALUES (${id}, 1, '${email}', 'x', 'Call', 'User', (SELECT id FROM roles WHERE name = 'CUSTOMER' ORDER BY id LIMIT 1), NOW()) ON CONFLICT (id) DO NOTHING`);
    }
  });
}

function errOf(e: unknown) { return (e ?? {}) as { status?: number; code?: string; message?: string }; }

describeDb('WebRTC voice calls — records & state machine', () => {
  beforeAllDb(async () => {
    await seedUsers();
    await prisma.voiceCall.deleteMany({});
    await prisma.conversation.deleteMany({});
    await prisma.conversationParticipant.deleteMany({});
  });
  afterAllDb(async () => {
    await prisma.voiceCall.deleteMany({});
    await prisma.conversation.deleteMany({});
    await prisma.conversationParticipant.deleteMany({});
  });

  itDb('initiate → accept → end follows RINGING → ACTIVE → ENDED', async () => {
    const { call, conversationId } = await initiateCall(CALLER, CALLEE);
    expect(call.status).toBe('RINGING');
    expect(call.caller_id).toBe(CALLER);
    expect(call.callee_id).toBe(CALLEE);
    expect(conversationId).toBeDefined();

    const active = await acceptCall(CALLEE, call.id);
    expect(active.status).toBe('ACTIVE');

    const ended = await endCall(CALLER, call.id);
    expect(ended.status).toBe('ENDED');
    expect(ended.ended_at).toBeDefined();
  });

  itDb('reject and missed transitions are recorded', async () => {
    const a = await initiateCall(CALLER, CALLEE);
    const rejected = await rejectCall(CALLEE, a.call.id);
    expect(rejected.status).toBe('REJECTED');

    const b = await initiateCall(CALLER, CALLEE);
    const missed = await markCallMissed(b.call.id);
    expect(missed.status).toBe('MISSED');
  });

  itDb('only participants can mutate a call; strangers are rejected', async () => {
    const { call } = await initiateCall(CALLER, CALLEE);
    let err: any;
    try { await endCall(STRANGER, call.id); } catch (e) { err = e; }
    expect(errOf(err).code).toBe('FORBIDDEN');
    let err2: any;
    try { await getCall(call.id, STRANGER, 'CUSTOMER'); } catch (e) { err2 = e; }
    expect(errOf(err2).code).toBe('FORBIDDEN');
  });

  itDb('call logs include both directions and guard state races', async () => {
    const { call } = await initiateCall(CALLER, CALLEE);
    await acceptCall(CALLEE, call.id);
    // Accepting again races the guard.
    let err: any;
    try { await acceptCall(CALLEE, call.id); } catch (e) { err = e; }
    expect(errOf(err).code).toBe('CALL_STATE_CHANGED');
    await endCall(CALLER, call.id);

    const callerLogs = await listMyCallLogs(CALLER);
    const calleeLogs = await listMyCallLogs(CALLEE);
    expect(callerLogs.some((c) => c.id === call.id)).toBe(true);
    expect(calleeLogs.some((c) => c.id === call.id)).toBe(true);
  });

  itDb('self-calls are rejected', async () => {
    let err: any;
    try { await initiateCall(CALLER, CALLER); } catch (e) { err = e; }
    expect(errOf(err).code).toBe('INVALID_CALLEE');
  });
});

// ---- REST signal relay (native dialer, session 35 continuation) ----
import { relayCallSignal } from '../src/services/webrtcCall.service.js';

describeDb('WebRTC REST signal relay', () => {
  itDb('relays signals only between the call participants', async () => {
    const { call } = await initiateCall(CALLER, CALLEE);
    const relayed = await relayCallSignal(call.id, CALLER, 'offer', { type: 'offer', sdp: 'sdp' });
    expect(relayed.targetUserId).toBe(CALLEE);
    expect(relayed.kind).toBe('offer');

    let err: any;
    try { await relayCallSignal(call.id, STRANGER, 'ice', { candidate: 'x' }); } catch (e) { err = e; }
    expect(errOf(err).code).toBe('FORBIDDEN');

    let err2: any;
    try { await relayCallSignal(999999, CALLER, 'offer', null); } catch (e) { err2 = e; }
    expect(errOf(err2).code).toBe('CALL_NOT_FOUND');
  });
});
