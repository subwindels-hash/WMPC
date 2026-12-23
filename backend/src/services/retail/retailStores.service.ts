// ============================================================
// WMPC Retail Stores — stores, branches, POS terminals, cashiers,
// shifts and the audited cash ledger.
// ============================================================

import { randomBytes, createHash } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext, type RequestContext } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { authIdentityContext } from '../auth.service.js';
import { hashPassword } from '../../utils/hash.js';
import { appendRealtimeEvent } from '../realtimeEvent.service.js';
import { computeShiftClosing, newAuditRef } from './retailTypes.js';
import { creditBranchStock, syncAggregateStock, hydrateLocationProducts } from './retailInventory.service.js';

const prisma = new PrismaClient(prismaClientOptions());

export function retailUserContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'retail.user',
    requestId: undefined,
  };
}

export async function resolveRetailUserTenant(userId: number): Promise<number | null> {
  const u = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { id: userId }, select: { tenant_id: true } }),
  );
  return u?.tenant_id ?? null;
}

/** Ensure the CASHIER platform role exists (migration adds the enum value). */
export async function ensureCashierRole(dbtx: PrismaClient): Promise<number> {
  const existing = await dbtx.role.findUnique({ where: { name: 'CASHIER' } });
  if (existing) return existing.id;
  const created = await dbtx.role.create({ data: { name: 'CASHIER' } }).catch(async (err) => {
    if ((err as { code?: string }).code === 'P2002') {
      return dbtx.role.findUniqueOrThrow({ where: { name: 'CASHIER' } });
    }
    throw err;
  });
  return created.id;
}

function hashDeviceToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

// ------------------------------------------------------------------
// Stores
// ------------------------------------------------------------------

export interface StoreInput {
  name: string;
  code: string;
  logoUrl?: string;
  coverImageUrl?: string;
  managerUserId?: number;
  contactEmail?: string;
  contactPhone?: string;
  country?: string;
  state?: string;
  city?: string;
  address?: string;
  latitude?: number;
  longitude?: number;
  operatingHours?: Record<string, unknown>;
  allowPickup?: boolean;
  allowDelivery?: boolean;
}

export async function createRetailStore(vendorId: number, input: StoreInput) {
  return withTenantContext(getServiceContext('retail.stores'), async (dbtx) => {
    const prisma = dbtx;
    const code = input.code.trim().toUpperCase();
    const existing = await prisma.retailStore.findFirst({
      where: { vendor_id: vendorId, code },
    });
    if (existing) throw createError(409, 'STORE_CODE_EXISTS', `Store code ${code} already exists for this vendor`);
    const store = await prisma.retailStore.create({
      data: withTenantId({
        vendor_id: vendorId,
        name: input.name,
        code,
        logo_url: input.logoUrl ?? null,
        cover_image_url: input.coverImageUrl ?? null,
        manager_user_id: input.managerUserId ?? null,
        contact_email: input.contactEmail ?? null,
        contact_phone: input.contactPhone ?? null,
        country: (input.country ?? 'NG').toUpperCase(),
        state: input.state ?? null,
        city: input.city ?? null,
        address: input.address ?? null,
        latitude: input.latitude ?? null,
        longitude: input.longitude ?? null,
        operating_hours: (input.operatingHours ?? {}) as never,
        allow_pickup: input.allowPickup ?? true,
        allow_delivery: input.allowDelivery ?? true,
        created_by: vendorId,
      }),
    });
    await appendRealtimeEvent(prisma as never, {
      eventType: 'store.status_changed',
      entityType: 'retail_store',
      entityId: store.id,
      tenantAudience: true,
      roles: ['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'],
      payload: { action: 'created', code: store.code, version: store.created_at.toISOString() },
    });
    return store;
  });
}

export async function listRetailStores(vendorId: number) {
  return withTenantContext(retailUserContext(await resolveRetailUserTenant(vendorId)), async (dbtx) => {
    return dbtx.retailStore.findMany({
      where: { vendor_id: vendorId },
      include: { branches: { include: { _count: { select: { terminals: true, cashiers: true, inventory: true } } } }, _count: { select: { branches: true, terminals: true } } },
      orderBy: { created_at: 'desc' },
    });
  });
}

export async function updateRetailStore(vendorId: number, storeId: number, input: Partial<StoreInput> & { status?: string; posEnabled?: boolean }) {
  return withTenantContext(getServiceContext('retail.stores'), async (dbtx) => {
    const prisma = dbtx;
    const store = await prisma.retailStore.findFirst({ where: { id: storeId, vendor_id: vendorId } });
    if (!store) throw createError(404, 'STORE_NOT_FOUND', 'Store not found');
    const updated = await prisma.retailStore.update({
      where: { id: storeId },
      data: {
        ...(input.name ? { name: input.name } : {}),
        ...(input.logoUrl !== undefined ? { logo_url: input.logoUrl } : {}),
        ...(input.coverImageUrl !== undefined ? { cover_image_url: input.coverImageUrl } : {}),
        ...(input.contactEmail !== undefined ? { contact_email: input.contactEmail } : {}),
        ...(input.contactPhone !== undefined ? { contact_phone: input.contactPhone } : {}),
        ...(input.state !== undefined ? { state: input.state } : {}),
        ...(input.city !== undefined ? { city: input.city } : {}),
        ...(input.address !== undefined ? { address: input.address } : {}),
        ...(input.latitude !== undefined ? { latitude: input.latitude } : {}),
        ...(input.longitude !== undefined ? { longitude: input.longitude } : {}),
        ...(input.operatingHours ? { operating_hours: input.operatingHours as never } : {}),
        ...(input.allowPickup !== undefined ? { allow_pickup: input.allowPickup } : {}),
        ...(input.allowDelivery !== undefined ? { allow_delivery: input.allowDelivery } : {}),
        ...(input.status ? { status: input.status } : {}),
        ...(input.posEnabled !== undefined ? { pos_enabled: input.posEnabled } : {}),
      },
    });
    await appendRealtimeEvent(prisma as never, {
      eventType: 'store.status_changed',
      entityType: 'retail_store',
      entityId: storeId,
      tenantAudience: true,
      roles: ['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'],
      payload: { action: 'updated', status: updated.status, version: updated.updated_at.toISOString() },
    });
    return updated;
  });
}

// ------------------------------------------------------------------
// Branches
// ------------------------------------------------------------------

export interface BranchInput {
  storeId: number;
  name: string;
  code: string;
  managerUserId?: number;
  contactEmail?: string;
  contactPhone?: string;
  country?: string;
  state?: string;
  city?: string;
  address?: string;
  latitude?: number;
  longitude?: number;
  operatingHours?: Record<string, unknown>;
  onlineFulfilment?: boolean;
  pickupEnabled?: boolean;
  stockroom?: boolean;
}

export async function createRetailBranch(vendorId: number, input: BranchInput) {
  return withTenantContext(getServiceContext('retail.stores'), async (dbtx) => {
    const prisma = dbtx;
    const store = await prisma.retailStore.findFirst({ where: { id: input.storeId, vendor_id: vendorId } });
    if (!store) throw createError(404, 'STORE_NOT_FOUND', 'Store not found');
    const code = input.code.trim().toUpperCase();
    const existing = await prisma.retailBranch.findFirst({ where: { store_id: input.storeId, code } });
    if (existing) throw createError(409, 'BRANCH_CODE_EXISTS', `Branch code ${code} already exists in this store`);
    return prisma.retailBranch.create({
      data: withTenantId({
        store_id: input.storeId,
        name: input.name,
        code,
        manager_user_id: input.managerUserId ?? null,
        contact_email: input.contactEmail ?? null,
        contact_phone: input.contactPhone ?? null,
        country: (input.country ?? store.country ?? 'NG').toUpperCase(),
        state: input.state ?? store.state ?? null,
        city: input.city ?? store.city ?? null,
        address: input.address ?? store.address ?? null,
        latitude: input.latitude ?? null,
        longitude: input.longitude ?? null,
        operating_hours: (input.operatingHours ?? store.operating_hours ?? {}) as never,
        online_fulfilment: input.onlineFulfilment ?? true,
        pickup_enabled: input.pickupEnabled ?? true,
        stockroom: input.stockroom ?? false,
        created_by: vendorId,
      }),
    });
  });
}

export async function listRetailBranches(vendorId: number, storeId?: number) {
  return withTenantContext(retailUserContext(await resolveRetailUserTenant(vendorId)), async (dbtx) => {
    return dbtx.retailBranch.findMany({
      where: { store: { vendor_id: vendorId }, ...(storeId ? { store_id: storeId } : {}) },
      include: {
        store: { select: { id: true, name: true, code: true } },
        _count: { select: { terminals: true, cashiers: true, inventory: true } },
      },
      orderBy: { created_at: 'asc' },
    });
  });
}

export async function updateRetailBranch(vendorId: number, branchId: number, input: Partial<Omit<BranchInput, 'storeId' | 'code'>> & { status?: string }) {
  return withTenantContext(getServiceContext('retail.stores'), async (dbtx) => {
    const prisma = dbtx;
    const branch = await prisma.retailBranch.findFirst({
      where: { id: branchId, store: { vendor_id: vendorId } },
    });
    if (!branch) throw createError(404, 'BRANCH_NOT_FOUND', 'Branch not found');
    return prisma.retailBranch.update({
      where: { id: branchId },
      data: {
        ...(input.name ? { name: input.name } : {}),
        ...(input.contactEmail !== undefined ? { contact_email: input.contactEmail } : {}),
        ...(input.contactPhone !== undefined ? { contact_phone: input.contactPhone } : {}),
        ...(input.state !== undefined ? { state: input.state } : {}),
        ...(input.city !== undefined ? { city: input.city } : {}),
        ...(input.address !== undefined ? { address: input.address } : {}),
        ...(input.latitude !== undefined ? { latitude: input.latitude } : {}),
        ...(input.longitude !== undefined ? { longitude: input.longitude } : {}),
        ...(input.operatingHours ? { operating_hours: input.operatingHours as never } : {}),
        ...(input.onlineFulfilment !== undefined ? { online_fulfilment: input.onlineFulfilment } : {}),
        ...(input.pickupEnabled !== undefined ? { pickup_enabled: input.pickupEnabled } : {}),
        ...(input.status ? { status: input.status } : {}),
      },
    });
  });
}

// ------------------------------------------------------------------
// POS terminals
// ------------------------------------------------------------------

export async function registerPosTerminal(
  vendorId: number,
  input: { storeId: number; branchId: number; name: string; code: string; enableOffline?: boolean; offlineCreditLimit?: number; appVersion?: string },
) {
  return withTenantContext(getServiceContext('retail.stores'), async (dbtx) => {
    const prisma = dbtx;
    const branch = await prisma.retailBranch.findFirst({
      where: { id: input.branchId, store_id: input.storeId, store: { vendor_id: vendorId } },
    });
    if (!branch) throw createError(404, 'BRANCH_NOT_FOUND', 'Branch not found for this store');
    const code = input.code.trim().toUpperCase();
    const existing = await prisma.posTerminal.findUnique({ where: { code } });
    if (existing) throw createError(409, 'TERMINAL_CODE_EXISTS', `Terminal code ${code} is already registered`);
    const deviceToken = randomBytes(32).toString('hex');
    const terminal = await prisma.posTerminal.create({
      data: withTenantId({
        store_id: input.storeId,
        branch_id: input.branchId,
        name: input.name,
        code,
        device_token_hash: hashDeviceToken(deviceToken),
        enable_offline: input.enableOffline ?? true,
        offline_credit_limit: input.offlineCreditLimit ?? 50,
        app_version: input.appVersion ?? null,
        registered_by: vendorId,
        status: 'ACTIVE',
      }),
    });
    // The plaintext device token is returned ONCE — the POS client stores it.
    return { terminal, deviceToken };
  });
}

export async function listPosTerminals(vendorId: number, opts: { storeId?: number; branchId?: number } = {}) {
  return withTenantContext(retailUserContext(await resolveRetailUserTenant(vendorId)), async (dbtx) => {
    return dbtx.posTerminal.findMany({
      where: {
        store: { vendor_id: vendorId },
        ...(opts.storeId ? { store_id: opts.storeId } : {}),
        ...(opts.branchId ? { branch_id: opts.branchId } : {}),
      },
      include: { branch: { select: { id: true, name: true, code: true } }, store: { select: { id: true, name: true } } },
      orderBy: { created_at: 'desc' },
    });
  });
}

export async function setPosTerminalStatus(vendorId: number, terminalId: number, status: 'ACTIVE' | 'SUSPENDED' | 'REVOKED') {
  return withTenantContext(getServiceContext('retail.stores'), async (dbtx) => {
    const prisma = dbtx;
    const terminal = await prisma.posTerminal.findFirst({
      where: { id: terminalId, store: { vendor_id: vendorId } },
    });
    if (!terminal) throw createError(404, 'TERMINAL_NOT_FOUND', 'Terminal not found');
    const updated = await prisma.posTerminal.update({
      where: { id: terminalId },
      data: {
        status,
        ...(status === 'REVOKED' ? { revoked_at: new Date(), device_token_hash: null } : {}),
      },
    });
    await appendRealtimeEvent(prisma as never, {
      eventType: 'store.status_changed',
      entityType: 'pos_terminal',
      entityId: terminalId,
      tenantAudience: true,
      roles: ['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'],
      payload: { action: 'status', status, version: updated.updated_at.toISOString() },
    });
    return updated;
  });
}

export async function touchTerminalSeen(terminalId: number) {
  return withTenantContext(getServiceContext('retail.stores'), async (dbtx) => {
    return dbtx.posTerminal.updateMany({
      where: { id: terminalId, status: 'ACTIVE' },
      data: { last_seen_at: new Date() },
    });
  });
}

/** Resolve a device token (from offline sync / POS kiosk clients). */
export async function resolveTerminalByDeviceToken(deviceToken: string) {
  return withTenantContext(retailUserContext(null), async (dbtx) => {
    const hash = hashDeviceToken(deviceToken);
    const terminal = await dbtx.posTerminal.findFirst({
      where: { device_token_hash: hash, status: 'ACTIVE' },
      include: { branch: true, store: true },
    });
    if (!terminal) throw createError(401, 'INVALID_DEVICE_TOKEN', 'Device token is invalid, revoked or the terminal is suspended');
    return terminal;
  });
}

// ------------------------------------------------------------------
// Cashiers
// ------------------------------------------------------------------

export async function createCashier(
  vendorId: number,
  input: {
    email: string;
    firstName: string;
    lastName: string;
    password: string;
    phone?: string;
    storeId: number;
    branchId: number;
    terminalId?: number;
    name?: string;
    permissionLevel?: 'CASHIER' | 'SUPERVISOR' | 'MANAGER';
    pin?: string;
  },
) {
  if (!process.env.EMAIL_FROM || !process.env.SMTP_HOST) throw createError(503, 'EMAIL_VERIFICATION_UNAVAILABLE', 'Cashier provisioning requires configured verification email delivery');
  const result = await withTenantContext(getServiceContext('retail.stores'), async (dbtx) => {
    const prisma = dbtx as unknown as PrismaClient;
    const branch = await prisma.retailBranch.findFirst({
      where: { id: input.branchId, store_id: input.storeId, store: { vendor_id: vendorId } },
    });
    if (!branch) throw createError(404, 'BRANCH_NOT_FOUND', 'Branch not found for this store');
    if (input.terminalId) {
      const terminal = await prisma.posTerminal.findFirst({
        where: { id: input.terminalId, branch_id: input.branchId, store: { vendor_id: vendorId } },
      });
      if (!terminal) throw createError(404, 'TERMINAL_NOT_FOUND', 'Terminal not found at this branch');
    }
    const existingUser = await prisma.user.findUnique({ where: { email: input.email.toLowerCase() } });
    if (existingUser) throw createError(409, 'EMAIL_EXISTS', 'A user with this email already exists');

    const roleId = await ensureCashierRole(prisma);
    const vendor = await prisma.user.findUnique({ where: { id: vendorId }, select: { tenant_id: true } });
    const passwordHash = await hashPassword(input.password);
    const pinHash = input.pin ? await hashPassword(input.pin) : null;
    const code = `CSH-${randomBytes(4).toString('hex').toUpperCase()}`;
    const displayName = input.name ?? `${input.firstName} ${input.lastName}`.trim();

    const user = await prisma.user.create({
      data: withTenantId({
        email: input.email.toLowerCase(),
        password_hash: passwordHash,
        first_name: input.firstName,
        last_name: input.lastName,
        phone: input.phone ?? null,
        role_id: roleId,
        account_status: 'ACTIVE',
        email_verified: false,
        tenant_id: vendor?.tenant_id ?? vendorId,
      }),
    });
    await prisma.$executeRaw`UPDATE users SET account_deletion_scheduled_at=${new Date(Date.now() + 5 * 24 * 60 * 60 * 1000)} WHERE id=${user.id}`;
    const profile = await prisma.cashierProfile.create({
      data: withTenantId({
        user_id: user.id,
        store_id: input.storeId,
        branch_id: input.branchId,
        terminal_id: input.terminalId ?? null,
        name: displayName,
        code,
        pin_hash: pinHash,
        permission_level: input.permissionLevel ?? 'CASHIER',
        status: 'ACTIVE',
        created_by: vendorId,
      }),
    });
    return { user: { id: user.id, email: user.email, first_name: user.first_name, last_name: user.last_name }, profile };
  });
  await (await import('../auth.service.js')).issueEmailVerification(result.user.id);
  return result;
}

interface CashierUser {
  id: number;
  email: string;
  account_status: string;
}

export async function listCashiers(vendorId: number, opts: { storeId?: number; branchId?: number } = {}) {
  return withTenantContext(retailUserContext(await resolveRetailUserTenant(vendorId)), async (dbtx) => {
    const profiles = await dbtx.cashierProfile.findMany({
      where: {
        store: { vendor_id: vendorId },
        ...(opts.storeId ? { store_id: opts.storeId } : {}),
        ...(opts.branchId ? { branch_id: opts.branchId } : {}),
      },
      include: {
        branch: { select: { id: true, name: true, code: true } },
        terminal: { select: { id: true, name: true, code: true } },
        shifts: { where: { status: 'OPEN' }, take: 1 },
      },
      orderBy: { created_at: 'desc' },
    });
    if (!profiles.length) return [] as Array<(typeof profiles)[number] & { user: CashierUser | null }>;

    // `CashierProfile` stores `user_id` but deliberately declares no Prisma
    // relation to `User`, so the account row has to be joined explicitly. The
    // previous `include: { user: … }` was rejected at validation time
    // ("Unknown field `user` for include statement on model `CashierProfile`")
    // and turned GET /api/v1/retail/cashiers into a 500 for every vendor.
    // The response shape is unchanged: each row still carries `user`.
    const users = await dbtx.user.findMany({
      where: { id: { in: profiles.map((profile) => profile.user_id) } },
      select: { id: true, email: true, account_status: true },
    });
    const usersById = new Map(users.map((user) => [user.id, user]));
    return profiles.map((profile) => ({ ...profile, user: usersById.get(profile.user_id) ?? null }));
  });
}

export async function setCashierStatus(vendorId: number, cashierId: number, status: 'ACTIVE' | 'SUSPENDED') {
  return withTenantContext(getServiceContext('retail.stores'), async (dbtx) => {
    const prisma = dbtx;
    const cashier = await prisma.cashierProfile.findFirst({
      where: { id: cashierId, store: { vendor_id: vendorId } },
    });
    if (!cashier) throw createError(404, 'CASHIER_NOT_FOUND', 'Cashier not found');
    return prisma.cashierProfile.update({ where: { id: cashierId }, data: { status } });
  });
}

/** Load a cashier profile by platform user id (for POS session context). */
export async function getCashierByUserId(userId: number) {
  return withTenantContext(retailUserContext(await resolveRetailUserTenant(userId)), async (dbtx) => {
    return dbtx.cashierProfile.findUnique({
      where: { user_id: userId },
      include: { branch: true, store: true, terminal: true },
    });
  });
}

// ------------------------------------------------------------------
// Shifts + cash ledger
// ------------------------------------------------------------------

export async function openShift(input: {
  cashierUserId: number;
  terminalId?: number;
  openingFloat: number;
}) {
  return withTenantContext(getServiceContext('retail.pos'), async (dbtx) => {
    const prisma = dbtx;
    const cashier = await prisma.cashierProfile.findUnique({
      where: { user_id: input.cashierUserId },
      include: { branch: { select: { store: { select: { status: true } } } } },
    });
    if (!cashier || cashier.status !== 'ACTIVE') throw createError(403, 'CASHIER_INACTIVE', 'Cashier profile missing or suspended');
    if (cashier.branch.store.status !== 'ACTIVE') throw createError(409, 'STORE_INACTIVE', 'Store is not active');
    const open = await prisma.posShift.findFirst({ where: { cashier_id: cashier.id, status: 'OPEN' } });
    if (open) throw createError(409, 'SHIFT_ALREADY_OPEN', `Shift #${open.id} is still open — close it first`);
    if (input.terminalId) {
      const terminal = await prisma.posTerminal.findFirst({
        where: { id: input.terminalId, branch_id: cashier.branch_id, status: 'ACTIVE' },
      });
      if (!terminal) throw createError(404, 'TERMINAL_NOT_FOUND', 'Active terminal not found at this branch');
    }
    const shift = await prisma.posShift.create({
      data: withTenantId({
        cashier_id: cashier.id,
        branch_id: cashier.branch_id,
        terminal_id: input.terminalId ?? cashier.terminal_id ?? null,
        opening_float: input.openingFloat,
        status: 'OPEN',
      }),
    });
    await prisma.posCashMovement.create({
      data: withTenantId({
        shift_id: shift.id,
        type: 'OPENING_FLOAT',
        amount: input.openingFloat,
        method: 'CASH',
        reason: 'Shift opened',
        actor_user_id: input.cashierUserId,
      }),
    });
    return shift;
  });
}

export async function closeShift(input: {
  cashierUserId: number;
  shiftId: number;
  actualClosing: number;
  notes?: string;
  authorizedBy?: number;
}) {
  return withTenantContext(getServiceContext('retail.pos'), async (dbtx) => {
    const prisma = dbtx;
    const cashier = await prisma.cashierProfile.findUnique({ where: { user_id: input.cashierUserId } });
    if (!cashier) throw createError(404, 'CASHIER_NOT_FOUND', 'Cashier not found');
    const shift = await prisma.posShift.findFirst({
      where: { id: input.shiftId, cashier_id: cashier.id, status: 'OPEN' },
    });
    if (!shift) throw createError(404, 'SHIFT_NOT_FOUND', 'Open shift not found for this cashier');

    const movements = await prisma.posCashMovement.findMany({ where: { shift_id: shift.id } });
    const sumType = (type: string, sign = 1) =>
      movements.filter((m) => m.type === type).reduce((s, m) => s + Number(m.amount) * sign, 0);
    const cashSales = movements.filter((m) => m.type === 'SALE' && m.method === 'CASH').reduce((s, m) => s + Number(m.amount), 0);
    const cashRefunds = sumType('REFUND');
    const withdrawals = sumType('WITHDRAWAL');
    const closing = computeShiftClosing({
      openingFloat: Number(shift.opening_float),
      cashSales,
      cashRefunds,
      withdrawals,
      actualClosing: input.actualClosing,
    });

    const updated = await prisma.posShift.update({
      where: { id: shift.id },
      data: {
        status: 'CLOSED',
        closed_at: new Date(),
        closed_by: input.cashierUserId,
        expected_closing: closing.expected,
        actual_closing: input.actualClosing,
        difference: closing.difference,
        notes: input.notes ?? null,
      },
    });
    await prisma.posCashMovement.create({
      data: withTenantId({
        shift_id: shift.id,
        type: 'CLOSING',
        amount: input.actualClosing,
        method: 'CASH',
        reason: closing.balanced ? 'Shift closed — balanced' : `Shift closed — variance ${closing.difference}`,
        actor_user_id: input.cashierUserId,
        authorized_by: input.authorizedBy ?? null,
      }),
    });
    if (!closing.balanced) {
      await prisma.posCashMovement.create({
        data: withTenantId({
          shift_id: shift.id,
          type: 'VARIANCE',
          amount: closing.difference,
          method: 'CASH',
          reason: 'Cash difference at close',
          actor_user_id: input.cashierUserId,
          authorized_by: input.authorizedBy ?? null,
        }),
      });
    }
    return { shift: updated, expected: closing.expected, difference: closing.difference, balanced: closing.balanced };
  });
}

export async function listShifts(vendorId: number, opts: { branchId?: number; status?: string } = {}) {
  return withTenantContext(retailUserContext(await resolveRetailUserTenant(vendorId)), async (dbtx) => {
    return dbtx.posShift.findMany({
      where: {
        branch: { store: { vendor_id: vendorId } },
        ...(opts.branchId ? { branch_id: opts.branchId } : {}),
        ...(opts.status ? { status: opts.status } : {}),
      },
      include: { cashier: { select: { id: true, name: true, code: true } }, branch: { select: { id: true, name: true } }, _count: { select: { transactions: true, cash_movements: true } } },
      orderBy: { opened_at: 'desc' },
      take: 100,
    });
  });
}

export async function recordCashMovement(input: {
  vendorId: number;
  shiftId: number;
  type: 'WITHDRAWAL' | 'REFUND' | 'SALE' | 'OPENING_FLOAT' | 'CLOSING' | 'VARIANCE';
  amount: number;
  method?: string;
  reason?: string;
  actorUserId: number;
  authorizedBy?: number;
  transactionId?: number;
}) {
  return withTenantContext(getServiceContext('retail.pos'), async (dbtx) => {
    const prisma = dbtx;
    const shift = await prisma.posShift.findFirst({
      where: { id: input.shiftId, branch: { store: { vendor_id: input.vendorId } } },
      include: { cashier: true },
    });
    if (!shift) throw createError(404, 'SHIFT_NOT_FOUND', 'Shift not found');
    if (input.type === 'WITHDRAWAL') {
      // Cash withdrawal from the drawer needs manager/supervisor authorization.
      const actor = await prisma.cashierProfile.findUnique({ where: { user_id: input.actorUserId } });
      const isAuthorized =
        !!input.authorizedBy ||
        actor?.permission_level === 'MANAGER' ||
        actor?.permission_level === 'SUPERVISOR';
      if (!isAuthorized) {
        throw createError(403, 'AUTHORIZATION_REQUIRED', 'Cash withdrawals require supervisor or manager authorization');
      }
    }
    const movement = await prisma.posCashMovement.create({
      data: withTenantId({
        shift_id: shift.id,
        transaction_id: input.transactionId ?? null,
        type: input.type,
        amount: input.amount,
        method: input.method ?? 'CASH',
        reason: input.reason ?? null,
        actor_user_id: input.actorUserId,
        authorized_by: input.authorizedBy ?? null,
      }),
    });
    return movement;
  });
}

export async function listCashMovements(vendorId: number, opts: { shiftId?: number; branchId?: number } = {}) {
  return withTenantContext(retailUserContext(await resolveRetailUserTenant(vendorId)), async (dbtx) => {
    return dbtx.posCashMovement.findMany({
      where: {
        ...(opts.shiftId
          ? { shift_id: opts.shiftId }
          : {
              shift: {
                ...(opts.branchId ? { branch_id: opts.branchId } : {}),
                branch: { store: { vendor_id: vendorId } },
              },
            }),
      },
      include: { shift: { select: { id: true, cashier_id: true } } },
      orderBy: { created_at: 'desc' },
      take: 200,
    });
  });
}

// ------------------------------------------------------------------
// Branch stock seeding / adjustment (vendor dashboard)
// ------------------------------------------------------------------

export async function setBranchStock(input: {
  vendorId: number;
  branchId: number;
  productId: number;
  onHand: number;
  costPrice?: number | null;
  reason?: string;
  actorUserId: number;
  /** Absolute set → movement records the signed delta as ADJUSTMENT/INITIAL_STOCK. */
}) {
  return withTenantContext(getServiceContext('retail.inventory'), async (dbtx) => {
    const prisma = dbtx;
    const branch = await prisma.retailBranch.findFirst({
      where: { id: input.branchId, store: { vendor_id: input.vendorId } },
    });
    if (!branch) throw createError(404, 'BRANCH_NOT_FOUND', 'Branch not found');
    const product = await prisma.product.findFirst({ where: { id: input.productId, vendor_id: input.vendorId } });
    if (!product) throw createError(404, 'PRODUCT_NOT_FOUND', 'Product not found for this vendor');

    const bal = await prisma.locationInventory.findUnique({
      where: { branch_id_product_id: { branch_id: input.branchId, product_id: input.productId } },
    });
    const current = bal?.on_hand ?? 0;
    const delta = input.onHand - current;
    if (delta === 0) {
      if (bal && input.costPrice !== undefined && input.costPrice !== null) {
        await prisma.locationInventory.update({ where: { id: bal.id }, data: { cost_price: input.costPrice } });
      }
      return { changed: false, onHand: current };
    }
    const movementType = bal ? 'ADJUSTMENT' : 'INITIAL_STOCK';
    const auditRef = newAuditRef(movementType);
    if (delta > 0) {
      await creditBranchStock(prisma as never, {
        branchId: input.branchId,
        productId: input.productId,
        quantity: delta,
        movementType,
        referenceType: 'manual_adjustment',
        referenceId: null,
        actorUserId: input.actorUserId,
        reason: input.reason ?? (bal ? 'Manual stock adjustment' : 'Initial branch stock'),
      });
      if (input.costPrice !== undefined && input.costPrice !== null) {
        await prisma.locationInventory.updateMany({
          where: { branch_id: input.branchId, product_id: input.productId },
          data: { cost_price: input.costPrice },
        });
      }
    } else {
      // Downward adjustment needs availability headroom (never eat reserved).
      const { applyLocationMovement } = await import('./retailInventory.service.js');
      await applyLocationMovement(prisma as never, {
        branchId: input.branchId,
        productId: input.productId,
        movementType,
        field: 'on_hand',
        delta,
        referenceType: 'manual_adjustment',
        actorUserId: input.actorUserId,
        reason: input.reason ?? 'Manual stock adjustment (down)',
        auditRef,
      });
      await syncAggregateStock(prisma as never, [input.productId]);
    }
    const after = await prisma.locationInventory.findUnique({
      where: { branch_id_product_id: { branch_id: input.branchId, product_id: input.productId } },
    });
    return { changed: true, onHand: after?.on_hand ?? 0 };
  });
}

export async function listBranchInventory(vendorId: number, opts: { branchId?: number; productId?: number; lowStock?: boolean; search?: string } = {}) {
  return withTenantContext(retailUserContext(await resolveRetailUserTenant(vendorId)), async (dbtx) => {
    const rows = await dbtx.locationInventory.findMany({
      where: {
        branch: { store: { vendor_id: vendorId } },
        ...(opts.branchId ? { branch_id: opts.branchId } : {}),
        ...(opts.productId ? { product_id: opts.productId } : {}),
      },
      include: {
        branch: { select: { id: true, name: true, code: true, store: { select: { id: true, name: true } } } },
      },
      orderBy: { updated_at: 'desc' },
      take: 500,
    });
    const withProducts = await hydrateLocationProducts(dbtx, rows);
    const mapped = withProducts.map((r) => ({
      ...r,
      available: Math.max(0, r.on_hand - r.reserved - r.damaged),
      product_name: r.product?.name ?? '',
    }));
    const filtered = opts.lowStock ? mapped.filter((r) => r.available <= r.low_stock_threshold) : mapped;
    if (!opts.search) return filtered;
    const q = opts.search.toLowerCase();
    return filtered.filter((r) => r.product_name.toLowerCase().includes(q) || (r.product?.sku ?? '').toLowerCase().includes(q));
  });
}

export async function listInventoryMovements(vendorId: number, opts: { branchId?: number; productId?: number; limit?: number } = {}) {
  return withTenantContext(retailUserContext(await resolveRetailUserTenant(vendorId)), async (dbtx) => {
    const rows = await dbtx.locationInventoryMovement.findMany({
      where: {
        branch: { store: { vendor_id: vendorId } },
        ...(opts.branchId ? { branch_id: opts.branchId } : {}),
        ...(opts.productId ? { product_id: opts.productId } : {}),
      },
      include: {
        branch: { select: { id: true, name: true, code: true } },
      },
      orderBy: { created_at: 'desc' },
      take: Math.min(opts.limit ?? 100, 500),
    });
    return hydrateLocationProducts(dbtx, rows);
  });
}
