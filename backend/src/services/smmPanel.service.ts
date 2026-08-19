import { PrismaClient, Prisma, type SmmOrder, type SmmService, type SmmProvider } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { recordAdminAudit } from './adminAudit.service.js';
import { SmmProviderClient, type SmmProviderCredentials } from './smm/smmProviderClient.js';
import {
  applyRateMarkup,
  chargeForQuantity,
  isTerminalSmmStatus,
  nextSyncDelayMs,
  normalizeProviderStatus,
  normalizeSmmLink,
  partialRefundAmount,
  planSmmOrder,
  redactSmmPayload,
  type SmmOrderStatusName,
  type SmmServiceKindName,
} from './smm/smmRules.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// SMM Panel service (2026-08-19)
//
// The SmartPanel reseller engine rebuilt on the WMPC stack. Ownership split:
//   • provider catalog + service sync ....... platform-global (admin)
//   • orders + wallet money ................. the user's OWN data
//
// Money doctrine (unchanged from the rest of the platform):
//   • deterministic wallet references — SMM-<id>, SMM-REFUND-<id>,
//     SMM-PARTIAL-<id> — so any replay is an exact no-op
//   • guarded conditional status claims (updateMany + count check), never a
//     blind update, on every transition that gates money
//   • the provider is only called AFTER the debit is durable, and a provider
//     failure refunds inside the same guarded claim
// ============================================================

export function smmPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'smmPanel.public',
    requestId: undefined,
  };
}

const BILLING_CURRENCY = 'NGN';
const MAX_SYNC_ATTEMPTS = 60;

export function smmSecretKey(code: string): string {
  return `smm.provider.${code}.api_key`;
}

function masterKey(): string {
  const key = process.env.SECRETS_MASTER_KEY ?? process.env.JWT_ACCESS_SECRET;
  if (!key) throw createError(500, 'SECRETS_KEY_MISSING', 'SECRETS_MASTER_KEY or JWT_ACCESS_SECRET is required');
  return key;
}

export function normalizeProviderCode(raw: string): string {
  const code = String(raw ?? '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '_');
  if (code.length < 2 || code.length > 40) {
    throw createError(400, 'INVALID_PROVIDER_CODE', 'Provider code must be 2–40 characters (letters, digits, _ or -)');
  }
  return code;
}

/** Map a provider `type` string onto the WMPC service kind. */
export function providerServiceKind(raw: unknown): SmmServiceKindName {
  const key = String(raw ?? '').toLowerCase().replace(/[^a-z]/g, '');
  if (key.includes('customcomment')) return 'CUSTOM_COMMENTS';
  if (key.includes('package')) return 'PACKAGE';
  if (key.includes('dripfeed')) return 'DRIP_FEED';
  if (key.includes('subscription')) return 'SUBSCRIPTIONS';
  if (key.includes('mention')) return 'MENTIONS';
  if (key.includes('poll')) return 'POLL';
  return 'DEFAULT';
}

// ---- Providers ----------------------------------------------------------

export interface SmmProviderView {
  id: number; code: string; name: string; apiUrl: string; isActive: boolean; isSandbox: boolean;
  balance: number; balanceCurrency: string; defaultMarkupPct: number; timeoutMs: number;
  serviceCount: number; lastSyncedAt: Date | null; lastError: string | null; hasApiKey: boolean;
  description: string | null;
}

function providerView(row: SmmProvider): SmmProviderView {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    apiUrl: row.api_url,
    isActive: row.is_active,
    isSandbox: row.is_sandbox,
    balance: Number(row.balance),
    balanceCurrency: row.balance_currency,
    defaultMarkupPct: Number(row.default_markup_pct),
    timeoutMs: row.timeout_ms,
    serviceCount: row.service_count,
    lastSyncedAt: row.last_synced_at,
    lastError: row.last_error,
    // The key itself is NEVER returned — only whether one is stored.
    hasApiKey: !!row.secret_key_ref,
    description: row.description,
  };
}

export async function listProviders(): Promise<SmmProviderView[]> {
  return withTenantContext(smmPlatformContext(), async (dbtx) => {
    const rows = await dbtx.smmProvider.findMany({ orderBy: [{ is_active: 'desc' }, { name: 'asc' }] });
    return rows.map(providerView);
  });
}

export interface UpsertProviderInput {
  id?: number;
  code?: string;
  name: string;
  apiUrl?: string;
  apiKey?: string;
  isActive?: boolean;
  isSandbox?: boolean;
  defaultMarkupPct?: number;
  timeoutMs?: number;
  description?: string;
}

export async function upsertProvider(adminId: number, input: UpsertProviderInput): Promise<SmmProviderView> {
  return withTenantContext(getServiceContext('smmPanel.service'), async (dbtx) => {
    const existing = input.id
      ? await dbtx.smmProvider.findUnique({ where: { id: input.id } })
      : null;
    if (input.id && !existing) throw createError(404, 'SMM_PROVIDER_NOT_FOUND', 'Provider not found');

    const code = normalizeProviderCode(input.code ?? existing?.code ?? input.name);
    const isSandbox = input.isSandbox ?? existing?.is_sandbox ?? true;
    const apiUrl = (input.apiUrl ?? existing?.api_url ?? '').trim();
    if (!isSandbox) {
      if (!/^https:\/\//i.test(apiUrl)) {
        throw createError(400, 'SMM_PROVIDER_INSECURE_URL', 'A live provider requires an https API URL');
      }
    }
    const timeoutMs = input.timeoutMs ?? existing?.timeout_ms ?? 20_000;
    if (!Number.isFinite(timeoutMs) || timeoutMs < 1_000 || timeoutMs > 60_000) {
      throw createError(400, 'INVALID_TIMEOUT', 'Provider timeout must be between 1000 and 60000 milliseconds');
    }
    const markup = input.defaultMarkupPct ?? Number(existing?.default_markup_pct ?? 0);
    if (!Number.isFinite(markup) || markup < 0 || markup > 1000) {
      throw createError(400, 'INVALID_MARKUP', 'Markup must be between 0 and 1000 percent');
    }

    // Credentials are encrypted at rest through the platform secret store; the
    // provider row only keeps the lookup key.
    let secretKeyRef = existing?.secret_key_ref ?? null;
    if (input.apiKey?.trim()) {
      const { storeSecret } = await import('./secretsKeyManagement.service.js');
      const key = smmSecretKey(code);
      await storeSecret(key, input.apiKey.trim(), masterKey(), {
        category: 'api',
        description: `SMM provider API key (${code})`,
      });
      secretKeyRef = key;
    }
    const wantsActive = input.isActive ?? existing?.is_active ?? true;
    if (wantsActive && !isSandbox && !secretKeyRef) {
      throw createError(400, 'SMM_PROVIDER_CREDENTIALS_REQUIRED', 'An API key is required before a live provider can be activated');
    }

    const data = {
      code,
      name: input.name.trim() || code,
      api_url: apiUrl || 'https://sandbox.invalid/api/v2',
      is_active: wantsActive,
      is_sandbox: isSandbox,
      default_markup_pct: markup,
      timeout_ms: Math.trunc(timeoutMs),
      description: input.description?.trim() || null,
      secret_key_ref: secretKeyRef,
    };

    const saved = existing
      ? await dbtx.smmProvider.update({ where: { id: existing.id }, data })
      : await dbtx.smmProvider.create({ data: withTenantId(data) as never });

    await recordAdminAudit(adminId, 'smm_provider_upsert', 'smm_providers', saved.id, {
      code: saved.code, isSandbox: saved.is_sandbox, isActive: saved.is_active,
      credentialUpdated: !!input.apiKey?.trim(),
    });
    return providerView(saved);
  });
}

async function providerCredentials(row: SmmProvider): Promise<SmmProviderCredentials> {
  if (row.is_sandbox) {
    return { code: row.code, apiUrl: row.api_url, apiKey: 'sandbox', timeoutMs: row.timeout_ms, isSandbox: true };
  }
  if (!row.secret_key_ref) {
    throw createError(503, 'SMM_PROVIDER_NOT_CONFIGURED', `${row.name} has no stored API key`);
  }
  const entry = await prisma.secretEntry.findFirst({ where: { key: row.secret_key_ref, is_active: true } });
  if (!entry) throw createError(503, 'SMM_PROVIDER_NOT_CONFIGURED', `${row.name} has no active API key`);
  const { decryptSecret } = await import('./secretsKeyManagement.service.js');
  let apiKey: string;
  try {
    apiKey = decryptSecret(entry.encrypted_value, masterKey());
  } catch {
    // Fail closed after a master-key rotation mismatch.
    throw createError(503, 'SMM_PROVIDER_NOT_CONFIGURED', `${row.name} credentials could not be decrypted`);
  }
  return { code: row.code, apiUrl: row.api_url, apiKey, timeoutMs: row.timeout_ms, isSandbox: false };
}

export async function providerClient(row: SmmProvider): Promise<SmmProviderClient> {
  return new SmmProviderClient(await providerCredentials(row));
}

async function loadProvider(providerId: number): Promise<SmmProvider> {
  const row = await withTenantContext(smmPlatformContext(), async (dbtx) =>
    dbtx.smmProvider.findUnique({ where: { id: providerId } })
  );
  if (!row) throw createError(404, 'SMM_PROVIDER_NOT_FOUND', 'Provider not found');
  return row;
}

export async function syncProviderBalance(adminId: number, providerId: number) {
  const row = await loadProvider(providerId);
  const client = await providerClient(row);
  const { balance, currency } = await client.balance();
  return withTenantContext(getServiceContext('smmPanel.service'), async (dbtx) => {
    const saved = await dbtx.smmProvider.update({
      where: { id: row.id },
      data: { balance, balance_currency: currency, last_error: null },
    });
    await recordAdminAudit(adminId, 'smm_provider_balance_sync', 'smm_providers', row.id, { balance, currency });
    return providerView(saved);
  });
}

export interface SyncServicesResult {
  providerId: number; fetched: number; created: number; updated: number; disabled: number; fxRate: number;
}

/**
 * Pull the provider's service list and reconcile the internal catalog.
 * Mirrors SmartPanel's "Auto Sync Services": name, rate, min, max, dripfeed,
 * refill and cancel capability are refreshed; services that disappeared from
 * the provider are disabled rather than deleted so historical orders keep a
 * valid foreign key.
 */
export async function syncProviderServices(adminId: number, providerId: number): Promise<SyncServicesResult> {
  const row = await loadProvider(providerId);
  const client = await providerClient(row);
  const services = await client.services();

  const { getFxRate } = await import('./localization.service.js');
  const providerCurrency = row.balance_currency || 'USD';
  const fxRate = providerCurrency.toUpperCase() === BILLING_CURRENCY ? 1 : await getFxRate(providerCurrency, BILLING_CURRENCY);
  if (!Number.isFinite(fxRate) || fxRate <= 0) {
    throw createError(503, 'FX_RATE_UNAVAILABLE', `No trusted ${providerCurrency}/${BILLING_CURRENCY} rate is configured`);
  }
  const markup = Number(row.default_markup_pct);

  return withTenantContext(getServiceContext('smmPanel.service'), async (dbtx) => {
    const existing = await dbtx.smmService.findMany({ where: { provider_id: row.id } });
    const byProviderId = new Map(existing.map((service) => [service.provider_service_id, service]));
    const seen = new Set<string>();
    let created = 0;
    let updated = 0;

    for (const service of services) {
      seen.add(service.service);
      const current = byProviderId.get(service.service);
      // An admin-tuned markup on an existing row wins over the provider default.
      const effectiveMarkup = current ? Number(current.markup_pct) : markup;
      const shared = {
        name: service.name.slice(0, 300),
        category: (service.category || 'General').slice(0, 120),
        platform: (service.category || 'General').split(/\s|-/)[0].toUpperCase().slice(0, 40),
        kind: providerServiceKind(service.type) as never,
        provider_rate: service.rate,
        provider_currency: providerCurrency.toUpperCase().slice(0, 3),
        rate: applyRateMarkup(service.rate, effectiveMarkup, fxRate),
        currency: BILLING_CURRENCY,
        markup_pct: effectiveMarkup,
        min_quantity: service.min,
        max_quantity: Math.max(service.min, service.max),
        dripfeed: !!service.dripfeed,
        refill: !!service.refill,
        cancelable: !!service.cancel,
        last_synced_at: new Date(),
      };
      if (current) {
        await dbtx.smmService.update({ where: { id: current.id }, data: shared });
        updated += 1;
      } else {
        await dbtx.smmService.create({
          data: withTenantId({ ...shared, provider_id: row.id, provider_service_id: service.service }) as never,
        });
        created += 1;
      }
    }

    const stale = existing.filter((service) => !seen.has(service.provider_service_id) && service.is_enabled);
    if (stale.length > 0) {
      await dbtx.smmService.updateMany({
        where: { id: { in: stale.map((service) => service.id) } },
        data: { is_enabled: false },
      });
    }

    await dbtx.smmProvider.update({
      where: { id: row.id },
      data: { service_count: seen.size, last_synced_at: new Date(), last_error: null },
    });
    await recordAdminAudit(adminId, 'smm_provider_sync_services', 'smm_providers', row.id, {
      fetched: services.length, created, updated, disabled: stale.length,
    });
    return { providerId: row.id, fetched: services.length, created, updated, disabled: stale.length, fxRate };
  });
}

// ---- Services -----------------------------------------------------------

export interface SmmServiceView {
  id: number; providerId: number; name: string; category: string; platform: string | null;
  kind: string; rate: number; currency: string; minQuantity: number; maxQuantity: number;
  dripfeed: boolean; refill: boolean; cancelable: boolean; avgTimeSeconds: number | null;
  description: string | null; isEnabled: boolean;
}

/** Customer-facing projection — the provider's service id is never exposed. */
function serviceView(row: SmmService): SmmServiceView {
  return {
    id: row.id,
    providerId: row.provider_id,
    name: row.name,
    category: row.category,
    platform: row.platform,
    kind: row.kind,
    rate: Number(row.rate),
    currency: row.currency,
    minQuantity: row.min_quantity,
    maxQuantity: row.max_quantity,
    dripfeed: row.dripfeed,
    refill: row.refill,
    cancelable: row.cancelable,
    avgTimeSeconds: row.avg_time_seconds,
    description: row.description,
    isEnabled: row.is_enabled,
  };
}

export async function listServices(opts: { enabledOnly?: boolean; search?: string; category?: string } = {}) {
  return withTenantContext(smmPlatformContext(), async (dbtx) => {
    const search = opts.search?.trim();
    const rows = await dbtx.smmService.findMany({
      where: {
        ...(opts.enabledOnly ? { is_enabled: true, provider: { is_active: true } } : {}),
        ...(opts.category ? { category: opts.category } : {}),
        ...(search ? { name: { contains: search, mode: 'insensitive' as const } } : {}),
      },
      orderBy: [{ category: 'asc' }, { sort_order: 'asc' }, { name: 'asc' }],
      take: 1000,
    });
    return rows.map(serviceView);
  });
}

export interface UpdateServiceInput {
  markupPct?: number;
  rate?: number;
  minQuantity?: number;
  maxQuantity?: number;
  isEnabled?: boolean;
  denyDuplicates?: boolean;
  description?: string;
  sortOrder?: number;
}

export async function updateService(adminId: number, serviceId: number, input: UpdateServiceInput) {
  return withTenantContext(getServiceContext('smmPanel.service'), async (dbtx) => {
    const current = await dbtx.smmService.findUnique({ where: { id: serviceId } });
    if (!current) throw createError(404, 'SMM_SERVICE_NOT_FOUND', 'Service not found');

    const data: Prisma.SmmServiceUpdateInput = {};
    if (input.markupPct !== undefined) {
      if (!Number.isFinite(input.markupPct) || input.markupPct < 0 || input.markupPct > 1000) {
        throw createError(400, 'INVALID_MARKUP', 'Markup must be between 0 and 1000 percent');
      }
      data.markup_pct = input.markupPct;
      // Re-derive the customer rate from the provider cost so cost and price
      // can never drift apart silently.
      const fx = Number(current.rate) > 0 && Number(current.provider_rate) > 0
        ? Number(current.rate) / (Number(current.provider_rate) * (1 + Number(current.markup_pct) / 100))
        : 1;
      data.rate = applyRateMarkup(Number(current.provider_rate), input.markupPct, Number.isFinite(fx) && fx > 0 ? fx : 1);
    }
    if (input.rate !== undefined) {
      if (!Number.isFinite(input.rate) || input.rate <= 0) throw createError(400, 'INVALID_RATE', 'Rate must be a positive number');
      data.rate = input.rate;
    }
    if (input.minQuantity !== undefined || input.maxQuantity !== undefined) {
      const min = Math.trunc(input.minQuantity ?? current.min_quantity);
      const max = Math.trunc(input.maxQuantity ?? current.max_quantity);
      if (!Number.isInteger(min) || min < 1) throw createError(400, 'INVALID_QUANTITY_RANGE', 'Minimum quantity must be at least 1');
      if (max < min) throw createError(400, 'INVALID_QUANTITY_RANGE', 'Maximum quantity must be greater than or equal to the minimum');
      data.min_quantity = min;
      data.max_quantity = max;
    }
    if (input.isEnabled !== undefined) data.is_enabled = input.isEnabled;
    if (input.denyDuplicates !== undefined) data.deny_duplicates = input.denyDuplicates;
    if (input.description !== undefined) data.description = input.description.trim().slice(0, 2000) || null;
    if (input.sortOrder !== undefined) data.sort_order = Math.trunc(input.sortOrder);

    const saved = await dbtx.smmService.update({ where: { id: serviceId }, data });
    await recordAdminAudit(adminId, 'smm_service_update', 'smm_services', serviceId, { ...input });
    return serviceView(saved);
  });
}

// ---- Orders -------------------------------------------------------------

export interface SmmOrderView {
  id: number; serviceId: number; serviceName?: string; link: string; quantity: number;
  charge: number; currency: string; status: string; startCount: number | null; remains: number | null;
  dripfeed: boolean; runs: number | null; interval: number | null; refillStatus: string | null;
  error: string | null; createdAt: Date; completedAt: Date | null;
}

function orderView(order: SmmOrder & { service?: { name: string } | null }): SmmOrderView {
  return {
    id: order.id,
    serviceId: order.service_id,
    serviceName: order.service?.name,
    link: order.link,
    quantity: order.quantity,
    charge: Number(order.charge),
    currency: order.currency,
    status: order.status,
    startCount: order.start_count,
    remains: order.remains,
    dripfeed: order.dripfeed,
    runs: order.dripfeed_runs,
    interval: order.dripfeed_interval,
    refillStatus: order.refill_status,
    error: order.error,
    createdAt: order.created_at,
    completedAt: order.completed_at,
    // provider_order_id is intentionally absent: which upstream provider
    // fulfils a service is panel-confidential, exactly as in SmartPanel.
  };
}

async function logOrderEvent(orderId: number, level: string, message: string, status?: SmmOrderStatusName, tenantId?: number | null) {
  await withTenantContext(getServiceContext('smmPanel.service'), async (dbtx) => {
    await dbtx.smmOrderEvent.create({
      data: { order_id: orderId, level, message: message.slice(0, 500), status: (status ?? null) as never, tenant_id: tenantId ?? null },
    });
  }).catch(() => undefined);
}

export function smmChargeReference(orderId: number): string {
  return `SMM-${orderId}`;
}
export function smmRefundReference(orderId: number): string {
  return `SMM-REFUND-${orderId}`;
}
export function smmPartialRefundReference(orderId: number): string {
  return `SMM-PARTIAL-${orderId}`;
}

export function normalizeSmmIdempotencyKey(key: string): string {
  const normalized = String(key ?? '').trim();
  if (normalized.length < 8 || normalized.length > 128 || !/^[A-Za-z0-9._:-]+$/.test(normalized)) {
    throw createError(400, 'INVALID_IDEMPOTENCY_KEY', 'Idempotency key must be 8–128 URL-safe characters');
  }
  return normalized;
}

export interface PlaceOrderInput {
  serviceId: number;
  link: string;
  quantity?: number;
  comments?: string;
  dripfeed?: boolean;
  runs?: number;
  interval?: number;
  idempotencyKey: string;
}

/** Authoritative quote — the same plan the purchase path will use. */
export async function quoteOrder(input: Omit<PlaceOrderInput, 'idempotencyKey'>) {
  const service = await withTenantContext(smmPlatformContext(), async (dbtx) =>
    dbtx.smmService.findFirst({ where: { id: input.serviceId }, include: { provider: true } })
  );
  if (!service) throw createError(404, 'SMM_SERVICE_NOT_FOUND', 'Service not found');
  const plan = planSmmOrder({
    kind: service.kind as SmmServiceKindName,
    rate: Number(service.rate),
    minQuantity: service.min_quantity,
    maxQuantity: service.max_quantity,
    dripfeed: service.dripfeed,
    isEnabled: service.is_enabled && service.provider.is_active,
  }, input);
  return {
    serviceId: service.id,
    serviceName: service.name,
    rate: Number(service.rate),
    currency: service.currency,
    quantity: plan.quantity,
    charge: plan.charge,
    dripfeed: plan.dripfeed,
    runs: plan.runs,
    interval: plan.interval,
  };
}

export async function placeOrder(userId: number, input: PlaceOrderInput): Promise<SmmOrderView> {
  const idempotencyKey = normalizeSmmIdempotencyKey(input.idempotencyKey);
  const link = normalizeSmmLink(input.link);

  const service = await withTenantContext(smmPlatformContext(), async (dbtx) =>
    dbtx.smmService.findFirst({ where: { id: input.serviceId }, include: { provider: true } })
  );
  if (!service) throw createError(404, 'SMM_SERVICE_NOT_FOUND', 'Service not found');
  const plan = planSmmOrder({
    kind: service.kind as SmmServiceKindName,
    rate: Number(service.rate),
    minQuantity: service.min_quantity,
    maxQuantity: service.max_quantity,
    dripfeed: service.dripfeed,
    isEnabled: service.is_enabled && service.provider.is_active,
  }, input);

  const order = await withTenantContext(getServiceContext('smmPanel.service'), async (dbtx) => {
    const existing = await dbtx.smmOrder.findUnique({
      where: { user_id_idempotency_key: { user_id: userId, idempotency_key: idempotencyKey } },
    });
    if (existing) {
      if (existing.service_id !== service.id || existing.link !== link || existing.quantity !== plan.quantity) {
        throw createError(409, 'IDEMPOTENCY_CONFLICT', 'This idempotency key was already used for a different request');
      }
      return existing;
    }

    // Duplicate protection (SmartPanel `deny_duplicates`): the same live
    // service/link pair cannot be ordered twice.
    if (service.deny_duplicates) {
      const duplicate = await dbtx.smmOrder.findFirst({
        where: {
          user_id: userId, service_id: service.id, link,
          status: { in: ['PENDING', 'CHARGED', 'PROCESSING', 'IN_PROGRESS'] },
        },
      });
      if (duplicate) throw createError(409, 'DUPLICATE_ORDER', 'You already have an active order for this service and link');
    }

    try {
      return await dbtx.smmOrder.create({
        data: withTenantId({
          user_id: userId,
          service_id: service.id,
          provider_id: service.provider_id,
          link,
          quantity: plan.quantity,
          charge: plan.charge,
          currency: service.currency,
          provider_cost: Number(service.provider_rate) * plan.quantity / 1000,
          rate_per_thousand: Number(service.rate),
          comments: plan.comments.length ? plan.comments.join('\n') : null,
          dripfeed: plan.dripfeed,
          dripfeed_runs: plan.runs,
          dripfeed_interval: plan.interval,
          idempotency_key: idempotencyKey,
          status: 'PENDING',
          metadata: { providerQuantity: plan.providerQuantity } as Prisma.InputJsonValue,
        }) as never,
      });
    } catch (error) {
      if ((error as { code?: string }).code !== 'P2002') throw error;
      const replay = await dbtx.smmOrder.findUnique({
        where: { user_id_idempotency_key: { user_id: userId, idempotency_key: idempotencyKey } },
      });
      if (!replay) throw error;
      return replay;
    }
  });

  return processSmmOrder(order.id);
}

/**
 * Charge → claim → dispatch. Every step is a guarded claim so a crash/retry at
 * any point resumes exactly once.
 */
export async function processSmmOrder(orderId: number): Promise<SmmOrderView> {
  let order = await withTenantContext(getServiceContext('smmPanel.service'), async (dbtx) =>
    dbtx.smmOrder.findUniqueOrThrow({ where: { id: orderId }, include: { service: true, provider: true } })
  );
  if (isTerminalSmmStatus(order.status) || order.provider_order_id) return orderView(order);

  // 1. Wallet debit — deterministic reference makes a replay a no-op.
  if (order.status === 'PENDING') {
    await withTenantContext(getServiceContext('smmPanel.service'), async (dbtx) => {
      const reference = smmChargeReference(order.id);
      const alreadyCharged = await dbtx.walletLedger.findUnique({ where: { reference } });
      if (!alreadyCharged) {
        const { ensureWallet, debitWalletInTx } = await import('./wallet.service.js');
        const wallet = await ensureWallet(order.user_id);
        try {
          await debitWalletInTx(dbtx, wallet.id, Number(order.charge), reference, {
            description: `SMM order #${order.id}: ${order.service.name}`,
            relatedEntity: 'smm_order',
            relatedEntityId: order.id,
            metadata: { contra: 'platform_smm_revenue' },
          });
        } catch (error) {
          await dbtx.smmOrder.updateMany({
            where: { id: order.id, status: 'PENDING' },
            data: { status: 'FAILED', error: 'WALLET_DEBIT_FAILED' },
          });
          await logOrderEvent(order.id, 'error', 'Wallet debit failed', 'FAILED', order.tenant_id);
          throw error;
        }
      }
      await dbtx.smmOrder.updateMany({
        where: { id: order.id, status: 'PENDING' },
        data: { status: 'CHARGED', charged_at: new Date() },
      });
    });
    await logOrderEvent(order.id, 'info', `Wallet charged ${order.currency} ${Number(order.charge).toFixed(2)}`, 'CHARGED', order.tenant_id);
    order = await withTenantContext(getServiceContext('smmPanel.service'), async (dbtx) =>
      dbtx.smmOrder.findUniqueOrThrow({ where: { id: order.id }, include: { service: true, provider: true } })
    );
  }

  if (order.status !== 'CHARGED') return orderView(order);

  // 2. Dispatch to the provider. A refund is issued inside a guarded claim on
  //    any provider failure, so money never sits against an order that will
  //    never be delivered.
  const client = await providerClient(order.provider);
  const providerQuantity = Number((order.metadata as Record<string, unknown> | null)?.providerQuantity ?? order.quantity);
  try {
    const { providerOrderId } = await client.addOrder({
      requestId: `SMM-${order.id}`,
      service: order.service.provider_service_id,
      link: order.link,
      quantity: providerQuantity,
      comments: order.comments ? order.comments.split('\n') : undefined,
      runs: order.dripfeed_runs,
      interval: order.dripfeed_interval,
    });
    const claimed = await withTenantContext(getServiceContext('smmPanel.service'), async (dbtx) =>
      dbtx.smmOrder.updateMany({
        where: { id: order.id, status: 'CHARGED' },
        data: {
          status: 'PROCESSING',
          provider_order_id: providerOrderId,
          next_sync_at: new Date(Date.now() + nextSyncDelayMs(0)),
        },
      })
    );
    if (claimed.count > 0) {
      await logOrderEvent(order.id, 'info', 'Order accepted by provider', 'PROCESSING', order.tenant_id);
    }
  } catch (error) {
    await refundSmmOrder(order.id, Number(order.charge), 'PROVIDER_ERROR');
    throw createError(502, 'SMM_PROVIDER_ERROR', `Provider rejected the order and the wallet was refunded: ${(error as Error).message}`);
  }

  return withTenantContext(getServiceContext('smmPanel.service'), async (dbtx) =>
    orderView(await dbtx.smmOrder.findUniqueOrThrow({ where: { id: order.id }, include: { service: true } }))
  );
}

/**
 * Full refund under a guarded status claim: only an order that is still
 * CHARGED/PROCESSING/IN_PROGRESS can be refunded, and the credit rides in the
 * same transaction as the claim.
 */
export async function refundSmmOrder(orderId: number, amount: number, reason: string): Promise<boolean> {
  return withTenantContext(getServiceContext('smmPanel.service'), async (dbtx) => {
    const order = await dbtx.smmOrder.findUnique({ where: { id: orderId } });
    if (!order) return false;
    const reference = smmRefundReference(orderId);
    const already = await dbtx.walletLedger.findUnique({ where: { reference } });
    if (already) return true;
    const wallet = await dbtx.wallet.findUnique({ where: { user_id: order.user_id } });
    if (!wallet) return false;
    const claimed = await dbtx.smmOrder.updateMany({
      where: { id: orderId, status: { in: ['CHARGED', 'PROCESSING', 'IN_PROGRESS'] } },
      data: { status: 'REFUNDED', error: reason, refunded_at: new Date(), refunded_amount: amount, next_sync_at: null },
    });
    if (claimed.count === 0) return false;
    const { creditWalletInTx } = await import('./wallet.service.js');
    await creditWalletInTx(dbtx, wallet.id, amount, reference, {
      category: 'REFUND',
      description: `SMM order #${orderId} refund (${reason})`,
      relatedEntity: 'smm_order',
      relatedEntityId: orderId,
      metadata: { contra: 'platform_smm_revenue_voided' },
    });
    await logOrderEvent(orderId, 'info', `Refunded ${amount.toFixed(2)} (${reason})`, 'REFUNDED', order.tenant_id);
    return true;
  }).catch(async () => {
    await logOrderEvent(orderId, 'error', 'Refund failed; manual reconciliation required', undefined, null);
    return false;
  });
}

/** Pro-rata credit for the undelivered part of a PARTIAL delivery. */
async function partialRefund(orderId: number, amount: number): Promise<boolean> {
  if (amount <= 0) return false;
  return withTenantContext(getServiceContext('smmPanel.service'), async (dbtx) => {
    const reference = smmPartialRefundReference(orderId);
    const already = await dbtx.walletLedger.findUnique({ where: { reference } });
    if (already) return true;
    const order = await dbtx.smmOrder.findUnique({ where: { id: orderId } });
    if (!order) return false;
    const wallet = await dbtx.wallet.findUnique({ where: { user_id: order.user_id } });
    if (!wallet) return false;
    const { creditWalletInTx } = await import('./wallet.service.js');
    await creditWalletInTx(dbtx, wallet.id, amount, reference, {
      category: 'REFUND',
      description: `SMM order #${orderId} partial delivery refund`,
      relatedEntity: 'smm_order',
      relatedEntityId: orderId,
      metadata: { contra: 'platform_smm_revenue_voided', partial: true },
    });
    await dbtx.smmOrder.update({ where: { id: orderId }, data: { refunded_amount: amount, refunded_at: new Date() } });
    return true;
  }).catch(() => false);
}

/** Pull the live status for one order and apply the state machine. */
export async function syncOrderStatus(orderId: number): Promise<SmmOrderView> {
  const order = await withTenantContext(getServiceContext('smmPanel.service'), async (dbtx) =>
    dbtx.smmOrder.findUniqueOrThrow({ where: { id: orderId }, include: { service: true, provider: true } })
  );
  if (isTerminalSmmStatus(order.status) || !order.provider_order_id) return orderView(order);

  const client = await providerClient(order.provider);
  let result;
  try {
    result = await client.orderStatus(order.provider_order_id, order.quantity);
  } catch (error) {
    await withTenantContext(getServiceContext('smmPanel.service'), async (dbtx) => {
      await dbtx.smmOrder.update({
        where: { id: order.id },
        data: {
          sync_attempts: { increment: 1 },
          next_sync_at: new Date(Date.now() + nextSyncDelayMs(order.sync_attempts + 1)),
          last_synced_at: new Date(),
          error: `STATUS_SYNC_FAILED: ${(error as Error).message}`.slice(0, 300),
        },
      });
    });
    return orderView(order);
  }

  const nextStatus = normalizeProviderStatus(result.status);
  const remains = result.remains ?? null;

  await withTenantContext(getServiceContext('smmPanel.service'), async (dbtx) => {
    const attempts = order.sync_attempts + 1;
    await dbtx.smmOrder.updateMany({
      // Guarded: a terminal status set by another worker wins.
      where: { id: order.id, status: { in: ['PROCESSING', 'IN_PROGRESS'] } },
      data: {
        status: nextStatus as never,
        start_count: result.startCount ?? order.start_count,
        remains,
        sync_attempts: attempts,
        last_synced_at: new Date(),
        error: null,
        ...(nextStatus === 'COMPLETED' ? { completed_at: new Date(), next_sync_at: null } : {}),
        ...(isTerminalSmmStatus(nextStatus)
          ? { next_sync_at: null }
          : { next_sync_at: attempts >= MAX_SYNC_ATTEMPTS ? null : new Date(Date.now() + nextSyncDelayMs(attempts)) }),
      },
    });
  });

  if (nextStatus === 'CANCELED') {
    // A provider cancellation must return the customer's money.
    await refundSmmOrder(order.id, Number(order.charge), 'PROVIDER_CANCELED');
  } else if (nextStatus === 'PARTIAL' && remains !== null) {
    const amount = partialRefundAmount(Number(order.charge), order.quantity, remains);
    if (amount > 0) await partialRefund(order.id, amount);
  }
  await logOrderEvent(order.id, 'info', `Provider status: ${String(result.status).slice(0, 60)}`, nextStatus, order.tenant_id);

  return withTenantContext(getServiceContext('smmPanel.service'), async (dbtx) =>
    orderView(await dbtx.smmOrder.findUniqueOrThrow({ where: { id: order.id }, include: { service: true } }))
  );
}

/** Background sweep — only due, non-terminal orders are polled. */
export async function runSmmStatusSweep(opts: { limit?: number } = {}) {
  const limit = Math.min(Math.max(1, opts.limit ?? 50), 500);
  const due = await withTenantContext(smmPlatformContext(), async (dbtx) =>
    dbtx.smmOrder.findMany({
      where: {
        status: { in: ['PROCESSING', 'IN_PROGRESS'] },
        provider_order_id: { not: null },
        OR: [{ next_sync_at: null }, { next_sync_at: { lte: new Date() } }],
      },
      orderBy: { next_sync_at: 'asc' },
      take: limit,
      select: { id: true },
    })
  );
  let synced = 0;
  let failed = 0;
  for (const { id } of due) {
    try {
      await syncOrderStatus(id);
      synced += 1;
    } catch {
      failed += 1;
    }
  }
  return { considered: due.length, synced, failed };
}

export async function listMyOrders(userId: number, opts: { status?: string; take?: number } = {}) {
  return withTenantContext(getServiceContext('smmPanel.service'), async (dbtx) => {
    const rows = await dbtx.smmOrder.findMany({
      where: { user_id: userId, ...(opts.status ? { status: opts.status as never } : {}) },
      include: { service: { select: { name: true } } },
      orderBy: { created_at: 'desc' },
      take: Math.min(Math.max(1, opts.take ?? 50), 200),
    });
    return rows.map(orderView);
  });
}

async function ownedOrder(userId: number, orderId: number) {
  const order = await withTenantContext(getServiceContext('smmPanel.service'), async (dbtx) =>
    dbtx.smmOrder.findFirst({ where: { id: orderId, user_id: userId }, include: { service: true, provider: true } })
  );
  if (!order) throw createError(404, 'SMM_ORDER_NOT_FOUND', 'Order not found');
  return order;
}

/** Ownership-checked status refresh for a customer-triggered poll. */
export async function syncOwnedOrderStatus(userId: number, orderId: number): Promise<SmmOrderView> {
  await ownedOrder(userId, orderId);
  return syncOrderStatus(orderId);
}

/** Customer-initiated cancellation, when the provider supports it. */
export async function requestCancel(userId: number, orderId: number): Promise<SmmOrderView> {
  const order = await ownedOrder(userId, orderId);
  if (!order.service.cancelable) throw createError(400, 'CANCEL_UNSUPPORTED', 'This service cannot be canceled');
  if (isTerminalSmmStatus(order.status)) throw createError(409, 'ORDER_TERMINAL', 'This order can no longer be canceled');
  if (!order.provider_order_id) throw createError(409, 'ORDER_NOT_DISPATCHED', 'This order has not reached the provider yet');

  const client = await providerClient(order.provider);
  const accepted = await client.cancel(order.provider_order_id);
  if (!accepted) throw createError(502, 'CANCEL_REJECTED', 'The provider rejected the cancellation');
  await refundSmmOrder(order.id, Number(order.charge), 'CUSTOMER_CANCELED');
  await logOrderEvent(order.id, 'info', 'Cancellation accepted by provider', 'CANCELED', order.tenant_id);
  return withTenantContext(getServiceContext('smmPanel.service'), async (dbtx) =>
    orderView(await dbtx.smmOrder.findUniqueOrThrow({ where: { id: order.id }, include: { service: true } }))
  );
}

/** Refill request for services the provider guarantees. */
export async function requestRefill(userId: number, orderId: number): Promise<SmmOrderView> {
  const order = await ownedOrder(userId, orderId);
  if (!order.service.refill) throw createError(400, 'REFILL_UNSUPPORTED', 'This service does not offer refills');
  if (order.status !== 'COMPLETED') throw createError(409, 'ORDER_NOT_COMPLETED', 'Only a completed order can be refilled');
  if (!order.provider_order_id) throw createError(409, 'ORDER_NOT_DISPATCHED', 'This order has no provider reference');
  if (order.refill_id) return orderView(order);

  const client = await providerClient(order.provider);
  const refillId = await client.refill(order.provider_order_id);
  return withTenantContext(getServiceContext('smmPanel.service'), async (dbtx) => {
    const saved = await dbtx.smmOrder.update({
      where: { id: order.id },
      data: { refill_id: refillId, refill_status: refillId ? 'REQUESTED' : 'REJECTED' },
      include: { service: true },
    });
    await logOrderEvent(order.id, 'info', `Refill ${refillId ? 'requested' : 'rejected'}`, undefined, order.tenant_id);
    return orderView(saved);
  });
}

// ---- Admin reporting ----------------------------------------------------

export async function adminListOrders(opts: { status?: string; take?: number } = {}) {
  return withTenantContext(smmPlatformContext(), async (dbtx) => {
    const rows = await dbtx.smmOrder.findMany({
      where: opts.status ? { status: opts.status as never } : {},
      include: { service: { select: { name: true } } },
      orderBy: { created_at: 'desc' },
      take: Math.min(Math.max(1, opts.take ?? 100), 500),
    });
    return rows.map((row) => ({ ...orderView(row), userId: row.user_id, providerOrderId: row.provider_order_id }));
  });
}

export async function adminStats() {
  return withTenantContext(smmPlatformContext(), async (dbtx) => {
    const [byStatus, providers, services, revenue] = await Promise.all([
      dbtx.smmOrder.groupBy({ by: ['status'], _count: true, _sum: { charge: true } }),
      dbtx.smmProvider.count({ where: { is_active: true } }),
      dbtx.smmService.count({ where: { is_enabled: true } }),
      dbtx.smmOrder.aggregate({ _sum: { charge: true }, where: { status: { in: ['COMPLETED', 'PARTIAL'] } } }),
    ]);
    return {
      byStatus: byStatus.map((row) => ({ status: row.status, count: row._count, volume: Number(row._sum.charge ?? 0) })),
      activeProviders: providers,
      enabledServices: services,
      deliveredRevenue: Number(revenue._sum.charge ?? 0),
    };
  });
}

export { chargeForQuantity, planSmmOrder, redactSmmPayload };
