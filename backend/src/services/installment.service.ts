import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext, requestTenantForUser } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { authIdentityContext } from './auth.service.js';
import { createError } from '../middleware/errorHandler.js';
import { debitWalletInTx, creditWalletInTx } from './wallet.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 14 Step 129 — Flexible Payment Products (Installments)
// Custom deposits, installment schedules, reminders, outstanding-balance tracking,
// early payoff, late-payment handling — built entirely on existing double-entry ledger
// (each installment is a scheduled ledger entry against same order), Notification Center,
// Fraud/Collections rules for late payment. Explicitly NOT a new payments engine.
// Pure helpers: generateInstallmentSchedule, outstandingBalance, isOverdue.
// ============================================================

export interface InstallmentInput {
  totalAmount: number;
  depositAmount?: number;
  installments: number; // number of remaining installments
  intervalDays?: number;
  startDate?: Date;
}

export interface ScheduleItem {
  dueDate: Date;
  amount: number;
  index: number;
}

export function generateInstallmentSchedule(input: InstallmentInput): ScheduleItem[] {
  const { totalAmount, depositAmount = 0, installments, intervalDays = 30, startDate = new Date() } = input;
  if (installments <= 0) throw new Error('installments must be > 0');
  const remaining = totalAmount - depositAmount;
  if (remaining < 0) throw new Error('deposit exceeds total');
  const perInstallment = Math.round((remaining / installments) * 100) / 100;
  const schedules: ScheduleItem[] = [];
  let accumulated = 0;
  for (let i = 0; i < installments; i++) {
    const isLast = i === installments - 1;
    const amount = isLast ? Math.round((remaining - accumulated) * 100) / 100 : perInstallment;
    accumulated += amount;
    const dueDate = new Date(startDate);
    dueDate.setDate(dueDate.getDate() + intervalDays * (i + 1));
    schedules.push({ dueDate, amount, index: i + 1 });
  }
  return schedules;
}

export function outstandingBalance(schedules: Array<{ amount: number; is_paid: boolean }>): number {
  return schedules.filter(s => !s.is_paid).reduce((sum, s) => sum + Number(s.amount), 0);
}

export function isOverdue(dueDate: Date, isPaid: boolean): boolean {
  if (isPaid) return false;
  return new Date(dueDate).getTime() < Date.now();
}

/** Deterministic installment payment reference (idempotency key). Pure (unit-tested). */
export function installmentReference(planId: number, scheduleId: number): string {
  return `INST-${planId}-${scheduleId}`;
}

/** Deterministic early-payoff reference. Pure (unit-tested). */
export function payoffReference(planId: number): string {
  return `INST-${planId}-PAYOFF`;
}


// ------------------------------------------------------------------
// Module 22 — installment plans are the CUSTOMER's OWN data: reads
// resolve the caller's OWN tenant (record-derived via
// authIdentityContext, module-12 doctrine).
// ------------------------------------------------------------------
export function installmentUserContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'installment.user',
    requestId: undefined,
  };
}

export async function resolveInstallmentUserTenant(userId: number): Promise<number | null> {
  // Reuse the tenant already resolved for this user by the auth middleware in
  // this request (same row, same request); only fall back to a second identity
  // transaction when there is no authenticated request context.
  const requestTenant = requestTenantForUser(userId);
  if (requestTenant !== null) return requestTenant;
  const u = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { id: userId }, select: { tenant_id: true } }),
  );
  return u?.tenant_id ?? null;
}

export async function createInstallmentPlan(input: { productId: number; orderId?: number; customerId: number; totalAmount: number; depositAmount?: number; installments?: number; intervalDays?: number }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('installment.service'), async (dbtx) => {
  const prisma = dbtx;

  const product = await prisma.product.findUnique({ where: { id: input.productId } });
  if (!product) throw createError(404, 'NOT_FOUND', 'Product not found');
  // product_type INSTALLMENT or any product that allows installments
  const plan = await prisma.installmentPlan.create({
    data: withTenantId({
      product_id: input.productId,
      order_id: input.orderId,
      customer_id: input.customerId,
      total_amount: input.totalAmount,
      deposit_amount: input.depositAmount ?? 0,
      installments: input.installments ?? 3,
      interval_days: input.intervalDays ?? 30,
      status: 'ACTIVE',
    }),
  });

  const scheduleItems = generateInstallmentSchedule({
    totalAmount: input.totalAmount,
    depositAmount: input.depositAmount ?? 0,
    installments: input.installments ?? 3,
    intervalDays: input.intervalDays ?? 30,
  });

  for (const item of scheduleItems) {
    await prisma.installmentSchedule.create({
    data: withTenantId({
        plan_id: plan.id,
        due_date: item.dueDate,
        amount: item.amount,
      }),
    });
  }

  return prisma.installmentPlan.findUnique({ where: { id: plan.id }, include: { schedules: true } });
  });}

export async function payInstallment(scheduleId: number, customerId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('installment.service'), async (dbtx) => {
  const prisma = dbtx;

  const schedule = await prisma.installmentSchedule.findUnique({ where: { id: scheduleId }, include: { plan: { include: { product: true } } } });
  if (!schedule) throw createError(404, 'NOT_FOUND', 'Schedule not found');
  if (schedule.plan.customer_id !== customerId) throw createError(403, 'FORBIDDEN', 'Not your installment');
  if (schedule.is_paid) throw createError(400, 'ALREADY_PAID', 'Already paid');

  const amount = Number(schedule.amount);
  const reference = installmentReference(schedule.plan.id, schedule.id);

  // Deep Batch 2 (Session 14): real money movement. Previously this "simulated
  // by marking paid and generating a wallet_ref" — no debit, no ledger, a
  // fabricated reference; a customer could mark installments paid without
  // paying. Now ONE transaction: guarded conditional schedule claim (is_paid
  // false → true) + guarded customer wallet debit + vendor wallet credit +
  // immutable ledger legs (deterministic INST-{plan}-{schedule} reference =
  // exact replay, never a double charge). Any failure rolls back — the
  // schedule stays unpaid and the customer is charged nothing.
  const updated = await (async (tx) => {
    const claimed = await tx.installmentSchedule.updateMany({
      where: { id: schedule.id, is_paid: false, wallet_ref: null },
      data: { is_paid: true, paid_at: new Date(), wallet_ref: reference },
    });
    if (claimed.count === 0) {
      throw createError(409, 'INSTALLMENT_STATE_CHANGED', 'Installment already paid or changed concurrently — no funds moved');
    }
    const customerWallet = await tx.wallet.upsert({
      where: { user_id: customerId },
      update: {},
      create: { user_id: customerId },
    });
    await debitWalletInTx(tx, customerWallet.id, amount, reference, {
      category: 'PURCHASE',
      description: `Installment ${schedule.id} of plan #${schedule.plan.id} (${schedule.plan.product.name})`,
      relatedUserId: schedule.plan.product.vendor_id,
      relatedEntity: 'installment_schedule',
      relatedEntityId: schedule.id,
      metadata: { contra: 'installment_payable', plan_id: schedule.plan.id },
    });
    const vendorWallet = await tx.wallet.upsert({
      where: { user_id: schedule.plan.product.vendor_id },
      update: {},
      create: { user_id: schedule.plan.product.vendor_id },
    });
    await creditWalletInTx(tx, vendorWallet.id, amount, `${reference}-in`, {
      category: 'SALE',
      description: `Installment ${schedule.id} of plan #${schedule.plan.id}`,
      relatedUserId: customerId,
      relatedEntity: 'installment_schedule',
      relatedEntityId: schedule.id,
      metadata: { contra: 'installment_receivable', plan_id: schedule.plan.id },
    });
    const remaining = await tx.installmentSchedule.count({ where: { plan_id: schedule.plan.id, is_paid: false } });
    if (remaining === 0) {
      await tx.installmentPlan.update({ where: { id: schedule.plan.id }, data: { status: 'COMPLETED' } });
    }
    return tx.installmentSchedule.findUniqueOrThrow({ where: { id: schedule.id } });
  })(dbtx);

  return updated;
  });}

export async function listCustomerPlans(customerId: number) {
  // Module 22 — the customer's OWN installment plans under the customer's
  // OWN tenant (record-derived).
  return withTenantContext(installmentUserContext(await resolveInstallmentUserTenant(customerId)), async (dbtx) => {
    const prisma = dbtx;
    return prisma.installmentPlan.findMany({ where: { customer_id: customerId }, orderBy: { created_at: 'desc' }, include: { schedules: true, product: { select: { name: true } } } });
  });
}

export async function earlyPayoff(planId: number, customerId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('installment.service'), async (dbtx) => {
  const prisma = dbtx;

  const plan = await prisma.installmentPlan.findUnique({
    where: { id: planId },
    include: { schedules: true, product: true },
  });
  if (!plan) throw createError(404, 'NOT_FOUND', 'Plan not found');
  if (plan.customer_id !== customerId) throw createError(403, 'FORBIDDEN', 'Not your plan');
  const unpaid = plan.schedules.filter(s => !s.is_paid);
  const totalOutstanding = outstandingBalance(unpaid as any);
  if (totalOutstanding <= 0) return { paid: false, total_paid: 0, count: 0, note: 'already paid' };

  const reference = payoffReference(plan.id);

  // Deep Batch 2 (Session 14): real early payoff — ONE transaction: guarded
  // plan claim (ACTIVE → PROCESSING), guarded customer debit of the full
  // outstanding + vendor credit + ledger legs, then each unpaid schedule
  // claimed paid (deterministic refs). Previously this marked every schedule
  // paid with fabricated wallet_refs and zero money movement.
  await (async (tx) => {
    const planClaim = await tx.installmentPlan.updateMany({
      where: { id: plan.id, status: 'ACTIVE' },
      data: { status: 'PROCESSING' },
    });
    if (planClaim.count === 0) {
      throw createError(409, 'PLAN_STATE_CHANGED', 'Plan already completed or changed — no funds moved');
    }
    const customerWallet = await tx.wallet.upsert({ where: { user_id: customerId }, update: {}, create: { user_id: customerId } });
    await debitWalletInTx(tx, customerWallet.id, totalOutstanding, reference, {
      category: 'PURCHASE',
      description: `Early payoff of installment plan #${plan.id} (${plan.product.name})`,
      relatedUserId: plan.product.vendor_id,
      relatedEntity: 'installment_plan',
      relatedEntityId: plan.id,
      metadata: { contra: 'installment_payable', payoff: true },
    });
    const vendorWallet = await tx.wallet.upsert({ where: { user_id: plan.product.vendor_id }, update: {}, create: { user_id: plan.product.vendor_id } });
    await creditWalletInTx(tx, vendorWallet.id, totalOutstanding, `${reference}-in`, {
      category: 'SALE',
      description: `Early payoff of installment plan #${plan.id}`,
      relatedUserId: customerId,
      relatedEntity: 'installment_plan',
      relatedEntityId: plan.id,
      metadata: { contra: 'installment_receivable', payoff: true },
    });
    for (const s of unpaid) {
      await tx.installmentSchedule.updateMany({
        where: { id: s.id, is_paid: false },
        data: { is_paid: true, paid_at: new Date(), wallet_ref: installmentReference(plan.id, s.id) },
      });
    }
    await tx.installmentPlan.updateMany({
      where: { id: plan.id, status: 'PROCESSING' },
      data: { status: 'COMPLETED' },
    });
  })(dbtx);

  return { paid: true, total_paid: totalOutstanding, count: unpaid.length, reference };
  });}
