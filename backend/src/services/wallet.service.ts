import { PrismaClient, Prisma, WalletTransactionCategory } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import crypto from 'crypto';
import { withTenantId, withTenantContext, withFreshTenantContext, getServiceContext, onPostCommit } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { recordAdminAudit } from './adminAudit.service.js';
import { authIdentityContext } from './auth.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 25 (2026-08-12) — Wallet/escrow/payments read posture.
// Wallet balance + ledger history are the USER's OWN data served to
// header-less clients (mobile, API): reads resolve the caller's OWN
// tenant (record-derived via authIdentityContext, module-12 doctrine)
// — a NULL GUC would return zero rows post-FORCE and the wallet UI
// would silently empty. Admin wallet stats are PLATFORM-wide.
// ------------------------------------------------------------------
export function walletUserContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'wallet.user',
    requestId: undefined,
  };
}

export function walletPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'wallet.admin',
    requestId: undefined,
  };
}

export async function resolveWalletUserTenant(userId: number): Promise<number | null> {
  const u = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { id: userId }, select: { tenant_id: true } }),
  );
  return u?.tenant_id ?? null;
}

// ============================================================
// Session 2 (Steps 8–9) — Digital wallet + ledger integrity.
// Deep Batch 2 hardening:
//  • Atomic mutations: every balance change is a guarded conditional
//    update + ledger row inside ONE $transaction (no stale-read math,
//    no double-spend, no orphaned ledger rows).
//  • Idempotency: unique `reference` = idempotency key; caller-supplied
//    references replay 200 with the original transaction.
//  • Double-entry convention: every movement names its contra leg
//    (metadata.contra + related_*); where the counterpart is a wallet,
//    both legs are written (escrow release); where it is the platform
//    escrow payable, the EscrowLedger row IS the contra record.
//  • Reconciliation: reconcileWallet() recomputes balance from the
//    immutable ledger and reports drift — never auto-mutates.
// ============================================================

// ---- Pure helpers (unit-tested, no DB) ----

/** Money math at 2dp (₦ kobo precision), float-safe half-up at the boundary. */
export function toAmount(n: number): number {
  // +1e-9 corrects binary representation error at exact .005 boundaries
  // (e.g. 10000.005 * 100 = 1000000.4999999… → must round up to the kobo).
  return Math.round(n * 100 + 1e-9) / 100;
}

export function availableBalanceOf(balance: number, frozen: number): number {
  return toAmount(balance - frozen);
}

export function assertPositiveAmount(amount: number): void {
  if (!Number.isFinite(amount) || amount <= 0) {
    throw createError(400, 'INVALID_AMOUNT', 'Amount must be positive');
  }
}

export function assertSufficientFunds(available: number, amount: number): void {
  if (amount > available) {
    throw createError(400, 'INSUFFICIENT_BALANCE', `Insufficient balance. Available: ₦${available}`);
  }
}

/** Unique ledger reference (idempotency key) — cryptographically random. */
export function ledgerReferenceFor(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(8).toString('hex').toUpperCase()}`;
}

/** Net of a ledger entry list (COMPLETED rows only): credits − debits. Pure. */
export function ledgerNet(entries: Array<{ type: string; amount: number | string | { toString(): string }; status?: string }>): number {
  let net = 0;
  for (const e of entries) {
    if (e.status && e.status !== 'COMPLETED') continue;
    const amt = Number(e.amount);
    net += e.type === 'CREDIT' ? amt : -amt;
  }
  return toAmount(net);
}

/**
 * Reconciliation report: recorded wallet total (balance + pending/escrow
 * sub-account) vs. Σ(immutable ledger). Frozen is a hold overlay, not money
 * movement. Drift beyond ₦0.005 is a defect signal. Pure.
 */
export function reconciliationReport(input: {
  ledgerNet: number;
  recordedBalance: number;
  recordedPending: number;
}): { computedTotal: number; recordedTotal: number; drift: number; balanced: boolean } {
  const computedTotal = toAmount(input.ledgerNet);
  const recordedTotal = toAmount(input.recordedBalance + input.recordedPending);
  const drift = toAmount(recordedTotal - computedTotal);
  return { computedTotal, recordedTotal, drift, balanced: Math.abs(drift) < 0.005 };
}

// ---- Ensure Wallet Exists ----

export async function ensureWallet(userId: number) {
  // Module 8 (FORCE-RLS adoption): run inside a GUC-scoped tenant
  // transaction. `prisma` below is shadowed onto the tenant-scoped tx,
  // so every read/write in this function flows through withTenantContext.
  // Jobs/workers/webhooks arrive with no ALS request context —
  // getServiceContext then attributes via service identity.
  return withTenantContext(getServiceContext('wallet.service'), async (dbtx) => {
  const prisma = dbtx;

  let wallet = await prisma.wallet.findUnique({ where: { user_id: userId } });
  if (!wallet) {
    // The new row must carry the user's own tenant. The service context above has
    // none, so create it in a fresh transaction scoped to the user's tenant (the
    // same rule getWallet uses); otherwise the tenant_isolation check rejects it.
    const tenantId = await resolveWalletUserTenant(userId);
    wallet = await withFreshTenantContext(walletUserContext(tenantId), async (ctx) =>
      ctx.wallet.create({ data: withTenantId({ user_id: userId }) }),
    );
  }
  return wallet;
  });}

// ---- Get Wallet ----

export async function getWallet(userId: number) {
  // Module 25 — the user's OWN wallet under the user's OWN tenant.
  // Nested ensureWallet reuses this tx (no new SET LOCAL) so a create-on-
  // miss stamps tenant_id from this record-derived context.
  return withTenantContext(walletUserContext(await resolveWalletUserTenant(userId)), async () => {
    const wallet = await ensureWallet(userId);
    return {
      id: wallet.id,
      userId: wallet.user_id,
      balance: wallet.balance,
      pendingBalance: wallet.pending_balance,
      frozenBalance: wallet.frozen_balance,
      availableBalance: Number(wallet.balance) - Number(wallet.frozen_balance),
      currency: wallet.currency,
      isFrozen: wallet.is_frozen,
      createdAt: wallet.created_at,
    };
  });
}

// ---- Fund Wallet (deposit) — atomic + idempotent ----

export async function fundWallet(
  userId: number,
  amount: number,
  reference?: string,
  description?: string
) {
  // Module 8 (FORCE-RLS adoption): run inside a GUC-scoped tenant
  // transaction. `prisma` below is shadowed onto the tenant-scoped tx,
  // so every read/write in this function flows through withTenantContext.
  // Jobs/workers/webhooks arrive with no ALS request context —
  // getServiceContext then attributes via service identity.
  return withTenantContext(getServiceContext('wallet.service'), async (dbtx) => {
  const prisma = dbtx;

  assertPositiveAmount(amount);
  const wallet = await ensureWallet(userId);
  const txReference = reference || ledgerReferenceFor('FUND');

  // Idempotent replay: same reference + same wallet → original result (200).
  if (reference) {
    const existing = await prisma.walletLedger.findUnique({ where: { reference } });
    if (existing) {
      if (existing.wallet_id !== wallet.id) {
        throw createError(409, 'REFERENCE_CONFLICT', 'reference already used by another wallet transaction');
      }
      return { wallet: await prisma.wallet.findUnique({ where: { id: wallet.id } }), transaction: existing, idempotentReplay: true };
    }
  }

  const { transaction, updatedWallet } = await (async (tx) => {
    // Atomic increment — no stale-read math.
    const updatedWallet = await tx.wallet.update({
      where: { id: wallet.id },
      data: { balance: { increment: amount } },
    });
    const balanceAfter = Number(updatedWallet.balance);
    const transaction = await tx.walletLedger.create({
      data: withTenantId({
        wallet_id: wallet.id,
        type: 'CREDIT',
        category: 'DEPOSIT',
        amount,
        balance_before: toAmount(balanceAfter - amount),
        balance_after: balanceAfter,
        reference: txReference,
        description: description || 'Wallet funding',
        status: 'COMPLETED',
        metadata: { contra: 'external_funding_source' },
      }),
    });
    return { transaction, updatedWallet };
  })(dbtx);

  await recordAdminAudit(userId, 'wallet_fund', 'wallet', wallet.id, { amount: amount.toString()});

  return { wallet: updatedWallet, transaction };
  });}

// ---- Withdraw from Wallet (payout) — atomic + guarded ----

export async function withdrawFromWallet(
  userId: number,
  amount: number,
  destination: string,
  reference?: string
) {
  // Module 8 (FORCE-RLS adoption): run inside a GUC-scoped tenant
  // transaction. `prisma` below is shadowed onto the tenant-scoped tx,
  // so every read/write in this function flows through withTenantContext.
  // Jobs/workers/webhooks arrive with no ALS request context —
  // getServiceContext then attributes via service identity.
  return withTenantContext(getServiceContext('wallet.service'), async (dbtx) => {
  const prisma = dbtx;

  assertPositiveAmount(amount);
  const wallet = await ensureWallet(userId);
  if (wallet.is_frozen) {
    throw createError(423, 'WALLET_FROZEN', 'Wallet is frozen — withdrawals are disabled');
  }
  assertSufficientFunds(availableBalanceOf(Number(wallet.balance), Number(wallet.frozen_balance)), amount);
  const txReference = reference || ledgerReferenceFor('WDR');

  // Idempotent replay: same reference + same wallet → original result (200).
  if (reference) {
    const existing = await prisma.walletLedger.findUnique({ where: { reference } });
    if (existing) {
      if (existing.wallet_id !== wallet.id) {
        throw createError(409, 'REFERENCE_CONFLICT', 'reference already used by another wallet transaction');
      }
      return { wallet: await prisma.wallet.findUnique({ where: { id: wallet.id } }), transaction: existing, idempotentReplay: true };
    }
  }

  const { transaction, updatedWallet } = await (async (tx) => {
    // Guarded conditional debit: available = balance − frozen ≥ amount, enforced
    // in the WHERE clause — a concurrent change loses the race atomically.
    const guard = await tx.wallet.updateMany({
      where: {
        id: wallet.id,
        is_frozen: false,
        balance: { gte: toAmount(amount + Number(wallet.frozen_balance)) },
      },
      data: { balance: { decrement: amount } },
    });
    if (guard.count === 0) {
      throw createError(409, 'BALANCE_RACE', 'Balance changed concurrently or became insufficient — retry the request');
    }
    const refreshed = await tx.wallet.findUniqueOrThrow({ where: { id: wallet.id } });
    const balanceAfter = Number(refreshed.balance);
    const transaction = await tx.walletLedger.create({
      data: withTenantId({
        wallet_id: wallet.id,
        type: 'DEBIT',
        category: 'WITHDRAWAL',
        amount,
        balance_before: toAmount(balanceAfter + amount),
        balance_after: balanceAfter,
        reference: txReference,
        description: `Withdrawal to ${destination}`,
        status: 'COMPLETED',
        metadata: { destination, contra: 'external_withdrawal_destination' },
      }),
    });
    return { transaction, updatedWallet: refreshed };
  })(dbtx);

  // Deep Batch 2 (Session 6) — payout notification (rendered through the
  // payout_processed email template by the notification worker; the in-app
  // copy is the raw message). Best-effort, post-commit: the ledger row is the
  // money truth; the notification is courtesy. Module 8: registered as a
  // real post-commit hook so it fires only after the ledger transaction
  // actually commits (previously it merely ran after a shorter inner tx).
  onPostCommit(async () => {
    try {
      const { notify } = await import('./notification.service.js');
      await notify(userId, {
        type: 'WALLET',
        title: 'Payout processed ✅',
        body: `Your payout of ₦${amount.toLocaleString('en-NG', { minimumFractionDigits: 2 })} to ${destination} has been processed.`,
        data: { kind: 'payout', amount: `₦${amount.toLocaleString('en-NG', { minimumFractionDigits: 2 })}`, destination, reference: txReference },
        channels: ['IN_APP', 'EMAIL'],
      });
    } catch (err) {
      console.error('[wallet] payout notify failed:', (err as Error).message);
    }
  });

  return { wallet: updatedWallet, transaction };
  });}

// ---- Pay from Wallet (for order) — atomic + guarded ----
// Contra leg: the platform escrow payable (EscrowLedger row created by the
// caller within the same checkout unit), recorded in metadata.contra.

export async function payFromWallet(
  customerId: number,
  vendorId: number,
  orderId: number,
  amount: number
) {
  // Module 8 (FORCE-RLS adoption): run inside a GUC-scoped tenant
  // transaction. `prisma` below is shadowed onto the tenant-scoped tx,
  // so every read/write in this function flows through withTenantContext.
  // Jobs/workers/webhooks arrive with no ALS request context —
  // getServiceContext then attributes via service identity.
  return withTenantContext(getServiceContext('wallet.service'), async (dbtx) => {
  const prisma = dbtx;

  assertPositiveAmount(amount);
  const wallet = await ensureWallet(customerId);

  if (wallet.is_frozen) {
    throw createError(400, 'WALLET_FROZEN', 'Wallet is frozen');
  }
  assertSufficientFunds(availableBalanceOf(Number(wallet.balance), Number(wallet.frozen_balance)), amount);

  const { newBalance } = await (async (tx) => {
    // Guarded conditional debit + escrow sub-account hold, atomically.
    const guard = await tx.wallet.updateMany({
      where: {
        id: wallet.id,
        is_frozen: false,
        balance: { gte: toAmount(amount + Number(wallet.frozen_balance)) },
      },
      data: {
        balance: { decrement: amount },
        pending_balance: { increment: amount }, // In escrow
      },
    });
    if (guard.count === 0) {
      throw createError(409, 'BALANCE_RACE', 'Balance changed concurrently or became insufficient — retry the request');
    }
    const refreshed = await tx.wallet.findUniqueOrThrow({ where: { id: wallet.id } });
    const balanceAfter = Number(refreshed.balance);
    await tx.walletLedger.create({
      data: withTenantId({
        wallet_id: wallet.id,
        type: 'DEBIT',
        category: 'PURCHASE',
        amount,
        balance_before: toAmount(balanceAfter + amount),
        balance_after: balanceAfter,
        reference: `PAY-${orderId}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
        description: `Payment for order #${orderId}`,
        related_user_id: vendorId,
        related_entity: 'order',
        related_entity_id: orderId,
        status: 'COMPLETED',
        metadata: { contra: 'escrow_payable', escrow_order_id: orderId },
      }),
    });
    return { newBalance: balanceAfter };
  })(dbtx);

  return { success: true, newBalance };
  });}

// ---- Transaction-scoped money primitives (Session 8 Deep Batch 2) ----
// Shared by Show Love gifting, admin refunds (vendor-wallet source), and the
// Nigerian Service Module refunds. Guarded/atomic writes + immutable ledger in
// ONE transaction — the exact Session 2/5/6 doctrine, factored so money paths
// never hand-roll wallet math.

export interface WalletMoneyOpts {
  category?: WalletTransactionCategory;
  description?: string;
  relatedUserId?: number;
  relatedEntity?: string;
  relatedEntityId?: number;
  metadata?: Record<string, unknown>;
}

/**
 * Guarded conditional debit inside an open transaction. Fails with 409
 * BALANCE_RACE when the balance moved concurrently or went insufficient —
 * the caller's transaction rolls back (retry contract). Returns the
 * post-debit balance.
 */
export async function debitWalletInTx(
  tx: Prisma.TransactionClient,
  walletId: number,
  amount: number,
  reference: string,
  opts: WalletMoneyOpts = {}
): Promise<{ balanceAfter: number }> {
  assertPositiveAmount(amount);
  const wallet = await tx.wallet.findUniqueOrThrow({ where: { id: walletId } });
  if (wallet.is_frozen) throw createError(400, 'WALLET_FROZEN', 'Wallet is frozen');
  const guard = await tx.wallet.updateMany({
    where: {
      id: walletId,
      is_frozen: false,
      balance: { gte: toAmount(amount + Number(wallet.frozen_balance)) },
    },
    data: { balance: { decrement: amount } },
  });
  if (guard.count === 0) {
    throw createError(409, 'BALANCE_RACE', 'Balance changed concurrently or became insufficient — retry the request');
  }
  const refreshed = await tx.wallet.findUniqueOrThrow({ where: { id: walletId } });
  const balanceAfter = Number(refreshed.balance);
  await tx.walletLedger.create({
    data: withTenantId({
      wallet_id: walletId,
      type: 'DEBIT',
      category: opts.category ?? 'PURCHASE',
      amount,
      balance_before: toAmount(balanceAfter + amount),
      balance_after: balanceAfter,
      reference,
      description: opts.description,
      related_user_id: opts.relatedUserId,
      related_entity: opts.relatedEntity,
      related_entity_id: opts.relatedEntityId,
      status: 'COMPLETED',
      metadata: (opts.metadata ?? {}) as never,
    }),
  });
  return { balanceAfter };
}

/**
 * Atomic credit inside an open transaction (increment — no stale-read math).
 * Credits are idempotency-guarded by the CALLER's claim (unique reference or
 * state claim); this primitive only performs the atomic increment + ledger.
 */
/**
 * Queue a real-time event inside the caller's transaction.
 *
 * Wallet events are written atomically with the ledger row: if the money move
 * rolls back, no notification is queued; if it commits, the notification is
 * guaranteed to be dispatched (outbox). A failure to queue is swallowed so a
 * NOTIFICATION problem can never roll back a financial transaction.
 */
async function publishRealtimeInTxSafe(
  tx: Prisma.TransactionClient,
  input: { type: string; aggregateType?: string | null; aggregateId?: string | number | null; audience?: Record<string, unknown> | null; payload?: Record<string, unknown> | null; tenantId?: number | null; discriminator?: string | number | null },
): Promise<void> {
  try {
    const { publishRealtimeInTx } = await import('../realtime/outbox.service.js');
    await publishRealtimeInTx(tx, input);
  } catch (error) {
    console.error('[realtime] wallet event queue failed (non-fatal):', (error as Error)?.message);
  }
}

export async function creditWalletInTx(
  tx: Prisma.TransactionClient,
  walletId: number,
  amount: number,
  reference: string,
  opts: WalletMoneyOpts = {}
): Promise<{ balanceAfter: number }> {
  assertPositiveAmount(amount);
  const updated = await tx.wallet.update({
    where: { id: walletId },
    data: { balance: { increment: amount } },
  });
  const balanceAfter = Number(updated.balance);
  const ledger = await tx.walletLedger.create({
    data: withTenantId({
      wallet_id: walletId,
      type: 'CREDIT',
      category: opts.category ?? 'REFUND',
      amount,
      balance_before: toAmount(balanceAfter - amount),
      balance_after: balanceAfter,
      reference,
      description: opts.description,
      related_user_id: opts.relatedUserId,
      related_entity: opts.relatedEntity,
      related_entity_id: opts.relatedEntityId,
      status: 'COMPLETED',
      metadata: (opts.metadata ?? {}) as never,
    }),
  });

  // Real-time wallet push. The event carries the NEW BALANCE as a hint only:
  // clients must re-read GET /wallet for anything financial, because the event
  // can be delivered twice or out of order after a reconnect.
  const owner = await tx.wallet.findUnique({ where: { id: walletId }, select: { user_id: true, tenant_id: true } });
  if (owner) {
    await publishRealtimeInTxSafe(tx, {
      type: 'wallet.balance_updated',
      aggregateType: 'wallet',
      aggregateId: walletId,
      tenantId: owner.tenant_id ?? null,
      audience: { scope: 'USER', userIds: [owner.user_id] },
      payload: { walletId, userId: owner.user_id, balance: balanceAfter, currency: 'NGN', reason: opts.category ?? 'CREDIT' },
      discriminator: ledger?.id ?? reference,
    });
    await publishRealtimeInTxSafe(tx, {
      type: 'wallet.transaction_created',
      aggregateType: 'wallet',
      aggregateId: walletId,
      tenantId: owner.tenant_id ?? null,
      audience: { scope: 'USER', userIds: [owner.user_id] },
      payload: { walletId, userId: owner.user_id, ledgerId: ledger?.id, category: opts.category ?? 'REFUND', amount, balanceAfter, reference },
      discriminator: ledger?.id ?? reference,
    });
  }
  return { balanceAfter };
}

/**
 * Exact decimal credit primitive for financial integrations whose amount must
 * remain a decimal string end-to-end (e.g. provider-confirmed gift-card
 * settlements). It shares the authoritative Wallet + WalletLedger tables and
 * posting convention with creditWalletInTx without coercing money through JS
 * floating-point arithmetic.
 */
export async function creditWalletExactInTx(
  tx: Prisma.TransactionClient,
  walletId: number,
  amount: string,
  reference: string,
  opts: WalletMoneyOpts = {},
): Promise<{ balanceAfter: string }> {
  const decimal = new Prisma.Decimal(amount);
  if (!decimal.isFinite() || decimal.lte(0)) {
    throw createError(400, 'INVALID_AMOUNT', 'Amount must be a positive decimal');
  }
  const updated = await tx.wallet.update({
    where: { id: walletId },
    data: { balance: { increment: decimal } },
  });
  const balanceAfter = new Prisma.Decimal(updated.balance.toString());
  const balanceBefore = balanceAfter.minus(decimal);
  await tx.walletLedger.create({
    data: withTenantId({
      wallet_id: walletId,
      type: 'CREDIT',
      category: opts.category ?? 'REFUND',
      amount: decimal,
      balance_before: balanceBefore,
      balance_after: balanceAfter,
      reference,
      description: opts.description,
      related_user_id: opts.relatedUserId,
      related_entity: opts.relatedEntity,
      related_entity_id: opts.relatedEntityId,
      status: 'COMPLETED',
      metadata: (opts.metadata ?? {}) as never,
    }),
  });
  return { balanceAfter: balanceAfter.toFixed(2) };
}

/**
 * Final (non-escrow) service payment: guarded debit of the customer wallet
 * with an immutable PURCHASE ledger row whose contra is platform service
 * revenue. Unlike payOrderWithWallet this does NOT hold funds in escrow —
 * service purchases (Nigerian module) settle at payment and refund via the
 * REFUND credit path. Deterministic reference `NGSVC-{orderId}` makes retries
 * exact replays (P2002 → 200 replay, never a second charge).
 */
export async function payServiceWithWallet(
  customerId: number,
  orderId: number,
  amount: number,
  description: string
): Promise<{ success: boolean; idempotentReplay: boolean; reference: string }> {
  // Module 8 (FORCE-RLS adoption): run inside a GUC-scoped tenant
  // transaction. `prisma` below is shadowed onto the tenant-scoped tx,
  // so every read/write in this function flows through withTenantContext.
  // Jobs/workers/webhooks arrive with no ALS request context —
  // getServiceContext then attributes via service identity.
  return withTenantContext(getServiceContext('wallet.service'), async (dbtx) => {
  const prisma = dbtx;

  assertPositiveAmount(amount);
  const reference = `NGSVC-${orderId}`;
  const existing = await prisma.walletLedger.findUnique({ where: { reference } });
  if (existing) return { success: true, idempotentReplay: true, reference };

  const wallet = await prisma.wallet.upsert({
    where: { user_id: customerId },
    update: {},
    create: { user_id: customerId },
  });
  await (async (tx) => {
    await debitWalletInTx(tx, wallet.id, amount, reference, {
      description,
      relatedEntity: 'nigerian_service_order',
      relatedEntityId: orderId,
      metadata: { contra: 'platform_service_revenue' },
    });
  })(dbtx);
  return { success: true, idempotentReplay: false, reference };
  });}

// ---- Reconciliation (Steps 8–9) — drift report, never auto-mutates ----

export async function reconcileWallet(userId: number) {
  // Module 25 — the user's OWN ledger under the user's OWN tenant.
  return withTenantContext(walletUserContext(await resolveWalletUserTenant(userId)), async (dbtx) => {
    const prisma = dbtx;
    const wallet = await ensureWallet(userId);
    const entries = await prisma.walletLedger.findMany({
      where: { wallet_id: wallet.id },
      select: { type: true, amount: true, status: true },
    });
    const computed = ledgerNet(entries as never);
    return reconciliationReport({
      ledgerNet: computed,
      recordedBalance: Number(wallet.balance),
      recordedPending: Number(wallet.pending_balance),
    });
  });
}

// ---- Get Transaction History ----

export async function getTransactionHistory(
  userId: number,
  page = 1,
  limit = 20,
  category?: string
) {
  // Module 25 — the user's OWN ledger history under the user's OWN tenant.
  return withTenantContext(walletUserContext(await resolveWalletUserTenant(userId)), async (dbtx) => {
    const prisma = dbtx;
    const wallet = await ensureWallet(userId);
    const skip = (page - 1) * limit;

    const where: any = { wallet_id: wallet.id };
    if (category) where.category = category;

    const [transactions, total] = await Promise.all([
      prisma.walletLedger.findMany({
        where,
        skip,
        take: limit,
        orderBy: { created_at: 'desc' },
      }),
      prisma.walletLedger.count({ where }),
    ]);

    return {
      transactions,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  });
}

// ---- Freeze/Unfreeze Wallet (admin) ----

export async function freezeWallet(
  adminId: number,
  userId: number,
  reason: string
) {
  // Module 8 (FORCE-RLS adoption): run inside a GUC-scoped tenant
  // transaction. `prisma` below is shadowed onto the tenant-scoped tx,
  // so every read/write in this function flows through withTenantContext.
  // Jobs/workers/webhooks arrive with no ALS request context —
  // getServiceContext then attributes via service identity.
  return withTenantContext(getServiceContext('wallet.service'), async (dbtx) => {
  const prisma = dbtx;

  const wallet = await ensureWallet(userId);

  const updated = await prisma.wallet.update({
    where: { id: wallet.id },
    data: {
      is_frozen: true,
      frozen_reason: reason,
      frozen_by: adminId,
      frozen_at: new Date(),
    },
  });

  await prisma.auditLog.create({
    data: withTenantId({
      user_id: adminId,
      action_type: 'wallet_freeze',
      entity_type: 'wallet',
      entity_id: wallet.id,
      metadata: { targetUserId: userId, reason },
    }),
  });

  return updated;
  });}

export async function unfreezeWallet(
  adminId: number,
  userId: number,
  reason: string
) {
  // Module 8 (FORCE-RLS adoption): run inside a GUC-scoped tenant
  // transaction. `prisma` below is shadowed onto the tenant-scoped tx,
  // so every read/write in this function flows through withTenantContext.
  // Jobs/workers/webhooks arrive with no ALS request context —
  // getServiceContext then attributes via service identity.
  return withTenantContext(getServiceContext('wallet.service'), async (dbtx) => {
  const prisma = dbtx;

  const wallet = await ensureWallet(userId);

  const updated = await prisma.wallet.update({
    where: { id: wallet.id },
    data: {
      is_frozen: false,
      frozen_reason: null,
      frozen_by: null,
      frozen_at: null,
    },
  });

  await prisma.auditLog.create({
    data: withTenantId({
      user_id: adminId,
      action_type: 'wallet_unfreeze',
      entity_type: 'wallet',
      entity_id: wallet.id,
      metadata: { targetUserId: userId, reason },
    }),
  });

  return updated;
  });}

// ---- Get Wallet Stats (admin) ----

export async function getWalletStats() {
  // Module 25 — admin wallet totals span ALL tenants.
  return withTenantContext(walletPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const [totalBalance, totalPending, totalFrozen, walletCount] = await Promise.all([
      prisma.wallet.aggregate({ _sum: { balance: true } }),
      prisma.wallet.aggregate({ _sum: { pending_balance: true } }),
      prisma.wallet.aggregate({
        where: { is_frozen: true },
        _sum: { frozen_balance: true },
      }),
      prisma.wallet.count(),
    ]);

    return {
      totalBalance: totalBalance._sum.balance || 0,
      totalPending: totalPending._sum.pending_balance || 0,
      totalFrozen: totalFrozen._sum.frozen_balance || 0,
      walletCount,
    };
  });
}
