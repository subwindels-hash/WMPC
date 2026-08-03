import { PrismaClient, ServiceProvider, NigerianServiceType } from '@prisma/client';
import { createError } from '../middleware/errorHandler.js';
import { getProvider } from './nigeria-providers/index.js';
import type { PurchaseInput } from './nigeria-providers/types.js';

const prisma = new PrismaClient();

// ============================================================
// Session 8 batch 2 — Nigerian Service Module (Steps 96–100)
// Catalog (super-admin controlled) + processing flow:
//   select → pay from wallet → provider request → async status → logs.
// ============================================================

/** Apply the catalog markup to a face value. Pure (unit-tested). */
export function applyMarkup(faceValue: number, markupPct: number): number {
  if (!Number.isFinite(faceValue) || faceValue <= 0) return 0;
  const m = Math.max(0, markupPct || 0);
  return Math.round((faceValue * (1 + m / 100)) * 100) / 100;
}

/** Default catalog (seeded lazily). Pure (unit-tested shape). */
export function defaultCatalog() {
  return [
    { service_type: 'AIRTIME', provider: 'SANDBOX', label: 'Airtime Top-up', category: 'telecom', config: { networks: ['MTN', 'GLO', 'AIRTEL', '9MOBILE'] } },
    { service_type: 'DATA', provider: 'SANDBOX', label: 'Data Bundle', category: 'telecom', config: { networks: ['MTN', 'GLO', 'AIRTEL', '9MOBILE'] } },
    { service_type: 'ELECTRICITY', provider: 'SANDBOX', label: 'Electricity Bills', category: 'utilities', config: { billers: ['IKEDC', 'EKEDC', 'AEDC', 'PHED', 'KEDCO'] } },
    { service_type: 'CABLE_TV', provider: 'SANDBOX', label: 'Cable TV', category: 'utilities', config: { billers: ['DSTV', 'GOTV', 'STARTIMES'] } },
    { service_type: 'EDUCATION', provider: 'SANDBOX', label: 'Education PINs (WAEC/NECO/JAMB)', category: 'education', config: {} },
    { service_type: 'INTERNET', provider: 'SANDBOX', label: 'Internet Plans', category: 'telecom', config: { providers: ['SPECTRANET', 'SMILE', 'SWIFT'] } },
  ];
}

// ---- Catalog ----

export async function listCatalog(opts: { enabledOnly?: boolean } = {}) {
  await ensureDefaultCatalog();
  return prisma.nigerianServiceCatalog.findMany({
    where: opts.enabledOnly ? { is_enabled: true } : {},
    orderBy: [{ category: 'asc' }, { label: 'asc' }],
  });
}

export async function ensureDefaultCatalog() {
  const count = await prisma.nigerianServiceCatalog.count();
  if (count > 0) return;
  await prisma.nigerianServiceCatalog.createMany({ data: defaultCatalog() as never });
}

export async function upsertCatalogEntry(adminId: number, input: {
  serviceType: string; provider?: string; label: string; category?: string; isEnabled?: boolean; priceMarkup?: number; config?: Record<string, unknown>;
}) {
  const provider = (input.provider ?? 'SANDBOX') as ServiceProvider;
  return prisma.nigerianServiceCatalog.upsert({
    where: { service_type_provider: { service_type: input.serviceType as never, provider } },
    update: {
      label: input.label,
      category: input.category ?? 'general',
      ...(input.isEnabled !== undefined ? { is_enabled: input.isEnabled } : {}),
      ...(input.priceMarkup !== undefined ? { price_markup: input.priceMarkup } : {}),
      ...(input.config !== undefined ? { config: input.config as never } : {}),
    },
    create: {
      service_type: input.serviceType as never,
      provider,
      label: input.label,
      category: input.category ?? 'general',
      is_enabled: input.isEnabled ?? true,
      price_markup: input.priceMarkup ?? 0,
      config: (input.config ?? {}) as never,
    },
  });
}

// ---- Purchase (the processing flow) ----

export async function purchaseService(userId: number, input: {
  serviceType: string;
  destination: string;
  productCode?: string;
  amount: number; // face value the user wants
  units?: string;
}) {
  if (!input.destination.trim()) throw createError(400, 'INVALID_INPUT', 'A destination is required');
  if (!Number.isFinite(input.amount) || input.amount <= 0) throw createError(400, 'INVALID_AMOUNT', 'Amount must be positive');

  // 1. Resolve an enabled catalog entry for the service type.
  const entry = await prisma.nigerianServiceCatalog.findFirst({
    where: { service_type: input.serviceType as never, is_enabled: true },
  });
  if (!entry) throw createError(404, 'SERVICE_UNAVAILABLE', 'This service is not available');

  // 2. Compute the charged amount (face value + markup).
  const charge = applyMarkup(input.amount, Number(entry.price_markup));

  // 3. Create the order in PENDING.
  const order = await prisma.nigerianServiceOrder.create({
    data: {
      user_id: userId,
      service_type: input.serviceType as never,
      provider: entry.provider,
      catalog_id: entry.id,
      destination: input.destination.trim(),
      product_code: input.productCode,
      amount: charge,
      units: input.units,
      status: 'INITIATED',
    },
  });
  await log(order.id, 'info', `Order initiated for ${input.serviceType} → ${input.destination}`);

  // 4. Pay from wallet (reuse the existing wallet pay path — SHOW_LOVE-style debit).
  try {
    const { payFromWallet } = await import('./wallet.service.js');
    await payFromWallet(userId, userId, order.id, charge); // vendor = self (platform service)
    await log(order.id, 'info', `Charged wallet ₦${charge}`);
  } catch (err) {
    await prisma.nigerianServiceOrder.update({ where: { id: order.id }, data: { status: 'FAILED', error: 'WALLET_DEBIT_FAILED' } });
    await log(order.id, 'error', 'Wallet debit failed');
    throw err;
  }

  // 5. Call the provider.
  const providerInput: PurchaseInput = {
    orderId: order.id,
    serviceType: input.serviceType,
    destination: input.destination,
    productCode: input.productCode,
    amount: charge,
    units: input.units,
  };
  let result;
  try {
    result = await getProvider(entry.provider).purchase(providerInput);
  } catch (err) {
    // Provider error → refund the wallet and fail the order.
    await refundWallet(userId, charge, order.id, 'provider_error');
    await prisma.nigerianServiceOrder.update({ where: { id: order.id }, data: { status: 'FAILED', error: 'PROVIDER_ERROR' } });
    await log(order.id, 'error', `Provider error: ${(err as Error).message}`);
    throw createError(502, 'PROVIDER_ERROR', 'Service provider error; wallet refunded');
  }

  const status = result.status === 'SUCCESS' ? 'SUCCESS' : result.status === 'PROCESSING' ? 'PROCESSING' : 'FAILED';
  if (status === 'FAILED') {
    await refundWallet(userId, charge, order.id, 'provider_failed');
  }
  const updated = await prisma.nigerianServiceOrder.update({
    where: { id: order.id },
    data: { status: status as never, external_ref: result.externalRef ?? null, error: status === 'FAILED' ? (result.message || 'FAILED') : null },
  });
  await log(order.id, status === 'SUCCESS' ? 'info' : status === 'FAILED' ? 'error' : 'info', `Provider ${entry.provider}: ${result.message || status}`);
  return updated;
}

/** Refund a wallet for a failed service order (best-effort credit). */
async function refundWallet(userId: number, amount: number, orderId: number, reason: string) {
  try {
    const wallet = await prisma.wallet.findUnique({ where: { user_id: userId } });
    if (!wallet) return;
    const before = Number(wallet.balance);
    const after = before + amount;
    await prisma.$transaction([
      prisma.wallet.update({ where: { id: wallet.id }, data: { balance: after } }),
      prisma.walletLedger.create({
        data: {
          wallet_id: wallet.id, type: 'CREDIT', category: 'REFUND', amount,
          balance_before: before, balance_after: after, reference: `NGREFUND-${orderId}-${Date.now()}`,
          description: `Nigerian service refund (${reason})`, related_entity: 'nigerian_service_order', related_entity_id: orderId,
        },
      }),
      prisma.nigerianServiceOrder.update({ where: { id: orderId }, data: { status: 'REFUNDED' } }),
    ]);
    await log(orderId, 'info', `Refunded ₦${amount} to wallet`);
  } catch (e) {
    await log(orderId, 'error', 'Refund failed');
  }
}

/** Poll a PROCESSING order against its provider. */
export async function pollOrderStatus(orderId: number, userId: number) {
  const order = await prisma.nigerianServiceOrder.findUnique({ where: { id: orderId } });
  if (!order) throw createError(404, 'NOT_FOUND', 'Order not found');
  if (order.user_id !== userId) throw createError(403, 'FORBIDDEN', 'Not your order');
  if (!order.external_ref || (order.status !== 'PROCESSING' && order.status !== 'INITIATED')) return order;

  const result = await getProvider(order.provider).checkStatus(order.external_ref);
  if (result.status === 'SUCCESS') {
    await log(orderId, 'info', `Status poll: SUCCESS`);
    return prisma.nigerianServiceOrder.update({ where: { id: orderId }, data: { status: 'SUCCESS' } });
  }
  if (result.status === 'FAILED') {
    await refundWallet(userId, Number(order.amount), orderId, 'provider_failed_on_poll');
    return prisma.nigerianServiceOrder.update({ where: { id: orderId }, data: { status: 'FAILED', error: result.message } });
  }
  return order;
}

export async function listMyOrders(userId: number) {
  return prisma.nigerianServiceOrder.findMany({
    where: { user_id: userId },
    orderBy: { created_at: 'desc' },
    take: 100,
  });
}

export async function getOrderLogs(orderId: number, userId: number) {
  const order = await prisma.nigerianServiceOrder.findUnique({ where: { id: orderId } });
  if (!order) throw createError(404, 'NOT_FOUND', 'Order not found');
  if (order.user_id !== userId) throw createError(403, 'FORBIDDEN', 'Not your order');
  return prisma.nigerianServiceLog.findMany({ where: { order_id: orderId }, orderBy: { created_at: 'asc' } });
}

// ---- Super-admin usage dashboard ----

export async function usageDashboard() {
  const [byStatus, byType, totalVolume, recent] = await Promise.all([
    prisma.nigerianServiceOrder.groupBy({ by: ['status'], _count: true, _sum: { amount: true } }),
    prisma.nigerianServiceOrder.groupBy({ by: ['service_type'], _count: true, _sum: { amount: true } }),
    prisma.nigerianServiceOrder.aggregate({ _sum: { amount: true }, _count: true }),
    prisma.nigerianServiceOrder.findMany({ orderBy: { created_at: 'desc' }, take: 20 }),
  ]);
  return { byStatus, byType, totalVolume: Number(totalVolume._sum.amount ?? 0), totalCount: totalVolume._count, recent };
}

async function log(orderId: number, level: string, message: string) {
  await prisma.nigerianServiceLog.create({ data: { order_id: orderId, level, message } }).catch(() => undefined);
}
