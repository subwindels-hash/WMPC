// ============================================================
// WMPC — Session 40 acceptance suite:
// customer identification, Security PIN lifecycle and identification privacy.
//
// Real PostgreSQL, real RLS, real crypto (AES-256-GCM + HMAC under the master
// key). Nothing is stubbed at the security boundary: if a PIN could be read
// from the database in plaintext, or two accounts could share a Customer ID,
// these tests fail.
//
// AC map (see docs/ops/security-identity-payout-protection.md §9):
//   AC-01 every eligible account receives a unique 6-digit Customer ID + username
//   AC-02 the PIN rotates every 24h and invalidates the previous one
//   AC-03 concurrent account creation cannot duplicate Customer IDs
//   AC-06 no administrator can read a password or a reusable PIN
//   AC-10 repeated wrong PINs lock the factor; recovery/reset clears it
// ============================================================

import { expect } from 'vitest';
import { afterAllDb, beforeAllDb, describeDb, itDb, uniq, uniqueHandle, TEST_SUPER_CONTEXT } from './dbGate.js';
import { withTenantContext, withFreshTenantContext } from '../src/config/database.js';
import { hashPassword } from '../src/utils/hash.js';
import { register } from '../src/services/auth.service.js';
import {
  allocateCustomerId,
  changeMyUsername,
  ensureUserIdentity,
  getMyIdentity,
  locateAccountByIdentifiers,
} from '../src/services/identitySecurity/customerIdentity.service.js';
import {
  PIN_MAX_FAILED_ATTEMPTS,
  getMyPinStatus,
  issueSecurityPin,
  verifySecurityPin,
  viewMySecurityPin,
} from '../src/services/identitySecurity/securityPin.service.js';
import { issueStepUpToken, verifyStepUpToken } from '../src/services/identitySecurity/stepUp.service.js';
import { listSecurityAudit, verifySecurityAuditChain } from '../src/services/identitySecurity/securityAudit.service.js';

const TEST_PASSWORD = 'CorrectHorseBatteryStaple1!';
const EMAIL_PREFIX = 'sec-identity-';

/**
 * Every value the audit trail can actually carry about an event, without the
 * fingerprint material (event uids, entry hashes, timestamps).
 *
 * Why not `JSON.stringify(entries)`? A four-digit PIN will appear as a
 * substring of a 64-character hex hash by pure chance — roughly once per two
 * entries — so a whole-record substring test produces false failures that
 * teach people to ignore the test. What matters is that no field ever records
 * the PIN as a value.
 */
function auditFieldValues(entries: Array<Record<string, unknown>>): string[] {
  const values: string[] = [];
  const walk = (node: unknown): void => {
    if (node == null) return;
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if (typeof node === 'object') { Object.values(node as Record<string, unknown>).forEach(walk); return; }
    values.push(String(node));
  };
  for (const entry of entries) {
    walk({
      action: entry.action,
      outcome: entry.outcome,
      reason: entry.reason,
      caseRef: entry.caseRef,
      targetType: entry.targetType,
      targetCustomerId: entry.targetCustomerId,
      targetUsername: entry.targetUsername,
      metadata: entry.metadata,
    });
  }
  return values;
}

async function createUser(tag: string, options: { roleName?: 'CUSTOMER' | 'VENDOR'; password?: string; withIdentity?: boolean } = {}) {
  const email = `${EMAIL_PREFIX}${tag}-${uniq()}@example.test`;
  const passwordHash = await hashPassword(options.password ?? TEST_PASSWORD);
  return withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const role = await tx.role.upsert({
      where: { name: options.roleName ?? 'CUSTOMER' },
      update: {},
      create: { name: options.roleName ?? 'CUSTOMER', description: 'test role' },
    });
    // Usernames must satisfy the production rules (letters first, no dashes),
    // so the monotonic `uniq()` value is stripped to its digits and mixed with
    // random entropy — ids are recycled between test databases, usernames are
    // unique platform-wide.
    const identity = options.withIdentity === false ? null : {
      customerId: await allocateCustomerId(tx),
      // uniqueHandle(), not a head-slice of uniq(): the 18-char slice cut off the
      // appended random AND the counter, so users created in the same second
      // collided on users_username_key.
      username: uniqueHandle('sec'),
    };
    const user = await tx.user.create({
      data: {
        tenant_id: 1,
        email,
        password_hash: passwordHash,
        first_name: 'Security',
        last_name: 'Tester',
        country_code: 'NG',
        role_id: role.id,
        account_status: 'ACTIVE',
        email_verified: true,
        ...(identity ? { customer_id: identity.customerId, username: identity.username } : {}),
      },
    });
    return { userId: user.id, email, password: options.password ?? TEST_PASSWORD, customerId: identity?.customerId ?? null, username: identity?.username ?? null };
  });
}

describeDb('Customer identification, Security PIN and identification privacy (Session 40)', () => {
  const createdUserIds: number[] = [];

  beforeAllDb(async () => {
    process.env.SECRETS_MASTER_KEY = 'test-secrets-master-key-not-for-production';
  }, 60_000);

  afterAllDb(async () => {
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      // security_audit_events is append-only by trigger: its rows are evidence
      // and are deliberately not deleted. Everything else is test-scoped.
      await tx.paymentHold.deleteMany({ where: { user_id: { in: createdUserIds } } });
      await tx.payoutDestinationChange.deleteMany({ where: { user_id: { in: createdUserIds } } });
      await tx.supportAccessSession.deleteMany({ where: { target_user_id: { in: createdUserIds } } });
      await tx.supportVerificationChallenge.deleteMany({ where: { user_id: { in: createdUserIds } } });
      await tx.userSecurityPin.deleteMany({ where: { user_id: { in: createdUserIds } } });
      await tx.notification.deleteMany({ where: { user_id: { in: createdUserIds } } });
      await tx.walletLedger.deleteMany({ where: { wallet: { user_id: { in: createdUserIds } } } });
      await tx.wallet.deleteMany({ where: { user_id: { in: createdUserIds } } });
      await tx.user.deleteMany({ where: { id: { in: createdUserIds } } });
    });
    delete process.env.SECRETS_MASTER_KEY;
  }, 120_000);

  itDb('AC-01: a new account receives a unique 6-digit Customer ID and a username', async () => {
    const tag = uniq();
    const first = await register({
      email: `${EMAIL_PREFIX}ac01-${tag}@example.test`,
      password: TEST_PASSWORD,
      firstName: 'Ada',
      lastName: 'Okafor',
      roleName: 'CUSTOMER',
      countryCode: 'NG',
    });
    const second = await register({
      email: `${EMAIL_PREFIX}ac01-${uniq()}@example.test`,
      password: TEST_PASSWORD,
      firstName: 'Ada',
      lastName: 'Okafor',
      roleName: 'CUSTOMER',
      countryCode: 'NG',
    });
    createdUserIds.push(first.userId, second.userId);

    expect(first.customerId).toMatch(/^\d{6}$/);
    expect(second.customerId).toMatch(/^\d{6}$/);
    expect(first.customerId).not.toBe(second.customerId);
    expect(first.username).toMatch(/^[a-z][a-z0-9._]{2,19}$/);
    // Identical names must still resolve to two distinct usernames.
    expect(first.username).not.toBe(second.username);
    expect(first.securityPinExpiresAt).toBeTruthy();

    // The registration transaction issued a sealed PIN (never plaintext).
    const pin = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.userSecurityPin.findUnique({ where: { user_id: first.userId } }),
    );
    expect(pin).toBeTruthy();
    expect(pin!.pin_ciphertext).toMatch(/^v1:/);
    expect(pin!.pin_hmac).toMatch(/^[0-9a-f]{64}$/);
    expect(Object.values(pin!)).not.toContain(expect.stringMatching(/^\d{4}$/));

    // An explicitly requested username is honoured, and a taken one is refused.
    const requested = uniqueHandle('sec');
    const third = await register({
      email: `${EMAIL_PREFIX}ac01-${uniq()}@example.test`,
      password: TEST_PASSWORD,
      firstName: 'Bola',
      lastName: 'Ade',
      roleName: 'CUSTOMER',
      username: requested,
    });
    createdUserIds.push(third.userId);
    expect(third.username).toBe(requested);
    await expect(
      register({
        email: `${EMAIL_PREFIX}ac01-${uniq()}@example.test`,
        password: TEST_PASSWORD,
        firstName: 'Bola',
        lastName: 'Ade',
        roleName: 'CUSTOMER',
        username: requested,
      }),
    ).rejects.toMatchObject({ statusCode: 409 });
  });

  itDb('AC-02: the PIN rotates after 24 hours and the previous PIN stops working', async () => {
    const user = await createUser('ac02');
    createdUserIds.push(user.userId);

    const issued = await issueSecurityPin({ userId: user.userId, reason: 'INITIAL' });
    const firstPin = issued.pin;
    expect(firstPin).toMatch(/^\d{4}$/);
    await expect(verifySecurityPin({ userId: user.userId, pin: firstPin })).resolves.toMatchObject({ verified: true });

    // Age the PIN past its 24-hour window exactly as the clock would.
    await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.userSecurityPin.update({
        where: { user_id: user.userId },
        data: {
          issued_at: new Date(Date.now() - 25 * 60 * 60 * 1000),
          expires_at: new Date(Date.now() - 60 * 60 * 1000),
        },
      }),
    );

    // The stale PIN is refused (and a fresh one is minted as a side effect).
    await expect(verifySecurityPin({ userId: user.userId, pin: firstPin })).rejects.toMatchObject({ statusCode: 401 });

    const status = await getMyPinStatus(user.userId);
    expect(status.status).toBe('ACTIVE');
    expect(status.rotationDue).toBe(false);
    expect(status.rotationCount).toBeGreaterThanOrEqual(2);
    expect(status.expiresAt!.getTime()).toBeGreaterThan(Date.now() + 23 * 60 * 60 * 1000);
    // The status payload never contains the PIN itself.
    expect(JSON.stringify(status)).not.toMatch(/"pin"\s*:/);
  });

  itDb('AC-03: concurrent account creation cannot duplicate a Customer ID', async () => {
    const identities = await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      const wallets = await Promise.all(Array.from({ length: 12 }, () => allocateCustomerId(tx)));
      return wallets;
    });
    // Allocation inside one transaction is serial by the row lock.
    expect(new Set(identities).size).toBe(identities.length);
    expect(identities.every((id) => /^\d{6}$/.test(id))).toBe(true);

    // Concurrent REGISTRATIONS (separate connections) are also unique.
    const registrations = await Promise.all(
      Array.from({ length: 6 }, (_, i) =>
        register({
          email: `${EMAIL_PREFIX}ac03-${i}-${uniq()}@example.test`,
          password: TEST_PASSWORD,
          firstName: 'Concurrent',
          lastName: `User${i}`,
          roleName: 'CUSTOMER',
        }),
      ),
    );
    registrations.forEach((r) => createdUserIds.push(r.userId));
    const ids = registrations.map((r) => r.customerId);
    expect(new Set(ids).size).toBe(registrations.length);
    ids.forEach((id) => expect(id).toMatch(/^\d{6}$/));
  });

  itDb('binds a key replacement grant to its owner, purpose and selected license',async()=>{
    const user=await createUser('rotation');
    createdUserIds.push(user.userId);
    const licenseId=crypto.randomUUID();
    const grant=await issueStepUpToken({userId:user.userId,password:TEST_PASSWORD,purpose:'ROTATE_LICENSE_KEY',licenseId});
    expect(verifyStepUpToken(grant.token,'ROTATE_LICENSE_KEY')).toMatchObject({licenseId,userId:user.userId});
    expect(()=>verifyStepUpToken(grant.token,'REVEAL_LICENSE_KEY')).toThrow();
  });

  itDb('isolates a succession grant from ordinary rotation and key reveal', async () => {
    const user = await createUser('succession');
    createdUserIds.push(user.userId);
    const licenseId = crypto.randomUUID();
    const grant = await issueStepUpToken({ userId: user.userId, password: TEST_PASSWORD, purpose: 'LICENSE_SUCCESSION', licenseId });
    expect(grant.expiresIn).toBe(300);
    expect(verifyStepUpToken(grant.token, 'LICENSE_SUCCESSION')).toMatchObject({ licenseId, userId: user.userId });
    expect(() => verifyStepUpToken(grant.token, 'ROTATE_LICENSE_KEY')).toThrow();
    expect(() => verifyStepUpToken(grant.token, 'REVEAL_LICENSE_KEY')).toThrow();
  });

  itDb('binds personal transfer confirmation separately from organization succession', async () => {
    const user = await createUser('transfer');
    createdUserIds.push(user.userId);
    const licenseId = crypto.randomUUID();
    const grant = await issueStepUpToken({ userId: user.userId, password: TEST_PASSWORD, purpose: 'LICENSE_TRANSFER', licenseId });
    expect(verifyStepUpToken(grant.token, 'LICENSE_TRANSFER')).toMatchObject({ licenseId, userId: user.userId });
    expect(() => verifyStepUpToken(grant.token, 'LICENSE_SUCCESSION')).toThrow();
  });

  itDb('AC-06: no administrator can read a password or a reusable PIN', async () => {
    const user = await createUser('ac06');
    createdUserIds.push(user.userId);
    const issued = await issueSecurityPin({ userId: user.userId, reason: 'INITIAL' });

    // The PIN is only revealed to its OWNER after a purpose-bound re-auth.
    await expect(viewMySecurityPin({ userId: user.userId })).rejects.toMatchObject({ statusCode: 401 });

    const wrongPurpose = await issueStepUpToken({
      userId: user.userId,
      password: TEST_PASSWORD,
      purpose: 'PAYOUT_DESTINATION_CHANGE',
    });
    await expect(
      viewMySecurityPin({ userId: user.userId, stepUpToken: wrongPurpose.token }),
    ).rejects.toMatchObject({ statusCode: 401 });

    const grant = await issueStepUpToken({ userId: user.userId, password: TEST_PASSWORD, purpose: 'VIEW_SECURITY_PIN' });
    const revealed = await viewMySecurityPin({ userId: user.userId, stepUpToken: grant.token });
    expect(revealed.pin).toMatch(/^\d{4}$/);

    // A step-up token minted by someone else is useless for this account.
    const other = await createUser('ac06b');
    createdUserIds.push(other.userId);
    await expect(
      viewMySecurityPin({ userId: user.userId, stepUpToken: grant.token }),
    ).resolves.toBeTruthy();
    const strangerGrant = await issueStepUpToken({ userId: other.userId, password: TEST_PASSWORD, purpose: 'VIEW_SECURITY_PIN' });
    await expect(
      viewMySecurityPin({ userId: user.userId, stepUpToken: strangerGrant.token }),
    ).rejects.toMatchObject({ statusCode: 401 });

    // The immutable audit trail records the view WITHOUT the value.
    const audit = await listSecurityAudit({ targetId: user.userId, targetType: 'user', limit: 50 });
    const viewEvents = audit.entries.filter((e) => e.action === 'SECURITY_PIN_VIEWED');
    expect(viewEvents.length).toBeGreaterThan(0);
    const fieldValues = auditFieldValues(audit.entries as unknown as Array<Record<string, unknown>>);
    expect(fieldValues).not.toContain(issued.pin);
    expect(fieldValues).not.toContain(revealed.pin);
    expect(JSON.stringify(audit.entries).toLowerCase()).not.toContain(TEST_PASSWORD.toLowerCase());

    // The trail is hash-chained and verifiable.
    const chain = await verifySecurityAuditChain(2000);
    expect(chain.intact).toBe(true);
  });

  itDb('AC-10: repeated wrong PINs lock the factor and never reveal the PIN', async () => {
    const user = await createUser('ac10');
    createdUserIds.push(user.userId);
    const issued = await issueSecurityPin({ userId: user.userId, reason: 'INITIAL' });
    const wrongPin = issued.pin === '0000' ? '1111' : '0000';

    for (let i = 1; i < PIN_MAX_FAILED_ATTEMPTS; i += 1) {
      await expect(verifySecurityPin({ userId: user.userId, pin: wrongPin })).rejects.toMatchObject({ statusCode: 401 });
    }
    await expect(verifySecurityPin({ userId: user.userId, pin: wrongPin })).rejects.toMatchObject({ statusCode: 423 });

    const status = await getMyPinStatus(user.userId);
    expect(status.status).toBe('LOCKED');
    expect(status.lockedUntil).toBeTruthy();

    // Even the correct PIN cannot be used while the factor is locked.
    await expect(verifySecurityPin({ userId: user.userId, pin: issued.pin })).rejects.toMatchObject({ statusCode: 423 });

    const audit = await listSecurityAudit({ targetId: user.userId, targetType: 'user', limit: 100 });
    expect(audit.entries.some((e) => e.action === 'SECURITY_PIN_LOCKED')).toBe(true);
    expect(auditFieldValues(audit.entries as unknown as Array<Record<string, unknown>>)).not.toContain(issued.pin);
  });

  itDb('identifiers: controlled username change, cooldown, and masked staff lookup', async () => {
    const user = await createUser('uname');
    createdUserIds.push(user.userId);
    // A 7-char prefix left only the top 6 timestamp digits — stable for hours,
    // so this collided on every second call. uniqueHandle() keeps the counter.
    const newName = uniqueHandle('renamed');

    const first = await changeMyUsername({ userId: user.userId, username: newName });
    expect(first.changed).toBe(true);
    expect(first.identity.username).toBe(newName);
    expect(first.identity.canChangeUsername).toBe(false);

    // Cooldown blocks a second immediate change (controlled rules).
    await expect(
      changeMyUsername({ userId: user.userId, username: uniqueHandle('again') }),
    ).rejects.toMatchObject({ statusCode: 429 });

    const identity = await getMyIdentity(user.userId);
    expect(identity.customerId).toBe(user.customerId);
    expect(identity.nextUsernameChangeAt).toBeTruthy();

    // Staff lookup masks contact data and demands a challenge.
    const found = await locateAccountByIdentifiers({ customerId: user.customerId!, username: newName });
    expect(found).toBeTruthy();
    expect(found!.requiresChallenge).toBe(true);
    expect(found!.emailMasked).toContain('*');
    expect(found!.emailMasked).not.toContain(user.email);
    expect(JSON.stringify(found)).not.toMatch(/password|pin/i);
  });

  itDb('a legacy account without identifiers is backfilled on first read', async () => {
    const user = await createUser('legacy', { withIdentity: false });
    createdUserIds.push(user.userId);
    const identity = await ensureUserIdentity(user.userId);
    expect(identity.customerId).toMatch(/^\d{6}$/);
    expect(identity.username).toMatch(/^[a-z0-9._]+$/);
  });
});
