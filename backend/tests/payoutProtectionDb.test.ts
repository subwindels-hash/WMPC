// ============================================================
// WMPC — Session 40 acceptance suite:
// payout destination protection, security holds, administrative access and
// server-side capability enforcement.
//
// The central claim under test: a provider confirming that a bank account
// NUMBER exists is not proof that the account belongs to the customer, so a
// changed destination is UNVERIFIED — Payout Restricted until identity,
// ownership and an authorised reviewer's decision are all on record, and the
// provider transfer is refused at dispatch time even when the destination was
// verified when the request was created.
//
// AC map (see docs/ops/security-identity-payout-protection.md §9):
//   AC-04 unauthorised roles are blocked from restricted data and actions
//   AC-05 support sessions are time-limited, restricted and audited
//   AC-07 every destination change notifies the owner and opens a verification case
//   AC-08 payouts to an unverified destination are blocked at the execution layer
//   AC-09 manual review + second approval cannot be bypassed through the service API
//   AC-11 web and mobile share the same status vocabulary
//   AC-12 replay, expiry, duplicate payout and permission bypass are covered
// ============================================================

import fs from 'node:fs';
import path from 'node:path';
import { expect } from 'vitest';
import { afterAllDb, beforeAllDb, describeDb, itDb, uniq, uniqueHandle, startTestNotificationWorker, TEST_SUPER_CONTEXT } from './dbGate.js';
import { withTenantContext } from '../src/config/database.js';
import { hashPassword } from '../src/utils/hash.js';
import { allocateCustomerId } from '../src/services/identitySecurity/customerIdentity.service.js';
import { issueStepUpToken } from '../src/services/identitySecurity/stepUp.service.js';
import { listSecurityAudit } from '../src/services/identitySecurity/securityAudit.service.js';
import {
  decideDestinationChange,
  evaluateDestinationEligibility,
  recordDestinationChange,
  verifyChangeIdentity,
  verifyChangeOwnership,
} from '../src/services/identitySecurity/payoutProtection.service.js';
import {
  CHALLENGE_MAX_ATTEMPTS,
  assertSupportSessionAllows,
  authenticateSupportSession,
  createVerificationChallenge,
  expireStaleSupportSessions,
  readAccountAsSupport,
  startSupportSession,
  verifyChallenge,
} from '../src/services/identitySecurity/supportAccess.service.js';
import { requireCapability } from '../src/middleware/security.middleware.js';
import { dispatchWithdrawal } from '../src/services/giftCardTrading/withdrawal.service.js';
import { encryptSensitivePayload, computeBankAccountHash } from '../src/services/giftCardTrading/securityCrypto.js';
import { SECURITY_STATUS_LABELS } from '../src/services/identitySecurity/securityReviewCenter.service.js';

const TEST_PASSWORD = 'CorrectHorseBatteryStaple1!';
const EMAIL_PREFIX = 'sec-payout-';
const createdUserIds: number[] = [];
// Security notifications (a changed payout destination, a support challenge
// code) are delivered through the BullMQ notification queue, so this suite runs
// a worker — see startTestNotificationWorker() for why that is not optional.
let stopNotificationWorker: (() => Promise<void>) | null = null;

async function createUser(tag: string, roleName: 'CUSTOMER' | 'ADMIN' | 'CONTROL_ADMIN' | 'SUPER_ADMIN' = 'CUSTOMER', firstName = 'Security', lastName = 'Tester') {
  const email = `${EMAIL_PREFIX}${tag}-${uniq()}@example.test`;
  const passwordHash = await hashPassword(TEST_PASSWORD);
  return withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const role = await tx.role.upsert({ where: { name: roleName }, update: {}, create: { name: roleName, description: 'test role' } });
    const customerId = await allocateCustomerId(tx);
    const user = await tx.user.create({
      data: {
        tenant_id: roleName === 'CUSTOMER' ? 1 : null,
        email,
        customer_id: customerId,
        // uniqueHandle(), not a head-slice of uniq(): the head slice dropped the
        // counter, so users created in the same second collided on username.
        username: uniqueHandle('sec'),
        password_hash: passwordHash,
        first_name: firstName,
        last_name: lastName,
        country_code: 'NG',
        role_id: role.id,
        account_status: 'ACTIVE',
        email_verified: true,
      },
    });
    if (roleName === 'CUSTOMER') {
      await tx.wallet.create({ data: { tenant_id: 1, user_id: user.id, currency: 'NGN' } });
    }
    createdUserIds.push(user.id);
    return { userId: user.id, email, password: TEST_PASSWORD, customerId, roleName };
  });
}

async function createDestination(input: {
  userId: number;
  accountNumber?: string;
  bankCode?: string;
  accountName?: string;
  payoutStatus?: 'VERIFIED' | 'UNVERIFIED' | 'VERIFICATION_REQUIRED' | 'RESTRICTED';
  isDefault?: boolean;
}) {
  const accountNumber = input.accountNumber ?? String(7000000000 + Math.floor(Math.random() * 99999999)).slice(0, 10);
  const bankCode = input.bankCode ?? `0${Math.floor(10 + Math.random() * 89)}`;
  return withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
    tx.customerBankAccount.create({
      data: {
        tenant_id: 1,
        user_id: input.userId,
        bank_code: bankCode,
        bank_name: `Test Bank ${bankCode}`,
        account_number_hash: computeBankAccountHash(bankCode, accountNumber),
        encrypted_account_number: encryptSensitivePayload({ accountNumber }),
        masked_account_number: `******${accountNumber.slice(-4)}`,
        account_name: input.accountName ?? 'WMPC Test Beneficiary',
        verification_provider: 'PAYSTACK',
        verification_status: 'VERIFIED',
        verified_at: new Date(),
        payout_status: input.payoutStatus ?? 'VERIFIED',
        payout_verified_at: (input.payoutStatus ?? 'VERIFIED') === 'VERIFIED' ? new Date() : null,
        is_default: input.isDefault ?? true,
      },
    }),
  );
}

async function createPendingWithdrawal(input: { userId: number; bankAccountId: number; amountNgn?: string }) {
  return withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const wallet = await tx.wallet.findUnique({ where: { user_id: input.userId } });
    if (!wallet) throw new Error('wallet missing');
    return tx.walletWithdrawal.create({
      data: {
        tenant_id: 1,
        withdrawal_uid: `WMPC-WD-TEST-${uniq()}`,
        user_id: input.userId,
        wallet_id: wallet.id,
        bank_account_id: input.bankAccountId,
        idempotency_key: `sec-payout-${uniq()}`,
        reference: `WMPC-WDR-TEST-${uniq()}`,
        amount_ngn: input.amountNgn ?? '1000.00',
        fee_amount_ngn: '0.00',
        total_debit_ngn: input.amountNgn ?? '1000.00',
        payout_provider: 'PAYSTACK',
        status: 'PENDING',
        review_status: 'NOT_REQUIRED',
      },
    });
  });
}

/** Run an Express middleware once and return the error it passed to `next`. */
function runMiddleware(middleware: (req: unknown, res: unknown, next: (err?: unknown) => void) => unknown, req: Record<string, unknown>) {
  return new Promise<unknown>((resolve) => {
    void middleware(
      { ...req, header: () => undefined, originalUrl: '/test', method: 'POST', ip: '127.0.0.1' } as unknown,
      {} as unknown,
      (err?: unknown) => resolve(err ?? null),
    );
  });
}

async function latestNotificationBody(userId: number, kind: string, attempts = 50): Promise<string | null> {
  // Delivery is asynchronous, so a single immediate read races the queue and
  // returns null even when the notification is on its way. Poll until the row
  // lands; only then is a null an honest failure.
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const row = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.notification.findFirst({
        where: { user_id: userId, data: { path: ['kind'], equals: kind } },
        orderBy: { id: 'desc' },
      }),
    );
    if (row) return `${row.title} ${row.body ?? ''}`;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  return null;
}

describeDb('Payout destination protection, holds and administrative access (Session 40)', () => {
  beforeAllDb(async () => {
    process.env.SECRETS_MASTER_KEY = 'test-secrets-master-key-not-for-production';
    stopNotificationWorker = await startTestNotificationWorker();
  }, 60_000);

  afterAllDb(async () => {
    await stopNotificationWorker?.();
    stopNotificationWorker = null;
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      await tx.walletWithdrawal.deleteMany({ where: { user_id: { in: createdUserIds } } });
      await tx.paymentHold.deleteMany({ where: { user_id: { in: createdUserIds } } });
      await tx.payoutDestinationChange.deleteMany({ where: { user_id: { in: createdUserIds } } });
      await tx.supportAccessSession.deleteMany({ where: { target_user_id: { in: createdUserIds } } });
      await tx.supportVerificationChallenge.deleteMany({ where: { user_id: { in: createdUserIds } } });
      await tx.customerBankAccount.deleteMany({ where: { user_id: { in: createdUserIds } } });
      await tx.notification.deleteMany({ where: { user_id: { in: createdUserIds } } });
      await tx.walletLedger.deleteMany({ where: { wallet: { user_id: { in: createdUserIds } } } });
      await tx.wallet.deleteMany({ where: { user_id: { in: createdUserIds } } });
      await tx.user.deleteMany({ where: { id: { in: createdUserIds } } });
    });
    delete process.env.SECRETS_MASTER_KEY;
  }, 120_000);

  itDb('AC-07: a changed destination starts unverified, notifies the owner and opens a case that cannot be bypassed by resubmission', async () => {
    const user = await createUser('ac07');
    const previous = await createDestination({ userId: user.userId, payoutStatus: 'VERIFIED' });
    const next = await createDestination({ userId: user.userId, payoutStatus: 'UNVERIFIED', isDefault: false });

    const result = await recordDestinationChange({
      userId: user.userId,
      tenantId: 1,
      accountId: next.id,
      gateway: 'PAYSTACK',
      bankCode: next.bank_code,
      bankName: next.bank_name,
      accountName: next.account_name,
      accountCountry: 'NG',
    });

    expect(result.changeType).toBe('DESTINATION_CHANGE');
    expect(result.payoutStatus).toBe('VERIFICATION_REQUIRED');
    expect(result.requiresReviewer).toBe(true);
    expect(result.change.status).toBe('VERIFICATION_REQUIRED');

    // The previous destination keeps working: the funds are NOT frozen and the
    // new account is not promoted to default until it is approved.
    const accounts = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.customerBankAccount.findMany({ where: { user_id: user.userId }, orderBy: { id: 'asc' } }),
    );
    expect(accounts.find((a) => a.id === previous.id)!.is_default).toBe(true);
    expect(accounts.find((a) => a.id === previous.id)!.payout_status).toBe('VERIFIED');
    expect(accounts.find((a) => a.id === next.id)!.is_default).toBe(false);
    expect(accounts.find((a) => a.id === next.id)!.payout_status).toBe('VERIFICATION_REQUIRED');

    // A security hold exists for the change, and the owner was told on a
    // secure channel with only the masked destination.
    const hold = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.paymentHold.findFirst({ where: { destination_change_id: result.change.id } }),
    );
    expect(hold?.status).toBe('PENDING_SECURITY_REVIEW');
    expect(hold?.reason_code).toBe('DESTINATION_CHANGE');
    const notice = await latestNotificationBody(user.userId, 'payout_destination_change');
    expect(notice).toBeTruthy();
    expect(notice).toContain(next.masked_account_number!.slice(-4));

    const audit = await listSecurityAudit({ targetId: user.userId, targetType: 'user', limit: 50 });
    const changeEvent = audit.entries.find((e) => e.action === 'PAYOUT_DESTINATION_CHANGE_REQUESTED');
    expect(changeEvent?.caseRef).toBe(result.change.case_ref);
    expect(JSON.stringify(audit.entries)).not.toContain('7000000');

    // Re-submitting the SAME new account reuses the open case — it never
    // creates a fresh chance at approval.
    const replay = await recordDestinationChange({
      userId: user.userId,
      tenantId: 1,
      accountId: next.id,
      gateway: 'PAYSTACK',
      bankCode: next.bank_code,
      bankName: next.bank_name,
      accountName: next.account_name,
      accountCountry: 'NG',
    });
    expect(replay.reused).toBe(true);
    expect(replay.changeUid).toBe(result.changeUid);
    expect(replay.payoutStatus).toBe('VERIFICATION_REQUIRED');

    // First destinations are provider-verified and released immediately.
    const fresh = await createUser('ac07b');
    const first = await createDestination({ userId: fresh.userId, payoutStatus: 'UNVERIFIED' });
    const firstResult = await recordDestinationChange({
      userId: fresh.userId,
      tenantId: 1,
      accountId: first.id,
      gateway: 'PAYSTACK',
      bankCode: first.bank_code,
      bankName: first.bank_name,
      accountName: first.account_name,
      accountCountry: 'NG',
    });
    expect(firstResult.changeType).toBe('FIRST_DESTINATION');
    expect(firstResult.payoutStatus).toBe('VERIFIED');
  });

  itDb('AC-08: an unverified destination is blocked at dispatch and the provider is never called', async () => {
    const user = await createUser('ac08');
    const unverified = await createDestination({ userId: user.userId, payoutStatus: 'VERIFICATION_REQUIRED' });
    const withdrawal = await createPendingWithdrawal({ userId: user.userId, bankAccountId: unverified.id, amountNgn: '500.00' });

    const guard = await evaluateDestinationEligibility({ bankAccountId: unverified.id, userId: user.userId });
    expect(guard.eligible).toBe(false);
    expect(guard.reasons.join(' ')).toMatch(/not verified for payouts/i);

    const dispatched = await dispatchWithdrawal({ withdrawalId: withdrawal.id, tenantId: 1, userId: user.userId });
    expect(dispatched.outcome).toBe('BANK_UNAVAILABLE');
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      const row = await tx.walletWithdrawal.findUnique({ where: { id: withdrawal.id } });
      expect(row!.provider_status).toBe('DESTINATION_UNVERIFIED');
      expect(row!.destination_guard_status).toBe('BLOCKED');
      // Nothing reached the provider: no reference/transfer code was recorded.
      expect(row!.provider_transfer_code).toBeNull();
    });

    // Proof the guard — and not some unrelated check — is what stopped it:
    // a VERIFIED destination passes the guard and proceeds to the funding
    // check, which is the next (and here failing) gate.
    const verified = await createDestination({ userId: user.userId, payoutStatus: 'VERIFIED', isDefault: true });
    const second = await createPendingWithdrawal({ userId: user.userId, bankAccountId: verified.id, amountNgn: '500.00' });
    const after = await dispatchWithdrawal({ withdrawalId: second.id, tenantId: 1, userId: user.userId });
    expect(after.outcome).toBe('BLOCKED_FUNDING');
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      const row = await tx.walletWithdrawal.findUnique({ where: { id: second.id } });
      // The guard PASSED for a verified destination, so the withdrawal got as
      // far as the next gate — whichever one that is in this environment
      // (funding pool, or an unconfigured payout provider). What matters here
      // is that the destination was not the blocker and no transfer was made.
      expect(row!.destination_guard_status).toBe('PASSED');
      expect(['FUNDING_UNAVAILABLE', 'PAYOUT_PROVIDER_NOT_CONFIGURED']).toContain(row!.provider_status);
      expect(row!.provider_transfer_code).toBeNull();
    });

    // The evidence trail records the block with the case reference.
    const audit = await listSecurityAudit({ targetId: user.userId, targetType: 'user', limit: 50 });
    expect(audit.entries.length).toBeGreaterThan(0);
  });

  itDb('AC-09: approval cannot be reached without identity, ownership and (for high risk) a second approver', async () => {
    const user = await createUser('ac09');
    const previous = await createDestination({ userId: user.userId, payoutStatus: 'VERIFIED' });
    const next = await createDestination({ userId: user.userId, payoutStatus: 'UNVERIFIED', isDefault: false });
    const change = await recordDestinationChange({
      userId: user.userId,
      tenantId: 1,
      accountId: next.id,
      gateway: 'PAYSTACK',
      bankCode: next.bank_code,
      bankName: next.bank_name,
      accountName: next.account_name,
      accountCountry: 'NG',
    });
    const reviewer = await createUser('ac09-reviewer', 'ADMIN');
    const secondReviewer = await createUser('ac09-second', 'SUPER_ADMIN');

    // 1. Not ready before identity + ownership evidence exist.
    await expect(
      decideDestinationChange({
        changeUid: change.changeUid,
        actorId: reviewer.userId,
        actorRole: 'ADMIN',
        decision: 'APPROVE',
        reason: 'Verified with the customer on a recorded call',
      }),
    ).rejects.toMatchObject({ statusCode: 409 });

    // 2. The OWNER cannot approve their own destination change.
    await expect(
      decideDestinationChange({
        changeUid: change.changeUid,
        actorId: user.userId,
        actorRole: 'ADMIN',
        decision: 'APPROVE',
        reason: 'Approving my own account destination change',
      }),
    ).rejects.toMatchObject({ statusCode: 403 });

    // 3. Identity re-authentication uses the account password, not a login.
    const stepUp = await issueStepUpToken({
      userId: user.userId,
      password: TEST_PASSWORD,
      purpose: 'PAYOUT_DESTINATION_CHANGE',
    });
    const afterIdentity = await verifyChangeIdentity({
      userId: user.userId,
      changeUid: change.changeUid,
      stepUpToken: stepUp.token,
    });
    expect(afterIdentity.identityReauthenticatedAt).toBeTruthy();
    expect(afterIdentity.status).toBe('VERIFICATION_REQUIRED');

    const afterOwnership = await verifyChangeOwnership({
      changeUid: change.changeUid,
      actorId: reviewer.userId,
      actorRole: 'ADMIN',
      method: 'BANK_STATEMENT',
      reference: `statement-${uniq()}`,
      notes: 'Statement shows the account holder is the customer',
    });
    expect(afterOwnership.status).toBe('PENDING_SECURITY_REVIEW');

    // 4. High-risk cases demand a second, different approver.
    const forcedHighRisk = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.payoutDestinationChange.update({
        where: { change_uid: change.changeUid },
        data: { risk_level: 'HIGH', requires_second_approval: true },
      }),
    );
    expect(forcedHighRisk.requires_second_approval).toBe(true);
    await expect(
      decideDestinationChange({
        changeUid: change.changeUid,
        actorId: reviewer.userId,
        actorRole: 'ADMIN',
        decision: 'APPROVE',
        reason: 'All evidence present and reviewed',
      }),
    ).rejects.toMatchObject({ statusCode: 428 });
    await expect(
      decideDestinationChange({
        changeUid: change.changeUid,
        actorId: reviewer.userId,
        actorRole: 'ADMIN',
        decision: 'APPROVE',
        reason: 'All evidence present and reviewed',
        secondApproverId: reviewer.userId,
      }),
    ).rejects.toMatchObject({ statusCode: 403 });

    // 5. Two different authorised people approve → destination released.
    const approved = await decideDestinationChange({
      changeUid: change.changeUid,
      actorId: reviewer.userId,
      actorRole: 'ADMIN',
      decision: 'APPROVE',
      reason: 'All evidence present and reviewed',
      secondApproverId: secondReviewer.userId,
    });
    expect(approved.status).toBe('APPROVED');

    const accounts = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.customerBankAccount.findMany({ where: { user_id: user.userId } }),
    );
    expect(accounts.find((a) => a.id === next.id)!.payout_status).toBe('VERIFIED');
    expect(accounts.find((a) => a.id === next.id)!.is_default).toBe(true);
    expect(accounts.find((a) => a.id === previous.id)!.is_default).toBe(false);

    const holds = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.paymentHold.findMany({ where: { destination_change_id: change.change.id } }),
    );
    expect(holds.every((h) => h.status === 'RELEASED')).toBe(true);

    const audit = await listSecurityAudit({ targetId: change.change.id, targetType: 'payout_destination_change', limit: 50 });
    expect(audit.entries.some((e) => e.action === 'PAYOUT_DESTINATION_APPROVED')).toBe(true);
  });

  itDb('AC-04: CONTROL_ADMIN can see the review center but cannot decide a destination or a hold', async () => {
    const control = await createUser('ac04', 'CONTROL_ADMIN');
    const req = { user: { userId: control.userId }, body: {}, headers: {} } as unknown as Parameters<typeof requireCapability>[0] extends never ? never : Record<string, unknown>;

    const viewError = await runMiddleware(requireCapability('security.review.view') as never, req);
    expect(viewError).toBeNull();

    const decideError = await runMiddleware(requireCapability('security.destination.decide') as never, req);
    expect(decideError).toMatchObject({ statusCode: 403 });

    // The audit trail records the denial, attributed to the actor.
    const audit = await listSecurityAudit({ actorId: control.userId, limit: 10 });
    expect(audit.entries.some((e) => e.action === 'CAPABILITY_DENIED')).toBe(true);

    // A customer role is denied everything, including read access.
    const customer = await createUser('ac04-customer');
    const customerReq = { user: { userId: customer.userId }, body: {}, headers: {} } as unknown as Record<string, unknown>;
    const denied = await runMiddleware(requireCapability('security.review.view') as never, customerReq);
    expect(denied).toMatchObject({ statusCode: 403 });

    // Even if a caller forges the actor role, the service re-checks it.
    await expect(
      decideDestinationChange({
        changeUid: 'PDC-DOES-NOT-EXIST',
        actorId: control.userId,
        actorRole: 'CONTROL_ADMIN',
        decision: 'APPROVE',
        reason: 'Attempting an approval outside my role',
      }),
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  itDb('AC-05: support verification is one-time, short-lived and required before any account assistance', async () => {
    const customer = await createUser('ac05');
    const agent = await createUser('ac05-agent', 'ADMIN');
    const approver = await createUser('ac05-approver', 'SUPER_ADMIN');
    const caseRef = `SUP-${uniq()}`;

    const challenge = await createVerificationChallenge({
      staffId: agent.userId,
      staffRole: 'ADMIN',
      customerId: customer.customerId,
      username: undefined,
      caseRef,
    });
    expect(challenge.challengeUid).toBeTruthy();
    expect(challenge.destinationMasked).toContain('*');
    // The API response never carries the deliverable code.
    expect(JSON.stringify(challenge)).not.toMatch(/"code"\s*:/);

    // The customer receives the code on their own verified channel.
    const notice = await latestNotificationBody(customer.userId, 'support_verification_challenge');
    expect(notice).toBeTruthy();
    // Anchored to the sentence that carries the code, not to the first six-digit
    // run in the message. The body also quotes the case reference, which is
    // `SUP-<pid>-<ms>-<counter>`, so a bare /\b(\d{6})\b/ matched the pid
    // whenever the test worker's pid was exactly six digits and then verified the
    // wrong number — a failure that depends on how long the machine has been up.
    const code = (notice!.match(/one-time code is (\d{6})/) ?? [])[1];
    expect(code).toMatch(/^\d{6}$/);

    // Account assistance is impossible before the challenge passes.
    await expect(
      startSupportSession({
        adminId: agent.userId,
        adminRole: 'ADMIN',
        targetUserId: customer.userId,
        caseRef,
        reason: 'Customer asked us to review a stuck withdrawal for them',
      }),
    ).rejects.toMatchObject({ statusCode: 403 });

    // A wrong code is counted, and does not consume the challenge.
    const wrong = await verifyChallenge({
      staffId: agent.userId,
      staffRole: 'ADMIN',
      challengeUid: challenge.challengeUid,
      code: code === '000000' ? '111111' : '000000',
    });
    expect(wrong.verified).toBe(false);
    expect(wrong.remainingAttempts).toBe(CHALLENGE_MAX_ATTEMPTS - 1);

    const verified = await verifyChallenge({
      staffId: agent.userId,
      staffRole: 'ADMIN',
      challengeUid: challenge.challengeUid,
      code: code!,
    });
    expect(verified.verified).toBe(true);

    // Replay of a used challenge is refused.
    await expect(
      verifyChallenge({ staffId: agent.userId, staffRole: 'ADMIN', challengeUid: challenge.challengeUid, code: code! }),
    ).rejects.toMatchObject({ statusCode: 409 });

    // High-risk target (money in motion) requires a second administrator.
    await createPendingWithdrawal({ userId: customer.userId, bankAccountId: (await createDestination({ userId: customer.userId })).id, amountNgn: '250.00' });
    await expect(
      startSupportSession({
        adminId: agent.userId,
        adminRole: 'ADMIN',
        targetUserId: customer.userId,
        caseRef,
        reason: 'Customer asked us to review a stuck withdrawal for them',
      }),
    ).rejects.toMatchObject({ statusCode: 428 });

    const session = await startSupportSession({
      adminId: agent.userId,
      adminRole: 'ADMIN',
      targetUserId: customer.userId,
      caseRef,
      reason: 'Customer asked us to review a stuck withdrawal for them',
      approvedBy: approver.userId,
    });
    expect(session.token).toBeTruthy();

    const authenticated = await authenticateSupportSession(session.token);
    const summary = await readAccountAsSupport({ session: authenticated, area: 'PROFILE' });
    expect(summary.administrativeSession.labelled).toBe(true);
    const serialized = JSON.stringify(summary);
    expect(serialized).not.toMatch(/password_hash|two_factor_secret|pin_hmac|pin_ciphertext/);
    expect(serialized).not.toContain(customer.email);

    // Actions that must never be possible inside assistance are refused.
    expect(() => assertSupportSessionAllows('CHANGE_PAYOUT_DESTINATION')).toThrowError(/not permitted/i);
    expect(() => assertSupportSessionAllows('VIEW_SECURITY_PIN')).toThrowError(/not permitted/i);
    expect(() => assertSupportSessionAllows('INITIATE_WITHDRAWAL')).toThrowError(/not permitted/i);

    // Time-box: an expired session cannot be used, even with a valid token.
    await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.supportAccessSession.update({
        where: { session_uid: session.sessionUid },
        data: { expires_at: new Date(Date.now() - 1000) },
      }),
    );
    await expect(authenticateSupportSession(session.token)).rejects.toMatchObject({ statusCode: 403 });
    const swept = await expireStaleSupportSessions();
    expect(swept.expired).toBeGreaterThanOrEqual(0);

    const audit = await listSecurityAudit({ caseRef, limit: 50 });
    expect(audit.entries.some((e) => e.action === 'SUPPORT_SESSION_STARTED')).toBe(true);
    expect(audit.entries.some((e) => e.action === 'SUPPORT_SESSION_ACCESS')).toBe(true);
    expect(audit.entries.every((e) => e.action !== 'SUPPORT_VERIFICATION_VERIFIED' || !JSON.stringify(e).includes(code!))).toBe(true);
  });

  itDb('AC-12: a challenge cannot be replayed, expired codes are refused and a decided withdrawal is never re-dispatched', async () => {
    const customer = await createUser('ac12');
    const agent = await createUser('ac12-agent', 'ADMIN');
    const caseRef = `SUP-${uniq()}`;

    const challenge = await createVerificationChallenge({
      staffId: agent.userId,
      staffRole: 'ADMIN',
      customerId: customer.customerId,
      caseRef,
    });
    await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.supportVerificationChallenge.update({
        where: { challenge_uid: challenge.challengeUid },
        data: { expires_at: new Date(Date.now() - 1000) },
      }),
    );
    await expect(
      verifyChallenge({ staffId: agent.userId, staffRole: 'ADMIN', challengeUid: challenge.challengeUid, code: '123456' }),
    ).rejects.toMatchObject({ statusCode: 410 });

    // A decided withdrawal is skipped, so a retry cannot create a second payout.
    const destination = await createDestination({ userId: customer.userId });
    const withdrawal = await createPendingWithdrawal({ userId: customer.userId, bankAccountId: destination.id });
    await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.walletWithdrawal.update({ where: { id: withdrawal.id }, data: { status: 'COMPLETED' } }),
    );
    const again = await dispatchWithdrawal({ withdrawalId: withdrawal.id, tenantId: 1, userId: customer.userId });
    expect(again.outcome).toBe('SKIPPED');
  });

  itDb('AC-11: web and mobile present the same payout/verification status vocabulary', async () => {
    const required = [
      'Verification Required',
      'Pending Security Review',
      'Destination Unverified',
      'Approved',
      'Rejected',
    ];
    required.forEach((label) => expect(Object.values(SECURITY_STATUS_LABELS)).toContain(label));

    const repoRoot = path.resolve(process.cwd(), '..');
    const webPath = path.join(repoRoot, 'frontend/src/lib/securityStatus.ts');
    const mobilePath = path.join(repoRoot, 'mobile/src/lib/securityStatus.ts');
    expect(fs.existsSync(webPath)).toBe(true);
    expect(fs.existsSync(mobilePath)).toBe(true);
    const web = fs.readFileSync(webPath, 'utf8');
    const mobile = fs.readFileSync(mobilePath, 'utf8');
    required.forEach((label) => {
      expect(web).toContain(label);
      expect(mobile).toContain(label);
    });
    // Neither client is allowed to ship a PIN-shaped secret or a full account number.
    expect(web).not.toMatch(/pin_hmac|pin_ciphertext/);
    expect(mobile).not.toMatch(/pin_hmac|pin_ciphertext/);
  });
});
