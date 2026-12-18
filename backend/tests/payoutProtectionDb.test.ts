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
import { afterEach, expect, vi } from 'vitest';
import { afterAllDb, beforeAllDb, describeDb, itDb, uniq, uniqueHandle, startTestNotificationWorker, TEST_SUPER_CONTEXT } from './dbGate.js';
import { runWithTenantContext, withTenantContext, type RequestContext } from '../src/config/database.js';
import { hashPassword } from '../src/utils/hash.js';
import { allocateCustomerId } from '../src/services/identitySecurity/customerIdentity.service.js';
import { issueStepUpToken } from '../src/services/identitySecurity/stepUp.service.js';
import { listSecurityAudit } from '../src/services/identitySecurity/securityAudit.service.js';
import {
  decideDestinationChange,
  evaluateDestinationEligibility,
  recordDestinationChange,
  recordVendorDestinationChange,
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
import { addVerifiedBankAccount, dispatchWithdrawal } from '../src/services/giftCardTrading/withdrawal.service.js';
import { encryptSensitivePayload, computeBankAccountHash } from '../src/services/giftCardTrading/securityCrypto.js';
import { getSecurityReviewCenter, SECURITY_STATUS_LABELS } from '../src/services/identitySecurity/securityReviewCenter.service.js';
import {
  consumePreviousAccountVerification,
  verifyPreviousPayoutAccount,
} from '../src/services/identitySecurity/payoutAccountChange.service.js';
import { upsertSettlementAccount } from '../src/services/vendorSettlement.service.js';
import { assertVendorDestinationEligible } from '../src/services/identitySecurity/payoutProtection.service.js';
import { resolveVendorAccountNumber } from '../src/services/vendorAccount.service.js';
import { PaystackTransferAdapter } from '../src/services/giftCardTrading/payoutAdapter.js';
import { getNotificationQueue } from '../src/queue/notificationQueue.js';

const TEST_PASSWORD = 'CorrectHorseBatteryStaple1!';
const EMAIL_PREFIX = 'sec-payout-';
const createdUserIds: number[] = [];
// Security notifications (a changed payout destination, a support challenge
// code) are delivered through the BullMQ notification queue, so this suite runs
// a worker — see startTestNotificationWorker() for why that is not optional.
let stopNotificationWorker: (() => Promise<void>) | null = null;

afterEach(() => {
  vi.restoreAllMocks();
});

function mockVendorBankVerification(holderName: string) {
  return vi.spyOn(PaystackTransferAdapter.prototype, 'verifyBankAccount').mockImplementation(
    async (bankCode, bankName, accountNumber) => ({
      bankCode,
      bankName,
      accountNumber,
      accountName: holderName,
      recipientCode: 'RCP_vendor_test',
    }),
  );
}

async function createUser(tag: string, roleName: 'CUSTOMER' | 'VENDOR' | 'ADMIN' | 'CONTROL_ADMIN' | 'SUPER_ADMIN' = 'CUSTOMER', firstName = 'Security', lastName = 'Tester') {
  const email = `${EMAIL_PREFIX}${tag}-${uniq()}@example.test`;
  const passwordHash = await hashPassword(TEST_PASSWORD);
  const businessName = `${tag} Vendor Ltd`;
  return withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const role = await tx.role.upsert({ where: { name: roleName }, update: {}, create: { name: roleName, description: 'test role' } });
    const customerId = await allocateCustomerId(tx);
    const user = await tx.user.create({
      data: {
        tenant_id: roleName === 'CUSTOMER' || roleName === 'VENDOR' ? 1 : null,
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
    if (roleName === 'VENDOR') {
      await tx.vendorProfile.create({
        data: {
          tenant_id: 1,
          user_id: user.id,
          business_name: businessName,
          what_are_you_selling: 'Secure payout destination tests',
          vendor_type: 'GENERAL',
          is_verified: true,
        },
      });
    }
    createdUserIds.push(user.id);
    return { userId: user.id, email, username: user.username, password: TEST_PASSWORD, customerId, roleName, businessName };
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

async function createVendorDestination(
  user: { userId: number; businessName: string },
  accountNumber = '0123456789',
) {
  return withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
    tx.vendorSettlementAccount.create({
      data: {
        tenant_id: 1,
        vendor_id: user.userId,
        legal_business_name: user.businessName,
        bank_country: 'NG',
        bank_name: 'Previous Vendor Bank',
        bank_code: '001',
        bank_account_identifier: null,
        account_number_hash: computeBankAccountHash('001', accountNumber),
        encrypted_account_number: encryptSensitivePayload({ accountNumber }),
        masked_account_number: `******${accountNumber.slice(-4)}`,
        account_holder_name: user.businessName,
        verification_status: 'VERIFIED',
        is_active: true,
      },
    }),
  );
}

function vendorRequestContext(userId: number): RequestContext {
  return {
    tenantId: 1,
    userId,
    platformRole: 'VENDOR',
    tenantRole: 'VENDOR',
    serviceIdentity: 'payout-protection-vendor-test',
    requestId: `vendor-${userId}`,
  };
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

/** Read the code notification belonging to one challenge, not a newer/older one. */
async function challengeNotificationBody(userId: number, challengeUid: string, attempts = 50): Promise<string | null> {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const row = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.notification.findFirst({
        where: { user_id: userId, data: { path: ['challengeUid'], equals: challengeUid } },
        orderBy: { id: 'desc' },
      }),
    );
    if (row) return `${row.title} ${row.body ?? ''}`;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  return null;
}

function supportCodeFromNotification(body: string | null): string {
  const code = (body?.match(/one-time code is (\d{6})/) ?? [])[1];
  expect(code).toMatch(/^\d{6}$/);
  return code!;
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
      await tx.payoutAccountChangeVerification.deleteMany({ where: { user_id: { in: createdUserIds } } });
      await tx.vendorPayoutAccount.deleteMany({ where: { vendor_id: { in: createdUserIds } } });
      await tx.vendorSettlementAccount.deleteMany({ where: { vendor_id: { in: createdUserIds } } });
      await tx.vendorProfile.deleteMany({ where: { user_id: { in: createdUserIds } } });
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

  itDb('an outer rollback suppresses destination audits, holds, alerts and notifications', async () => {
    const user = await createUser('destination-rollback');
    const destination = await createDestination({ userId: user.userId, payoutStatus: 'UNVERIFIED' });
    const rolledBack: { changeId?: number } = {};
    const queueAdd = vi.spyOn(getNotificationQueue(), 'add');

    await expect(withTenantContext(TEST_SUPER_CONTEXT, async () => {
      const result = await recordDestinationChange({
        userId: user.userId,
        tenantId: 1,
        accountId: destination.id,
        gateway: 'PAYSTACK',
        bankCode: destination.bank_code,
        bankName: destination.bank_name,
        accountName: destination.account_name,
        accountCountry: 'NG',
        pendingReview: true,
      });
      rolledBack.changeId = result.change.id;
      throw new Error('forced destination rollback');
    })).rejects.toThrow('forced destination rollback');

    expect(rolledBack.changeId).toBeDefined();
    const [changes, holds, audits, alerts, notifications] = await withTenantContext(
      TEST_SUPER_CONTEXT,
      (tx) => Promise.all([
        tx.payoutDestinationChange.count({ where: { user_id: user.userId } }),
        tx.paymentHold.count({ where: { user_id: user.userId } }),
        tx.securityAuditEvent.count({ where: { destination_change_id: rolledBack.changeId ?? -1 } }),
        tx.securityEvent.count({
          where: { entity_type: 'payout_destination_change', entity_id: rolledBack.changeId ?? -1 },
        }),
        tx.notification.count({ where: { user_id: user.userId } }),
      ]),
    );
    expect([changes, holds, audits, alerts, notifications]).toEqual([0, 0, 0, 0, 0]);
    expect(queueAdd.mock.calls.some((call) =>
      (call[1] as { userId?: number } | undefined)?.userId === user.userId,
    )).toBe(false);
  });

  itDb('customer bank-account retries reuse an open review without another grant', async () => {
    const user = await createUser('customer-retry');
    await createDestination({ userId: user.userId, payoutStatus: 'VERIFIED' });
    const nextNumber = '6667778888';
    const next = await createDestination({
      userId: user.userId,
      accountNumber: nextNumber,
      payoutStatus: 'UNVERIFIED',
      isDefault: false,
    });
    const open = await recordDestinationChange({
      userId: user.userId,
      tenantId: 1,
      accountId: next.id,
      gateway: 'PAYSTACK',
      bankCode: next.bank_code,
      bankName: next.bank_name,
      accountName: next.account_name,
      accountCountry: 'NG',
      pendingReview: true,
    });
    const keys = [
      'WMPC_GIFT_CARD_TRADING_ENABLED',
      'WMPC_GIFT_CARD_TRADING_AUTHORIZATION_APPROVAL_ID',
      'WMPC_GIFT_CARD_TRADING_SETTLEMENT_APPROVAL_ID',
    ] as const;
    const previousEnvironment = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
    process.env.WMPC_GIFT_CARD_TRADING_ENABLED = 'true';
    process.env.WMPC_GIFT_CARD_TRADING_AUTHORIZATION_APPROVAL_ID = 'test-authorization-approval';
    process.env.WMPC_GIFT_CARD_TRADING_SETTLEMENT_APPROVAL_ID = 'test-settlement-approval';
    try {
      const replay: any = await addVerifiedBankAccount({
        userId: user.userId,
        gateway: 'PAYSTACK',
        bankCode: next.bank_code,
        bankName: next.bank_name,
        accountNumber: nextNumber,
      });
      expect(replay.destination_change.change_uid).toBe(open.changeUid);
      expect(replay.destination_change.reused_open_case).toBe(true);
      expect(JSON.stringify(replay)).not.toContain(nextNumber);
      expect(JSON.stringify(replay)).not.toContain('encrypted_account_number');
      expect(JSON.stringify(replay)).not.toContain('account_number_hash');
      const count = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
        tx.payoutDestinationChange.count({ where: { user_id: user.userId, account_type: 'CUSTOMER' } }),
      );
      expect(count).toBe(1);
    } finally {
      for (const key of keys) {
        const value = previousEnvironment[key];
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  }, 30_000);

  itDb('concurrent customer destinations cannot open competing review cases', async () => {
    const user = await createUser('customer-concurrency');
    await createDestination({ userId: user.userId, payoutStatus: 'VERIFIED' });
    const first = await createDestination({ userId: user.userId, accountNumber: '6661112222', payoutStatus: 'UNVERIFIED', isDefault: false });
    const second = await createDestination({ userId: user.userId, accountNumber: '6663334444', payoutStatus: 'UNVERIFIED', isDefault: false });
    const input = (accountId: number) => ({
      userId: user.userId,
      tenantId: 1,
      accountId,
      gateway: 'PAYSTACK',
      bankCode: '044',
      bankName: 'Concurrency Bank',
      accountName: 'WMPC Test Beneficiary',
      accountCountry: 'NG',
      pendingReview: true,
    });
    const results = await Promise.allSettled([
      recordDestinationChange(input(first.id)),
      recordDestinationChange(input(second.id)),
    ]);
    const fulfilled = results.filter((result) => result.status === 'fulfilled');
    const rejected = results.filter((result) => result.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toMatchObject({ code: 'PAYOUT_CHANGE_IN_PROGRESS' });
    const openCases = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.payoutDestinationChange.count({
        where: {
          user_id: user.userId,
          account_type: 'CUSTOMER',
          status: { in: ['VERIFICATION_REQUIRED', 'PENDING_SECURITY_REVIEW', 'PENDING_REVIEW', 'ESCALATED'] },
        },
      }),
    );
    expect(openCases).toBe(1);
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
    const nonReviewer = await createUser('ac09-non-reviewer');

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

    const sensitiveReference = 'statement-0123456789';
    const afterOwnership = await verifyChangeOwnership({
      changeUid: change.changeUid,
      actorId: reviewer.userId,
      actorRole: 'ADMIN',
      method: 'BANK_STATEMENT',
      reference: sensitiveReference,
      notes: `Statement shows the account holder is the customer; reference ${sensitiveReference}`,
    });
    expect(afterOwnership.status).toBe('PENDING_SECURITY_REVIEW');
    const persistedEvidence = await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      const row = await tx.payoutDestinationChange.findUniqueOrThrow({
        where: { change_uid: change.changeUid },
        select: { ownership_evidence: true },
      });
      const audit = await tx.securityAuditEvent.findFirstOrThrow({
        where: { case_ref: change.caseRef, action: 'PAYOUT_DESTINATION_OWNERSHIP_VERIFIED' },
        select: { reason: true, metadata: true },
      });
      return { row, audit };
    });
    expect(JSON.stringify(persistedEvidence)).not.toContain('0123456789');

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

    await expect(
      decideDestinationChange({
        changeUid: change.changeUid,
        actorId: reviewer.userId,
        actorRole: 'ADMIN',
        decision: 'APPROVE',
        reason: 'A customer cannot act as the second reviewer',
        secondApproverId: nonReviewer.userId,
      }),
    ).rejects.toMatchObject({ statusCode: 403, code: 'SECOND_APPROVER_NOT_AUTHORISED' });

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

    // A late decision must not reopen or overwrite the approved case.
    await expect(decideDestinationChange({
      changeUid: change.changeUid,
      actorId: reviewer.userId,
      actorRole: 'ADMIN',
      decision: 'REJECT',
      reason: 'A late reviewer must not overwrite approval',
    })).rejects.toMatchObject({ statusCode: 409, code: 'DESTINATION_CHANGE_CONFLICT' });
    const afterLateDecision = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.payoutDestinationChange.findUnique({ where: { id: change.change.id } }),
    );
    expect(afterLateDecision?.status).toBe('APPROVED');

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

  itDb('destination writes and decisions cannot cross account ownership', async () => {
    const owner = await createUser('owner-boundary');
    const other = await createUser('other-owner');
    const reviewer = await createUser('owner-boundary-reviewer', 'ADMIN');
    const foreign = await createDestination({ userId: other.userId, accountNumber: '1111222233', payoutStatus: 'VERIFIED' });

    await expect(recordDestinationChange({
      userId: owner.userId,
      tenantId: 1,
      accountId: foreign.id,
      gateway: 'PAYSTACK',
      bankCode: foreign.bank_code,
      bankName: foreign.bank_name,
      accountName: foreign.account_name,
      accountCountry: foreign.country,
    })).rejects.toMatchObject({ statusCode: 404 });
    const foreignAfter = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.customerBankAccount.findUnique({ where: { id: foreign.id } }),
    );
    expect(foreignAfter?.last_destination_change_id).toBeNull();

    const own = await createDestination({ userId: owner.userId, accountNumber: '4444555566', payoutStatus: 'UNVERIFIED', isDefault: false });
    const change = await recordDestinationChange({
      userId: owner.userId,
      tenantId: 1,
      accountId: own.id,
      gateway: 'PAYSTACK',
      bankCode: own.bank_code,
      bankName: own.bank_name,
      accountName: own.account_name,
      accountCountry: own.country,
      pendingReview: true,
    });
    await expect(verifyChangeOwnership({
      changeUid: change.changeUid,
      actorId: other.userId,
      actorRole: 'ACCOUNT_OWNER',
      method: 'MANUAL_EVIDENCE',
      reference: 'cross-owner evidence must not be accepted',
    })).rejects.toMatchObject({ statusCode: 404 });
    const evidenceBeforeOwnerCheck = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.payoutDestinationChange.findUnique({ where: { id: change.change.id } }),
    );
    expect(evidenceBeforeOwnerCheck?.ownership_verified_at).toBeNull();
    const ownerEvidence = await verifyChangeOwnership({
      changeUid: change.changeUid,
      actorId: owner.userId,
      actorRole: 'ACCOUNT_OWNER',
      method: 'MANUAL_EVIDENCE',
      reference: 'owner evidence boundary check',
    });
    expect(ownerEvidence.ownershipVerifiedAt).toBeTruthy();
    // Simulate a corrupt case whose owner no longer matches its destination.
    // Both decisions must fail and roll back the case update as well.
    await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.payoutDestinationChange.update({
        where: { id: change.change.id },
        data: { user_id: other.userId, identity_reauthenticated_at: new Date(), ownership_verified_at: new Date() },
      }),
    );
    for (const decision of ['APPROVE', 'REJECT'] as const) {
      await expect(decideDestinationChange({
        changeUid: change.changeUid,
        actorId: reviewer.userId,
        actorRole: 'ADMIN',
        decision,
        reason: 'This cross-owner customer decision must be refused',
      })).rejects.toMatchObject({ statusCode: 409 });
    }
    const [ownAfter, changeAfter] = await withTenantContext(TEST_SUPER_CONTEXT, (tx) => Promise.all([
      tx.customerBankAccount.findUnique({ where: { id: own.id } }),
      tx.payoutDestinationChange.findUnique({ where: { id: change.change.id } }),
    ]));
    expect(ownAfter?.payout_status).toBe('PENDING_REVIEW');
    expect(ownAfter?.last_destination_change_id).toBe(change.change.id);
    expect(changeAfter?.status).toBe('PENDING_REVIEW');
  }, 60_000);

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

  itDb('support challenge transitions and session consumption are atomic under concurrent requests', async () => {
    const customer = await createUser('ac-support-race');
    const agent = await createUser('ac-support-race-agent', 'ADMIN');
    const caseRef = `SUP-${uniq()}`;
    const challenge = await createVerificationChallenge({
      staffId: agent.userId,
      staffRole: 'ADMIN',
      customerId: customer.customerId,
      caseRef,
    });
    const code = supportCodeFromNotification(await challengeNotificationBody(customer.userId, challenge.challengeUid));
    const wrongCode = code === '000000' ? '111111' : '000000';
    const verificationInput = {
      staffId: agent.userId,
      staffRole: 'ADMIN',
      challengeUid: challenge.challengeUid,
    };

    // Each incorrect submission is counted once; the lock prevents lost
    // updates when requests arrive together.
    const wrongAttempts = await Promise.allSettled([
      verifyChallenge({ ...verificationInput, code: wrongCode }),
      verifyChallenge({ ...verificationInput, code: wrongCode }),
    ]);
    expect(wrongAttempts.every((result) => result.status === 'fulfilled')).toBe(true);
    const wrongRows = wrongAttempts.map((result) => {
      expect(result.status).toBe('fulfilled');
      return result.status === 'fulfilled' ? result.value : null;
    });
    expect(wrongRows.map((row) => row?.remainingAttempts).sort()).toEqual([CHALLENGE_MAX_ATTEMPTS - 2, CHALLENGE_MAX_ATTEMPTS - 1]);
    const afterWrong = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.supportVerificationChallenge.findUniqueOrThrow({ where: { challenge_uid: challenge.challengeUid } }),
    );
    expect(afterWrong.attempts).toBe(2);
    expect(afterWrong.status).toBe('PENDING');

    // Only one concurrent correct submission can verify the challenge.
    const verifiedAttempts = await Promise.allSettled([
      verifyChallenge({ ...verificationInput, code }),
      verifyChallenge({ ...verificationInput, code }),
    ]);
    expect(verifiedAttempts.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    const verificationFailures = verifiedAttempts.filter((result): result is PromiseRejectedResult => result.status === 'rejected');
    expect(verificationFailures).toHaveLength(1);
    expect(verificationFailures[0]?.reason).toMatchObject({ statusCode: 409 });
    const verifiedChallenge = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.supportVerificationChallenge.findUniqueOrThrow({ where: { id: afterWrong.id } }),
    );
    expect(verifiedChallenge.status).toBe('VERIFIED');
    expect(verifiedChallenge.attempts).toBe(2);

    // Both callers may pass the initial read, but only one can consume the
    // challenge and create its linked session.
    const sessionInput = {
      adminId: agent.userId,
      adminRole: 'ADMIN',
      targetUserId: customer.userId,
      caseRef,
      reason: 'Customer asked us to review this account for support',
    };
    const sessionAttempts = await Promise.allSettled([
      startSupportSession(sessionInput),
      startSupportSession(sessionInput),
    ]);
    expect(sessionAttempts.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    const sessionFailures = sessionAttempts.filter((result): result is PromiseRejectedResult => result.status === 'rejected');
    expect(sessionFailures).toHaveLength(1);
    expect(sessionFailures[0]?.reason).toMatchObject({ statusCode: 403 });

    const lifecycle = await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => ({
      challenge: await tx.supportVerificationChallenge.findUniqueOrThrow({ where: { id: verifiedChallenge.id } }),
      sessions: await tx.supportAccessSession.findMany({ where: { target_user_id: customer.userId, case_ref: caseRef } }),
    }));
    expect(lifecycle.challenge.status).toBe('CONSUMED');
    expect(lifecycle.challenge.consumed_at).toBeInstanceOf(Date);
    expect(lifecycle.sessions).toHaveLength(1);
    expect(lifecycle.sessions[0]?.verification_challenge_id).toBe(verifiedChallenge.id);

    // Sequential retries are refused too, not just callers that raced the
    // initial read.
    await expect(startSupportSession(sessionInput)).rejects.toMatchObject({ statusCode: 403 });
    await expect(verifyChallenge({ ...verificationInput, code })).rejects.toMatchObject({ statusCode: 409 });
  }, 60_000);

  itDb('PIN-alternative challenges remain verifiable and cannot be consumed by support-session creation', async () => {
    const customer = await createUser('ac-pin-alternative');
    const agent = await createUser('ac-pin-alternative-agent', 'ADMIN');
    const caseRef = `SUP-${uniq()}`;
    const challenge = await createVerificationChallenge({
      staffId: agent.userId,
      staffRole: 'ADMIN',
      customerId: customer.customerId,
      caseRef,
      purpose: 'PIN_ALTERNATIVE_VERIFICATION',
    });
    const code = supportCodeFromNotification(await challengeNotificationBody(customer.userId, challenge.challengeUid));
    await expect(verifyChallenge({
      staffId: agent.userId,
      staffRole: 'ADMIN',
      challengeUid: challenge.challengeUid,
      code,
    })).resolves.toMatchObject({ verified: true });

    await expect(startSupportSession({
      adminId: agent.userId,
      adminRole: 'ADMIN',
      targetUserId: customer.userId,
      caseRef,
      reason: 'Customer asked us to review this account for support',
    })).rejects.toMatchObject({ statusCode: 403 });

    const unchanged = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.supportVerificationChallenge.findUniqueOrThrow({ where: { challenge_uid: challenge.challengeUid } }),
    );
    expect(unchanged.status).toBe('VERIFIED');
    expect(unchanged.consumed_at).toBeNull();
  }, 60_000);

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

  itDb('previous payout accounts require step-up, mask the number, lock after five failures and consume grants once', async () => {
    const user = await createUser('previous-grant');
    const previousNumber = '1234567890';
    await createDestination({ userId: user.userId, accountNumber: previousNumber });
    const stepUp = await issueStepUpToken({
      userId: user.userId,
      password: TEST_PASSWORD,
      purpose: 'PAYOUT_DESTINATION_CHANGE',
    });
    const grant = await verifyPreviousPayoutAccount({
      userId: user.userId,
      previousAccountNumber: previousNumber,
      stepUpToken: stepUp.token,
    });
    expect(grant.previousAccount.maskedAccountNumber).toBe('******7890');
    expect(JSON.stringify(grant)).not.toContain(previousNumber);
    await expect(consumePreviousAccountVerification({
      userId: user.userId,
      token: grant.token,
    })).resolves.toMatchObject({ previousAccount: { maskedAccountNumber: '******7890' } });
    await expect(consumePreviousAccountVerification({
      userId: user.userId,
      token: grant.token,
    })).rejects.toMatchObject({ statusCode: 403 });

    const lockedUser = await createUser('previous-lock');
    await createDestination({ userId: lockedUser.userId, accountNumber: previousNumber });
    const lockedStepUp = await issueStepUpToken({
      userId: lockedUser.userId,
      password: TEST_PASSWORD,
      purpose: 'PAYOUT_DESTINATION_CHANGE',
    });
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      await expect(verifyPreviousPayoutAccount({
        userId: lockedUser.userId,
        previousAccountNumber: '0000000000',
        stepUpToken: lockedStepUp.token,
      })).rejects.toMatchObject({ statusCode: attempt === 5 ? 423 : 401 });
    }
    await expect(verifyPreviousPayoutAccount({
      userId: lockedUser.userId,
      previousAccountNumber: previousNumber,
      stepUpToken: lockedStepUp.token,
    })).rejects.toMatchObject({ statusCode: 423 });
  }, 30_000);

  itDb('review-center payout filters use owner-scoped destination identity', async () => {
    const vendor = await createUser('review-collision', 'VENDOR');
    const legacyVendor = await createUser('review-legacy', 'VENDOR');
    // Use a high, isolated ID so the independent vendor tables can deliberately
    // contain the same numeric ID without depending on another test's sequence.
    const collisionId = 1_500_000_000 + Math.floor(Math.random() * 100_000_000);
    const makeChange = (input: {
      userId: number;
      accountId: number;
      status: 'PENDING_REVIEW' | 'APPROVED';
    }) => withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.payoutDestinationChange.create({
      data: {
        change_uid: `PDC_COLLISION_${uniq()}`,
        case_ref: `CASE_COLLISION_${uniq()}`,
        tenant_id: 1,
        user_id: input.userId,
        vendor_id: input.userId,
        account_id: input.accountId,
        account_type: 'VENDOR',
        change_type: 'DESTINATION_CHANGE',
        previous_account_id: null,
        new_bank_code: '032',
        new_bank_name: 'Collision Bank',
        new_masked_account: '******9999',
        status: input.status,
      },
    }));

    const pending = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.vendorPayoutAccount.create({
        data: {
          id: collisionId,
          tenant_id: 1,
          vendor_id: vendor.userId,
          bank_code: '032',
          bank_name: 'Pending Collision Bank',
          encrypted_account_number: encryptSensitivePayload({ accountNumber: '1234567890' }),
          masked_account_number: '******7890',
          account_holder_name: vendor.businessName,
          payout_status: 'PENDING_REVIEW',
          verification_status: 'PENDING',
        },
      }),
    );
    await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.vendorSettlementAccount.create({
        data: {
          id: pending.id,
          tenant_id: 1,
          vendor_id: vendor.userId,
          legal_business_name: vendor.businessName,
          bank_name: 'Active Collision Bank',
          bank_code: '001',
          encrypted_account_number: encryptSensitivePayload({ accountNumber: '0123456789' }),
          masked_account_number: '******6789',
          account_holder_name: vendor.businessName,
          verification_status: 'VERIFIED',
          is_active: true,
        },
      }),
    );
    const pendingChange = await makeChange({ userId: vendor.userId, accountId: pending.id, status: 'PENDING_REVIEW' });

    const verified = await getSecurityReviewCenter({
      username: vendor.username,
      accountType: 'VENDOR',
      payoutStatus: 'VERIFIED',
    });
    expect(verified.payoutDestinationChanges.map((item) => item.changeUid)).not.toContain(pendingChange.change_uid);
    const pendingReview = await getSecurityReviewCenter({
      username: vendor.username,
      accountType: 'VENDOR',
      payoutStatus: 'PENDING_REVIEW',
    });
    expect(pendingReview.payoutDestinationChanges.map((item) => item.changeUid)).toContain(pendingChange.change_uid);

    const legacyActive = await createVendorDestination(legacyVendor, '4444555566');
    const legacyChange = await makeChange({ userId: legacyVendor.userId, accountId: legacyActive.id, status: 'APPROVED' });
    const legacyReview = await getSecurityReviewCenter({
      username: legacyVendor.username,
      accountType: 'VENDOR',
      payoutStatus: 'VERIFIED',
    });
    expect(legacyReview.payoutDestinationChanges.map((item) => item.changeUid)).toContain(legacyChange.change_uid);
  }, 60_000);

  itDb('vendor changes stay pending and encrypted, preserve the active destination, and approve through review', async () => {
    const vendor = await createUser('vendor-change', 'VENDOR');
    const reviewer = await createUser('vendor-reviewer', 'ADMIN');
    const previousNumber = '1111111111';
    const nextNumber = '9876543210';
    await createVendorDestination(vendor, previousNumber);
    const stepUp = await issueStepUpToken({
      userId: vendor.userId,
      password: TEST_PASSWORD,
      purpose: 'PAYOUT_DESTINATION_CHANGE',
    });
    const grant = await verifyPreviousPayoutAccount({
      userId: vendor.userId,
      accountType: 'VENDOR',
      previousAccountNumber: previousNumber,
      stepUpToken: stepUp.token,
    });
    mockVendorBankVerification(vendor.businessName);
    const result: any = await runWithTenantContext(vendorRequestContext(vendor.userId), () =>
      upsertSettlementAccount({
        vendorId: vendor.userId,
        tenantId: 1,
        legalBusinessName: vendor.businessName,
        bankName: 'New Vendor Bank',
        bankCode: '032',
        bankAccountIdentifier: nextNumber,
        accountHolderName: vendor.businessName,
        gateway: 'PAYSTACK',
        previousAccountVerificationToken: grant.token,
      }),
    );
    expect(result.payout_status).toBe('PENDING_REVIEW');
    expect(JSON.stringify(result)).not.toContain(previousNumber);
    expect(JSON.stringify(result)).not.toContain(nextNumber);
    const changeUid = result.destination_change.change_uid as string;
    const pending = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.vendorPayoutAccount.findFirst({ where: { vendor_id: vendor.userId }, orderBy: { id: 'desc' } }),
    );
    expect(pending?.payout_status).toBe('PENDING_REVIEW');
    expect(pending?.encrypted_account_number).toBeTruthy();
    expect(pending?.masked_account_number).toContain(nextNumber.slice(-4));
    const activeDuringReview = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.vendorSettlementAccount.findUnique({ where: { vendor_id: vendor.userId } }),
    );
    expect(activeDuringReview?.bank_account_identifier).toBeNull();
    expect(resolveVendorAccountNumber(activeDuringReview!)).toBe(previousNumber);
    await expect(assertVendorDestinationEligible(vendor.userId)).resolves.toMatchObject({ eligible: true });
    const verifiedBeforeApproval = await getSecurityReviewCenter({ payoutStatus: 'VERIFIED' });
    expect(verifiedBeforeApproval.payoutDestinationChanges.map((item) => item.changeUid)).not.toContain(changeUid);

    // The review-center filter must find both customer and vendor cases without
    // confusing their independent numeric account IDs.
    const customer = await createUser('review-filter-customer');
    await createDestination({ userId: customer.userId, accountNumber: '2222333344' });
    const customerNext = await createDestination({
      userId: customer.userId,
      accountNumber: '5556667778',
      payoutStatus: 'UNVERIFIED',
      isDefault: false,
    });
    const customerChange = await recordDestinationChange({
      userId: customer.userId,
      tenantId: 1,
      accountId: customerNext.id,
      gateway: 'PAYSTACK',
      bankCode: customerNext.bank_code,
      bankName: customerNext.bank_name,
      accountName: customerNext.account_name,
      accountCountry: customerNext.country,
      pendingReview: true,
    });
    const review = await getSecurityReviewCenter({ payoutStatus: 'PENDING_REVIEW' });
    const caseIds = review.payoutDestinationChanges.map((item) => item.changeUid);
    expect(caseIds).toContain(customerChange.changeUid);
    expect(caseIds).toContain(changeUid);

    await verifyChangeOwnership({
      changeUid,
      actorId: reviewer.userId,
      actorRole: 'ADMIN',
      method: 'BANK_STATEMENT',
      reference: `vendor-statement-${uniq()}`,
    });
    // A pending row owned by somebody else cannot be approved or rejected via
    // this case, and a corrupt ciphertext cannot be hidden behind VERIFIED.
    await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.vendorPayoutAccount.update({
        where: { id: pending!.id },
        data: { vendor_id: reviewer.userId },
      }),
    );
    for (const decision of ['APPROVE', 'REJECT'] as const) {
      await expect(decideDestinationChange({
        changeUid,
        actorId: reviewer.userId,
        actorRole: 'ADMIN',
        decision,
        reason: 'This cross-owner vendor decision must be refused',
      })).rejects.toMatchObject({ statusCode: 409 });
    }
    await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.vendorPayoutAccount.update({
        where: { id: pending!.id },
        data: { vendor_id: vendor.userId, encrypted_account_number: 'v1:corrupt' },
      }),
    );
    await expect(decideDestinationChange({
      changeUid,
      actorId: reviewer.userId,
      actorRole: 'ADMIN',
      decision: 'APPROVE',
      reason: 'Corrupt protected data must not be approved',
    })).rejects.toMatchObject({ statusCode: 409 });
    await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.vendorPayoutAccount.update({
        where: { id: pending!.id },
        data: { encrypted_account_number: pending!.encrypted_account_number },
      }),
    );
    const caseAfterInvalidDecisions = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.payoutDestinationChange.findUnique({ where: { change_uid: changeUid } }),
    );
    expect(caseAfterInvalidDecisions?.status).toBe('PENDING_REVIEW');

    await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.vendorPayoutAccount.update({
        where: { id: pending!.id },
        data: { verification_status: 'PENDING' },
      }),
    );
    await expect(decideDestinationChange({
      changeUid,
      actorId: reviewer.userId,
      actorRole: 'ADMIN',
      decision: 'APPROVE',
      reason: 'This approval must be rejected without provider verification',
    })).rejects.toMatchObject({ statusCode: 409 });
    const stillPending = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.payoutDestinationChange.findUnique({ where: { change_uid: changeUid } }),
    );
    expect(stillPending?.status).toBe('PENDING_REVIEW');
    await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.vendorPayoutAccount.update({
        where: { id: pending!.id },
        data: { verification_status: 'VERIFIED' },
      }),
    );
    const approved = await decideDestinationChange({
      changeUid,
      actorId: reviewer.userId,
      actorRole: 'ADMIN',
      decision: 'APPROVE',
      reason: 'Vendor ownership and business identity verified by security review',
    });
    expect(approved.status).toBe('APPROVED');
    const promoted = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.vendorSettlementAccount.findUnique({ where: { vendor_id: vendor.userId } }),
    );
    expect(promoted?.bank_account_identifier).toBeNull();
    expect(promoted?.encrypted_account_number).toBeTruthy();
    expect(resolveVendorAccountNumber(promoted!)).toBe(nextNumber);
    await expect(assertVendorDestinationEligible(vendor.userId)).resolves.toMatchObject({ eligible: true });
  }, 60_000);

  itDb('concurrent vendor destinations cannot open competing review cases', async () => {
    const vendor = await createUser('vendor-concurrency', 'VENDOR');
    const makePending = async (accountNumber: string) => withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.vendorPayoutAccount.create({
        data: {
          tenant_id: 1,
          vendor_id: vendor.userId,
          bank_code: '001',
          bank_name: 'Concurrent Vendor Bank',
          account_number_hash: computeBankAccountHash('001', accountNumber),
          encrypted_account_number: encryptSensitivePayload({ accountNumber }),
          masked_account_number: `******${accountNumber.slice(-4)}`,
          account_holder_name: vendor.businessName,
          verification_provider: 'PAYSTACK',
          verification_status: 'VERIFIED',
          payout_status: 'PENDING_REVIEW',
          is_active: false,
          verified_at: new Date(),
        },
      }),
    );
    const first = await makePending('0123456789');
    const second = await makePending('9876543210');
    const input = (pendingAccountId: number) => ({
      vendorId: vendor.userId,
      tenantId: 1,
      pendingAccountId,
      gateway: 'PAYSTACK',
      legalBusinessName: vendor.businessName,
    });
    const results = await Promise.allSettled([
      recordVendorDestinationChange(input(first.id)),
      recordVendorDestinationChange(input(second.id)),
    ]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.filter((result) => result.status === 'rejected');
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toMatchObject({ code: 'VENDOR_REVIEW_IN_PROGRESS' });
    const openCases = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.payoutDestinationChange.count({
        where: {
          user_id: vendor.userId,
          account_type: 'VENDOR',
          status: { in: ['VERIFICATION_REQUIRED', 'PENDING_SECURITY_REVIEW', 'PENDING_REVIEW', 'ESCALATED'] },
        },
      }),
    );
    expect(openCases).toBe(1);
  });

  itDb('first vendor registration is protected, inactive and reviewable before approval', async () => {
    const vendor = await createUser('vendor-first', 'VENDOR');
    const reviewer = await createUser('vendor-first-reviewer', 'ADMIN');
    const accountNumber = '7777888899';
    mockVendorBankVerification(vendor.businessName);
    const result: any = await runWithTenantContext(vendorRequestContext(vendor.userId), () =>
      upsertSettlementAccount({
        vendorId: vendor.userId,
        tenantId: 1,
        legalBusinessName: vendor.businessName,
        bankName: 'First Vendor Bank',
        bankCode: '032',
        bankAccountIdentifier: accountNumber,
        accountHolderName: vendor.businessName,
        gateway: 'PAYSTACK',
      }),
    );
    expect(result.payout_status).toBe('PENDING_REVIEW');
    expect(result.destination_change.change_type).toBe('FIRST_DESTINATION');
    expect(JSON.stringify(result)).not.toContain(accountNumber);
    const [draft, pending, change] = await withTenantContext(TEST_SUPER_CONTEXT, (tx) => Promise.all([
      tx.vendorSettlementAccount.findUnique({ where: { vendor_id: vendor.userId } }),
      tx.vendorPayoutAccount.findFirst({ where: { vendor_id: vendor.userId } }),
      tx.payoutDestinationChange.findUnique({ where: { change_uid: result.destination_change.change_uid } }),
    ]));
    expect(draft?.is_active).toBe(false);
    expect(draft?.verification_status).toBe('PENDING');
    expect(draft?.bank_account_identifier).toBeNull();
    expect(resolveVendorAccountNumber(draft!)).toBe(accountNumber);
    expect(pending?.payout_status).toBe('PENDING_REVIEW');
    expect(pending?.is_active).toBe(false);
    expect(pending?.encrypted_account_number).toBeTruthy();
    expect(change?.previous_account_id).toBeNull();
    expect(change?.change_type).toBe('FIRST_DESTINATION');
    await expect(assertVendorDestinationEligible(vendor.userId)).rejects.toMatchObject({ statusCode: 423 });

    const stepUp = await issueStepUpToken({
      userId: vendor.userId,
      password: TEST_PASSWORD,
      purpose: 'PAYOUT_DESTINATION_CHANGE',
    });
    await verifyChangeIdentity({
      userId: vendor.userId,
      changeUid: result.destination_change.change_uid,
      stepUpToken: stepUp.token,
    });
    await verifyChangeOwnership({
      changeUid: result.destination_change.change_uid,
      actorId: reviewer.userId,
      actorRole: 'ADMIN',
      method: 'BANK_STATEMENT',
      reference: `first-vendor-statement-${uniq()}`,
    });
    const approved = await decideDestinationChange({
      changeUid: result.destination_change.change_uid,
      actorId: reviewer.userId,
      actorRole: 'ADMIN',
      decision: 'APPROVE',
      reason: 'First vendor destination ownership and business identity verified',
    });
    expect(approved.status).toBe('APPROVED');
    const promoted = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.vendorSettlementAccount.findUnique({ where: { vendor_id: vendor.userId } }),
    );
    expect(promoted?.is_active).toBe(true);
    expect(promoted?.bank_account_identifier).toBeNull();
    expect(resolveVendorAccountNumber(promoted!)).toBe(accountNumber);
    await expect(assertVendorDestinationEligible(vendor.userId)).resolves.toMatchObject({ eligible: true });
  }, 60_000);

  itDb('a rejected first vendor destination can be corrected without a previous-account grant', async () => {
    const vendor = await createUser('vendor-first-rejected', 'VENDOR');
    const reviewer = await createUser('vendor-first-rejected-reviewer', 'ADMIN');
    mockVendorBankVerification(vendor.businessName);
    const input = {
      vendorId: vendor.userId,
      tenantId: 1,
      legalBusinessName: vendor.businessName,
      bankName: 'Rejected First Bank',
      bankCode: '032',
      bankAccountIdentifier: '7771112222',
      accountHolderName: vendor.businessName,
      gateway: 'PAYSTACK' as const,
    };
    const submit = (overrides: Partial<typeof input> = {}) => runWithTenantContext(
      vendorRequestContext(vendor.userId),
      () => upsertSettlementAccount({ ...input, ...overrides }),
    );
    const first: any = await submit();
    await decideDestinationChange({
      changeUid: first.destination_change.change_uid,
      actorId: reviewer.userId,
      actorRole: 'ADMIN',
      decision: 'REJECT',
      reason: 'The first destination evidence could not be validated',
    });
    const rejectedDraft = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.vendorSettlementAccount.findUnique({ where: { vendor_id: vendor.userId } }),
    );
    expect(rejectedDraft?.verification_status).toBe('REJECTED');
    expect(rejectedDraft?.is_active).toBe(false);
    await expect(assertVendorDestinationEligible(vendor.userId)).rejects.toMatchObject({ statusCode: 423 });

    const corrected: any = await submit({ bankAccountIdentifier: '7773334444' });
    expect(corrected.destination_change.change_type).toBe('FIRST_DESTINATION');
    expect(corrected.destination_change.reused_open_case).toBe(false);
    const rows = await withTenantContext(TEST_SUPER_CONTEXT, (tx) => Promise.all([
      tx.vendorSettlementAccount.findUnique({ where: { vendor_id: vendor.userId } }),
      tx.vendorPayoutAccount.findMany({ where: { vendor_id: vendor.userId }, orderBy: { id: 'asc' } }),
    ]));
    expect(resolveVendorAccountNumber(rows[0]!)).toBe('7773334444');
    expect(rows[0]?.verification_status).toBe('PENDING');
    expect(rows[1].map((row) => row.payout_status)).toEqual(['RESTRICTED', 'PENDING_REVIEW']);
  }, 60_000);

  itDb('first vendor registration retry reuses the open review without duplicate rows', async () => {
    const vendor = await createUser('vendor-first-retry', 'VENDOR');
    mockVendorBankVerification(vendor.businessName);
    const input = {
      vendorId: vendor.userId,
      tenantId: 1,
      legalBusinessName: vendor.businessName,
      bankName: 'Retry Vendor Bank',
      bankCode: '032',
      bankAccountIdentifier: '8888777766',
      accountHolderName: vendor.businessName,
      gateway: 'PAYSTACK' as const,
    };
    const submit = () => runWithTenantContext(vendorRequestContext(vendor.userId), () =>
      upsertSettlementAccount(input),
    );
    const first: any = await submit();
    await expect(runWithTenantContext(vendorRequestContext(vendor.userId), () =>
      upsertSettlementAccount({ ...input, bankAccountIdentifier: '9999888877' }),
    )).rejects.toMatchObject({ statusCode: 409, code: 'VENDOR_REVIEW_IN_PROGRESS' });
    const retry: any = await submit();
    expect(retry.destination_change.change_uid).toBe(first.destination_change.change_uid);
    expect(retry.destination_change.reused_open_case).toBe(true);
    expect(retry.payout_status).toBe('PENDING_REVIEW');
    const counts = await withTenantContext(TEST_SUPER_CONTEXT, (tx) => Promise.all([
      tx.vendorSettlementAccount.count({ where: { vendor_id: vendor.userId } }),
      tx.vendorPayoutAccount.count({ where: { vendor_id: vendor.userId } }),
      tx.payoutDestinationChange.count({ where: { user_id: vendor.userId, account_type: 'VENDOR' } }),
    ]));
    expect(counts).toEqual([1, 1, 1]);
  }, 60_000);

  itDb('identical concurrent first vendor retries reuse one review', async () => {
    const vendor = await createUser('vendor-identical-retry', 'VENDOR');
    mockVendorBankVerification(vendor.businessName);
    const input = {
      vendorId: vendor.userId,
      tenantId: 1,
      legalBusinessName: vendor.businessName,
      bankName: 'Identical Retry Bank',
      bankCode: '032',
      bankAccountIdentifier: '7778889999',
      accountHolderName: vendor.businessName,
      gateway: 'PAYSTACK' as const,
    };
    const submit = () => runWithTenantContext(
      vendorRequestContext(vendor.userId),
      () => upsertSettlementAccount(input),
    );
    const results = await Promise.allSettled([submit(), submit()]);
    for (const result of results) {
      if (result.status === 'rejected') throw result.reason;
    }
    expect(results.map((result) => result.status)).toEqual(['fulfilled', 'fulfilled']);
    const values = results.map((result) => (result as PromiseFulfilledResult<any>).value);
    expect(new Set(values.map((value) => value.destination_change.change_uid)).size).toBe(1);
    const rows = await withTenantContext(TEST_SUPER_CONTEXT, (tx) => Promise.all([
      tx.vendorPayoutAccount.count({ where: { vendor_id: vendor.userId } }),
      tx.payoutDestinationChange.count({ where: { user_id: vendor.userId, account_type: 'VENDOR' } }),
    ]));
    expect(rows).toEqual([1, 1]);
  });

  itDb('a failed vendor review creation rolls back the pending destination write', async () => {
    const vendor = await createUser('vendor-rollback', 'VENDOR');
    const previousNumber = '3333444455';
    await createVendorDestination(vendor, previousNumber);
    const stepUp = await issueStepUpToken({
      userId: vendor.userId,
      password: TEST_PASSWORD,
      purpose: 'PAYOUT_DESTINATION_CHANGE',
    });
    const grant = await verifyPreviousPayoutAccount({
      userId: vendor.userId,
      accountType: 'VENDOR',
      previousAccountNumber: previousNumber,
      stepUpToken: stepUp.token,
    });
    await expect(runWithTenantContext(vendorRequestContext(vendor.userId), () =>
      upsertSettlementAccount({
        vendorId: vendor.userId,
        tenantId: 1,
        legalBusinessName: vendor.businessName,
        bankName: 'Rollback Bank',
        bankCode: '032',
        bankAccountIdentifier: '6666777788',
        accountHolderName: vendor.businessName,
        previousAccountVerificationToken: grant.token,
      }),
    )).rejects.toMatchObject({ statusCode: 400 });

    mockVendorBankVerification(vendor.businessName);
    await expect(runWithTenantContext(vendorRequestContext(vendor.userId), () =>
      upsertSettlementAccount({
        vendorId: vendor.userId,
        tenantId: 1,
        legalBusinessName: 'A Different Business Name',
        bankName: 'Rollback Bank',
        bankCode: '032',
        bankAccountIdentifier: '6666777788',
        accountHolderName: vendor.businessName,
        gateway: 'PAYSTACK',
        previousAccountVerificationToken: grant.token,
      }),
    )).rejects.toMatchObject({ statusCode: 400 });
    const pendingCount = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.vendorPayoutAccount.count({ where: { vendor_id: vendor.userId } }),
    );
    expect(pendingCount).toBe(0);
    const active = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.vendorSettlementAccount.findUnique({ where: { vendor_id: vendor.userId } }),
    );
    expect(resolveVendorAccountNumber(active!)).toBe(previousNumber);

    // The failed review attempt must not consume the single-use grant. A
    // corrected retry can use the same grant exactly once and then commit.
    const corrected: any = await runWithTenantContext(vendorRequestContext(vendor.userId), () =>
      upsertSettlementAccount({
        vendorId: vendor.userId,
        tenantId: 1,
        legalBusinessName: vendor.businessName,
        bankName: 'Rollback Bank',
        bankCode: '032',
        bankAccountIdentifier: '6666777788',
        accountHolderName: vendor.businessName,
        gateway: 'PAYSTACK',
        previousAccountVerificationToken: grant.token,
      }),
    );
    expect(corrected.destination_change.status).toBe('PENDING_REVIEW');
    await expect(consumePreviousAccountVerification({
      userId: vendor.userId,
      accountType: 'VENDOR',
      token: grant.token,
    })).rejects.toMatchObject({ statusCode: 403 });
  }, 30_000);

  itDb('legacy fallback works once, but corrupt protected vendor rows cannot obtain a grant', async () => {
    const legacyVendor = await createUser('vendor-legacy-grant', 'VENDOR');
    const legacyNumber = '1112223334';
    const legacy = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.vendorSettlementAccount.create({
        data: {
          tenant_id: 1,
          vendor_id: legacyVendor.userId,
          legal_business_name: legacyVendor.businessName,
          bank_country: 'NG',
          bank_name: 'Legacy Vendor Bank',
          bank_code: '001',
          bank_account_identifier: legacyNumber,
          account_holder_name: legacyVendor.businessName,
          verification_status: 'VERIFIED',
          is_active: true,
        },
      }),
    );
    expect(resolveVendorAccountNumber(legacy)).toBe(legacyNumber);
    const legacyStepUp = await issueStepUpToken({
      userId: legacyVendor.userId,
      password: TEST_PASSWORD,
      purpose: 'PAYOUT_DESTINATION_CHANGE',
    });
    const legacyGrant = await verifyPreviousPayoutAccount({
      userId: legacyVendor.userId,
      accountType: 'VENDOR',
      previousAccountNumber: legacyNumber,
      stepUpToken: legacyStepUp.token,
    });
    expect(legacyGrant.previousAccount.maskedAccountNumber).toContain('3334');
    const backfilled = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.vendorSettlementAccount.findUnique({ where: { id: legacy.id } }),
    );
    expect(backfilled?.account_number_hash).toBeTruthy();
    expect(backfilled?.encrypted_account_number).toBeTruthy();

    const corruptVendor = await createUser('vendor-corrupt-grant', 'VENDOR');
    const corruptNumber = '5556667778';
    const corrupt = await createVendorDestination(corruptVendor, corruptNumber);
    await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.vendorSettlementAccount.update({
        where: { id: corrupt.id },
        data: {
          bank_account_identifier: corruptNumber,
          encrypted_account_number: 'v1:corrupt-envelope',
          // Even a matching fingerprint must not bypass the unreadable envelope.
          account_number_hash: computeBankAccountHash('001', corruptNumber),
        },
      }),
    );
    const corruptStepUp = await issueStepUpToken({
      userId: corruptVendor.userId,
      password: TEST_PASSWORD,
      purpose: 'PAYOUT_DESTINATION_CHANGE',
    });
    await expect(verifyPreviousPayoutAccount({
      userId: corruptVendor.userId,
      accountType: 'VENDOR',
      previousAccountNumber: corruptNumber,
      stepUpToken: corruptStepUp.token,
    })).rejects.toMatchObject({ statusCode: 401 });
    const grants = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
      tx.payoutAccountChangeVerification.count({
        where: { user_id: corruptVendor.userId, status: 'VERIFIED' },
      }),
    );
    expect(grants).toBe(0);
  }, 30_000);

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
