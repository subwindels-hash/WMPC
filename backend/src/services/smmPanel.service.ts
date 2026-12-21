import { PrismaClient, Prisma, type SmmOrder, type SmmService, type SmmProvider } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { recordAdminAudit } from './adminAudit.service.js';
import { SmmProviderClient, type SmmProviderCredentials } from './smm/smmProviderClient.js';
import crypto from 'node:crypto';
import {
  averageCompletionSeconds,
  discountPercent,
  toResellerStatus,
  effectiveRate,
  formatAverageTime,
  massOrderIdempotencyKey,
  parseMassOrder,
  planSubscription,
  subscriptionRunDecision,
  subscriptionRunKey,
  type MassOrderLine,
} from './smm/smmPanelRules.js';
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
import {
  assertDeletionCounts,
  confirmationMatches,
  describeSmmImpact,
  resolveBulkServiceDeletion,
  resolveProviderDeletion,
  SMM_ACTIVE_ORDER_STATUSES,
  SMM_BULK_SERVICE_CONFIRMATION,
  type SmmDeletionDecision,
  type SmmDeletionImpact,
  type SmmDeletionMode,
} from './smm/smmDeletionRules.js';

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
        const createdRow = await dbtx.smmService.create({
          data: withTenantId({ ...shared, provider_id: row.id, provider_service_id: service.service }) as never,
        });
        // Register immediately: a provider feed can repeat an id (the sandbox
        // catalog hashes ids into a bounded range), and the next occurrence
        // must update this row instead of violating (provider_id,
        // provider_service_id) uniqueness.
        byProviderId.set(service.service, createdRow);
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

export async function listServices(opts: { enabledOnly?: boolean; search?: string; category?: string; userId?: number; favoritesOnly?: boolean } = {}) {
  return withTenantContext(smmPlatformContext(), async (dbtx) => {
    const search = opts.search?.trim();
    // Per-user rates and favourites are resolved in the SAME query pass so the
    // catalog a customer sees is already personalised (no second round trip,
    // no client-side price maths).
    const [overrides, favorites] = opts.userId
      ? await Promise.all([
        dbtx.smmUserPrice.findMany({ where: { user_id: opts.userId }, select: { service_id: true, rate: true } }),
        dbtx.smmFavoriteService.findMany({ where: { user_id: opts.userId }, select: { service_id: true } }),
      ])
      : [[], []];
    const overrideMap = new Map(overrides.map((row) => [row.service_id, Number(row.rate)]));
    const favoriteSet = new Set(favorites.map((row) => row.service_id));

    const rows = await dbtx.smmService.findMany({
      where: {
        ...(opts.enabledOnly ? { is_enabled: true, provider: { is_active: true } } : {}),
        ...(opts.category ? { category: opts.category } : {}),
        ...(search ? { name: { contains: search, mode: 'insensitive' as const } } : {}),
        ...(opts.favoritesOnly && opts.userId ? { id: { in: [...favoriteSet] } } : {}),
      },
      orderBy: [{ category: 'asc' }, { sort_order: 'asc' }, { name: 'asc' }],
      take: 1000,
    });
    return rows.map((row) => {
      const view = serviceView(row);
      const listRate = Number(row.rate);
      const rate = effectiveRate(listRate, overrideMap.get(row.id));
      return {
        ...view,
        rate,
        listRate,
        hasCustomRate: rate !== listRate,
        isFavorite: favoriteSet.has(row.id),
        avgTimeLabel: formatAverageTime(row.avg_time_seconds),
      };
    });
  });
}

/** The rate this customer actually pays for a service (override-aware). */
export async function rateForUser(userId: number | null | undefined, service: { id: number; rate: unknown }): Promise<number> {
  const listRate = Number(service.rate);
  if (!userId) return effectiveRate(listRate, null);
  const override = await withTenantContext(getServiceContext('smmPanel.service'), async (dbtx) =>
    dbtx.smmUserPrice.findUnique({ where: { user_id_service_id: { user_id: userId, service_id: service.id } }, select: { rate: true } })
  );
  return effectiveRate(listRate, override ? Number(override.rate) : null);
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

// ---- Deletion: providers and the service catalog -------------------------
//
// Two destructive admin actions, both deliberately over-specified:
//
//   • DELETE /smm/admin/providers/:id   one provider and its synced catalog
//   • DELETE /smm/admin/services        the whole social media catalog
//
// Each runs as `archive` (reversible) or `hard` (guarded), and neither can
// reach an order, a wallet or a ledger row. The decision table lives in
// smm/smmDeletionRules.ts; the counts it needs are computed here, inside the
// same transaction that performs the write, so a preview can never act as a
// permission slip for a state the database has already moved past.
//
// Two rules make this safe rather than merely convenient:
//   1. no cascade is ever relied on — dependants are removed explicitly, each
//      `deleteMany` carrying the dependency that would make it unsafe, and the
//      affected-row count is verified against the preview (a mismatch throws,
//      and `withTenantContext` rolls the whole transaction back);
//   2. the write runs on the platform context (an SMM catalog is
//      platform-global, and a tenant GUC could not see every order pinning a
//      row), so the actor's own tenant boundary is re-asserted explicitly by
//      `actorTenantFilter` instead of being assumed from RLS.

export type SmmDeletionScopeKind = 'provider' | 'catalog';

export interface SmmDeletionImpactView extends SmmDeletionImpact {
  /** Provider rows in scope. */
  providers: number;
  providerIds: number[];
  /**
   * Rows in scope that this actor's tenant may physically remove. Anything
   * above that is reported as blocked rather than silently deleted.
   */
  blockedByOtherTenant: number;
}

export interface SmmDeletionPreview {
  scope: {
    kind: SmmDeletionScopeKind;
    providerId: number | null;
    providerCode: string | null;
    providerName: string | null;
  };
  impact: SmmDeletionImpactView;
  summary: string;
  /** The exact phrase the caller must echo back; the UI shows it verbatim. */
  requiredConfirmation: string;
  /** Pre-computed verdict for both modes, so the UI cannot re-derive it. */
  decisions: { archive: SmmDeletionDecision; hard: SmmDeletionDecision };
  /** A preview never mutates. Asserted by the type, not by prose. */
  destructive: false;
}

export interface SmmDeletionResult {
  scope: { kind: SmmDeletionScopeKind; providerId: number | null };
  mode: SmmDeletionMode;
  deleted: { providers: number; services: number; favorites: number; userPrices: number; subscriptions: number };
  disabled: { services: number; subscriptionsPaused: number; providers: number };
  /** Order rows left exactly as they were, and the money they represent. */
  ordersPreserved: number;
  billedVolumePreserved: number;
  /** Provider credential destroyed (hard delete only); archive keeps it. */
  secretRemoved: boolean;
  /** Providers whose denormalized `service_count` was refreshed. */
  serviceCountsRefreshed: number[];
  message: string;
}

export interface DeletionScope {
  kind: SmmDeletionScopeKind;
  providerId: number | null;
  /** Every service hanging off the target — what a cascade could have eaten. */
  scanServiceWhere: Prisma.SmmServiceWhereInput;
  /** The subset this actor's tenant may write. */
  writeServiceWhere: Prisma.SmmServiceWhereInput;
  /** Provider rows the actor may write (empty id filter for a catalog wipe). */
  writeProviderWhere: Prisma.SmmProviderWhereInput;
  /** Count orders by their provider snapshot too — true only for a provider delete. */
  includeProviderOrders: boolean;
}

/**
 * The actor's own tenant boundary, mirrored by hand because the destructive
 * transaction deliberately runs above it: a non-super admin may only reach rows
 * stamped with their tenant, exactly as RLS would have allowed.
 *
 * MUST be evaluated while the caller's own request context is still ambient —
 * inside `withTenantContext(smmPlatformContext(), …)` the store reports the
 * platform identity instead, and the boundary would silently vanish. The scope
 * builders below are therefore called *before* the transaction opens.
 */
function actorTenantFilter(): { tenant_id?: number | null } {
  const actor = getServiceContext('smmPanel.service');
  if (actor.platformRole === 'SUPER_ADMIN') return {};
  return { tenant_id: actor.tenantId ?? null };
}

export function providerDeletionScope(providerId: number): DeletionScope {
  const tenant = actorTenantFilter();
  return {
    kind: 'provider',
    providerId,
    scanServiceWhere: { provider_id: providerId },
    writeServiceWhere: { ...tenant, provider_id: providerId },
    writeProviderWhere: { ...tenant, id: providerId },
    includeProviderOrders: true,
  };
}

export function catalogDeletionScope(providerId: number | null = null): DeletionScope {
  const tenant = actorTenantFilter();
  return {
    kind: 'catalog',
    providerId,
    scanServiceWhere: providerId ? { provider_id: providerId } : { ...tenant },
    writeServiceWhere: { ...tenant, ...(providerId ? { provider_id: providerId } : {}) },
    writeProviderWhere: providerId ? { ...tenant, id: providerId } : { ...tenant },
    includeProviderOrders: false,
  };
}

interface DeletionCounters {
  services: number;
  favorites: number;
  userPrices: number;
  subscriptions: number;
}

/**
 * A service row is *pinned* when removing it would break a reference: an order
 * (any status — history is not disposable) or a subscription (a paused plan is
 * still somebody's plan). Pinned rows are disabled, never deleted.
 */
const SMM_PINNED_FILTER: Prisma.SmmServiceWhereInput = { OR: [{ orders: { some: {} } }, { subscriptions: { some: {} } }] };
const SMM_UNPINNED_FILTER: Prisma.SmmServiceWhereInput = { orders: { none: {} }, subscriptions: { none: {} } };

/**
 * Distinct-customer scan bound: the figure is for a confirmation dialog, so it
 * is capped rather than allowed to materialise an unbounded row set. It never
 * gates a decision — the order counts do that.
 */
const SMM_IMPACT_CUSTOMER_SCAN_CAP = 2000;

/**
 * Count what a delete would reach. Every figure is an aggregate over the same
 * scope filter the write then uses — no id list is materialised in between, so
 * a large catalog costs the same as a small one and the preview cannot drift
 * from the statement it describes. Runs on the caller's transaction, so the
 * numbers are true of the very snapshot being written.
 */
async function countDeletionImpact(
  dbtx: Prisma.TransactionClient,
  scope: DeletionScope
): Promise<SmmDeletionImpactView> {
  const scan = scope.scanServiceWhere;
  // Orders are counted through their service and — for a provider delete —
  // through the provider snapshot on the order, because both are foreign keys
  // the delete has to survive.
  const orderWhere: Prisma.SmmOrderWhereInput = scope.includeProviderOrders && scope.providerId
    ? { OR: [{ service: scan }, { provider_id: scope.providerId }] }
    : { service: scan };

  const [
    services, enabledServices, manageableServices, ordersTotal, ordersActive, billed,
    customers, subscriptionsActive, servicesPinned, favorites, userPrices, providers,
  ] = await Promise.all([
    dbtx.smmService.count({ where: scan }),
    dbtx.smmService.count({ where: { AND: [scan, { is_enabled: true }] } }),
    dbtx.smmService.count({ where: scope.writeServiceWhere }),
    dbtx.smmOrder.count({ where: orderWhere }),
    dbtx.smmOrder.count({ where: { AND: [orderWhere, { status: { in: SMM_ACTIVE_ORDER_STATUSES as never } }] } }),
    dbtx.smmOrder.aggregate({ where: orderWhere, _sum: { charge: true } }),
    dbtx.smmOrder.findMany({
      where: orderWhere, select: { user_id: true }, distinct: ['user_id'], take: SMM_IMPACT_CUSTOMER_SCAN_CAP,
    }),
    dbtx.smmSubscription.count({ where: { status: 'ACTIVE', service: scan } }),
    dbtx.smmService.count({ where: { AND: [scan, SMM_PINNED_FILTER] } }),
    dbtx.smmFavoriteService.count({ where: { service: scan } }),
    dbtx.smmUserPrice.count({ where: { service: scan } }),
    dbtx.smmProvider.findMany({ where: scope.writeProviderWhere, select: { id: true } }),
  ]);
  const providerIds = providers.map((provider) => provider.id);

  return {
    services,
    enabledServices,
    ordersTotal,
    ordersActive,
    activeSubscriptions: subscriptionsActive,
    customersAffected: customers.length,
    favorites,
    userPrices,
    billedVolume: Number(billed._sum.charge ?? 0),
    servicesPinned,
    providers: providerIds.length,
    providerIds,
    blockedByOtherTenant: Math.max(0, services - manageableServices),
  };
}

function emptyDeletionCounters(): DeletionCounters {
  return { services: 0, favorites: 0, userPrices: 0, subscriptions: 0 };
}

function decide(scope: DeletionScope, impact: SmmDeletionImpact, mode: SmmDeletionMode): SmmDeletionDecision {
  // One dispatch point for both modes and both scopes, so the preview and the
  // delete can never be seen to disagree about the same numbers.
  return scope.kind === 'provider'
    ? resolveProviderDeletion(impact, mode)
    : resolveBulkServiceDeletion(impact, mode);
}

export async function smmDeletionPreview(scopeKind: SmmDeletionScopeKind, providerId: number | null = null): Promise<SmmDeletionPreview> {
  // Resolved outside the transaction: see actorTenantFilter for why.
  const scope = scopeKind === 'provider'
    ? providerDeletionScope(Number(providerId))
    : catalogDeletionScope(providerId ?? null);
  return withTenantContext(smmPlatformContext(), async (dbtx) => {
    if (scopeKind === 'provider') {
      const provider = await dbtx.smmProvider.findUnique({ where: { id: scope.providerId as number }, select: { id: true } });
      if (!provider) throw createError(404, 'SMM_PROVIDER_NOT_FOUND', 'Provider not found');
    }
    const impact = await countDeletionImpact(dbtx, scope);
    const provider = scope.providerId
      ? await dbtx.smmProvider.findUnique({ where: { id: scope.providerId }, select: { code: true, name: true } })
      : null;

    return {
      scope: {
        kind: scope.kind,
        providerId: scope.providerId,
        providerCode: provider?.code ?? null,
        providerName: provider?.name ?? null,
      },
      impact,
      summary: describeSmmImpact(impact),
      requiredConfirmation: scope.kind === 'provider' ? (provider?.code ?? '') : SMM_BULK_SERVICE_CONFIRMATION,
      decisions: { archive: decide(scope, impact, 'archive'), hard: decide(scope, impact, 'hard') },
      destructive: false,
    };
  });
}

/**
 * Turn a foreign-key violation into a refusal the admin can act on. It means
 * the database caught a dependency the scan could not see (a row that landed a
 * moment ago, or one another tenant owns) — the transaction is already being
 * rolled back, so no partial state survives; what must not happen is a 500 that
 * quotes table names and SQL.
 */
function rethrowSmmDeleteError(error: unknown): never {
  const code = (error as { code?: string } | null)?.code;
  if (code === 'P2003' || code === 'P2014') {
    throw createError(
      409,
      'SMM_DELETE_BLOCKED_BY_DEPENDENCIES',
      "This record is still required by orders or by another tenant's data, so nothing was deleted. Deactivate it instead."
    );
  }
  if (code === 'P2025') {
    throw createError(409, 'SMM_DELETE_STATE_CHANGED', 'The provider or catalog changed while this was running — nothing was deleted. Reload and try again.');
  }
  throw error;
}

function tenantBlockedMessage(): string {
  return 'Part of this provider is owned by another tenant, which this account may not delete. Nothing was changed — ask a super admin.';
}

export interface DeleteProviderInput {
  confirmation: string;
  mode?: SmmDeletionMode;
  reason?: string;
}

/**
 * Delete one social media service provider.
 *
 * `archive` (the default) deactivates it, hides its catalog and pauses live
 * subscriptions: orders, wallet history and the synced rows all survive, and
 * re-activating the provider puts the catalog back. `hard` also removes the
 * catalog rows, the per-user rates, the favourites and the stored API key, and
 * is refused whenever any order or live subscription still needs them.
 */
export async function deleteProvider(adminId: number, providerId: number, input: DeleteProviderInput): Promise<SmmDeletionResult> {
  const mode: SmmDeletionMode = input.mode ?? 'archive';
  // Resolved outside the transaction: see actorTenantFilter for why.
  const scope = providerDeletionScope(providerId);
  try {
    const result = await withTenantContext(smmPlatformContext(), async (dbtx) => {
      const provider = await dbtx.smmProvider.findUnique({
        where: { id: providerId },
        select: { id: true, code: true, name: true, secret_key_ref: true, is_active: true },
      });
      if (!provider) throw createError(404, 'SMM_PROVIDER_NOT_FOUND', 'Provider not found');
      const manageable = await dbtx.smmProvider.count({ where: scope.writeProviderWhere });
      if (manageable === 0) {
        throw createError(403, 'SMM_PROVIDER_NOT_IN_TENANT', tenantBlockedMessage());
      }

      const impact = await countDeletionImpact(dbtx, scope);
      if (!confirmationMatches(provider.code, input.confirmation)) {
        throw createError(400, 'SMM_CONFIRMATION_MISMATCH', `Type the provider code "${provider.code}" to confirm this deletion`, {
          requiredConfirmation: provider.code,
        });
      }
      const decision = decide(scope, impact, mode);
      if (!decision.allowed) throw createError(409, decision.code, decision.message, { impact, mode });

      const deleted = emptyDeletionCounters();
      const disabled = { services: 0, subscriptionsPaused: 0, providers: 0 };
      let secretRemoved = false;
      let alreadyInactive = false;

      if (mode === 'archive') {
        // Children first: a provider switched off while its rows stayed enabled
        // would leave the admin catalog and the customer panel out of step.
        disabled.services = (await dbtx.smmService.updateMany({
          where: { AND: [scope.writeServiceWhere, { is_enabled: true }] },
          data: { is_enabled: false },
        })).count;
        disabled.subscriptionsPaused = (await dbtx.smmSubscription.updateMany({
          where: { status: 'ACTIVE', service: scope.writeServiceWhere },
          data: { status: 'PAUSED', last_error: `Provider ${provider.code} archived by admin ${adminId}` },
        })).count;
        const off = await dbtx.smmProvider.updateMany({
          where: { id: providerId, is_active: true },
          data: { is_active: false },
        });
        // Deactivating an already-inactive provider is a no-op, not a second
        // archive; say so instead of implying work that did not happen.
        alreadyInactive = off.count === 0;
        disabled.providers = off.count;
      } else {
        if (impact.blockedByOtherTenant > 0) throw createError(409, 'SMM_PROVIDER_FOREIGN_TENANT_ROWS', tenantBlockedMessage());
        const removableWhere: Prisma.SmmServiceWhereInput = { AND: [scope.writeServiceWhere, SMM_UNPINNED_FILTER] };
        // A terminal subscription is history of a plan; an active one is a live
        // money promise and was refused above. Cleared FIRST, because it is
        // what makes its service removable, and the statements below are
        // filtered by that very predicate.
        deleted.subscriptions = (await dbtx.smmSubscription.deleteMany({
          where: { service: scope.writeServiceWhere, status: { not: 'ACTIVE' } },
        })).count;
        // Derivative per-customer config goes with the catalog it points at —
        // and only with the rows actually going.
        deleted.userPrices = (await dbtx.smmUserPrice.deleteMany({ where: { service: removableWhere } })).count;
        deleted.favorites = (await dbtx.smmFavoriteService.deleteMany({ where: { service: removableWhere } })).count;
        const services = await dbtx.smmService.deleteMany({ where: removableWhere });
        deleted.services = services.count;
        const mismatch = assertDeletionCounts(impact.services, services.count);
        if (mismatch) {
          throw createError(409, 'SMM_PROVIDER_CATALOG_IN_USE', `The catalog is still in use — ${mismatch}; nothing was deleted`);
        }
        const gone = await dbtx.smmProvider.deleteMany({
          where: { id: providerId, orders: { none: {} }, services: { none: {} } },
        });
        const providerMismatch = assertDeletionCounts(1, gone.count);
        if (providerMismatch) {
          throw createError(409, 'SMM_PROVIDER_DELETE_BLOCKED', `This provider is still referenced — ${providerMismatch}; nothing was deleted`);
        }
        if (provider.secret_key_ref) {
          // A destroyed provider must not leave a decryptable credential behind.
          await dbtx.secretEntry.deleteMany({ where: { key: provider.secret_key_ref } });
          secretRemoved = true;
        }
      }

      return {
        result: {
          scope: { kind: 'provider' as const, providerId },
          mode,
          deleted: { providers: mode === 'hard' ? 1 : 0, ...deleted },
          disabled,
          ordersPreserved: impact.ordersTotal,
          billedVolumePreserved: impact.billedVolume,
          secretRemoved,
          serviceCountsRefreshed: [],
          message: alreadyInactive
            ? `${decision.message} The provider was already deactivated, so nothing changed.`
            : decision.message,
        } satisfies SmmDeletionResult,
        audit: {
          providerCode: provider.code,
          providerName: provider.name,
          reason: input.reason?.slice(0, 300) ?? null,
          services: impact.services,
          ordersTotal: impact.ordersTotal,
          ordersActive: impact.ordersActive,
        },
      };
    });

    await recordAdminAudit(adminId, mode === 'hard' ? 'smm_provider_hard_delete' : 'smm_provider_archive', 'smm_providers', providerId, {
      ...result.audit,
      deleted: result.result.deleted,
      disabled: result.result.disabled,
      ordersPreserved: result.result.ordersPreserved,
    });
    return result.result;
  } catch (error) {
    // A refused destructive action is worth a line in the audit trail too: it
    // is the evidence that the guardrail was reached, and it must survive the
    // rolled-back transaction, hence it is recorded outside it.
    await recordAdminAudit(adminId, 'smm_provider_delete_denied', 'smm_providers', providerId, {
      mode,
      code: (error as { code?: string } | null)?.code ?? 'UNKNOWN',
      reason: input.reason?.slice(0, 300) ?? null,
    });
    rethrowSmmDeleteError(error);
  }
}

export interface DeleteAllServicesInput {
  confirmation: string;
  mode?: SmmDeletionMode;
  providerId?: number | null;
  reason?: string;
}

/**
 * Bulk delete of the social media service catalog — every service, or one
 * provider's services when `providerId` is given.
 *
 * Confirmation is mandatory; any order still in flight refuses the whole batch;
 * services pinned by historical orders are disabled rather than deleted, so
 * orders and ledger entries keep a valid target. Everything happens in one
 * transaction: a short delete count rolls the batch back rather than leaving a
 * half-erased catalog.
 */
export async function deleteAllServices(adminId: number, input: DeleteAllServicesInput): Promise<SmmDeletionResult> {
  const mode: SmmDeletionMode = input.mode ?? 'hard';
  // Resolved outside the transaction: see actorTenantFilter for why.
  const scope = catalogDeletionScope(input.providerId ?? null);
  try {
    const result = await withTenantContext(smmPlatformContext(), async (dbtx) => {
      if (scope.providerId) {
        const provider = await dbtx.smmProvider.findUnique({ where: { id: scope.providerId }, select: { id: true } });
        if (!provider) throw createError(404, 'SMM_PROVIDER_NOT_FOUND', 'Provider not found');
      }
      const impact = await countDeletionImpact(dbtx, scope);

      if (!confirmationMatches(SMM_BULK_SERVICE_CONFIRMATION, input.confirmation)) {
        throw createError(400, 'SMM_CONFIRMATION_MISMATCH', `Type "${SMM_BULK_SERVICE_CONFIRMATION}" to confirm deleting the social media catalog`, {
          requiredConfirmation: SMM_BULK_SERVICE_CONFIRMATION,
        });
      }
      const decision = decide(scope, impact, mode);
      if (!decision.allowed) {
        throw createError(impact.services === 0 ? 404 : 409, decision.code, decision.message, { impact, mode });
      }

      const deleted = emptyDeletionCounters();
      const disabled = { services: 0, subscriptionsPaused: 0, providers: 0 };
      const removableWhere: Prisma.SmmServiceWhereInput = { AND: [scope.writeServiceWhere, SMM_UNPINNED_FILTER] };
      const pinnedWhere: Prisma.SmmServiceWhereInput = { AND: [scope.writeServiceWhere, SMM_PINNED_FILTER] };

      if (mode === 'archive') {
        disabled.services = (await dbtx.smmService.updateMany({
          where: { AND: [scope.writeServiceWhere, { is_enabled: true }] },
          data: { is_enabled: false },
        })).count;
        disabled.subscriptionsPaused = (await dbtx.smmSubscription.updateMany({
          where: { status: 'ACTIVE', service: scope.writeServiceWhere },
          data: { status: 'PAUSED', last_error: 'SMM catalog archived by admin' },
        })).count;
      } else {
        if (impact.blockedByOtherTenant > 0) throw createError(409, 'SMM_SERVICES_FOREIGN_TENANT_ROWS', tenantBlockedMessage());
        // Only the rows nothing has ever referenced are removed, and the
        // per-customer config that points at them goes with them — the config
        // of a surviving service is left alone.
        deleted.userPrices = (await dbtx.smmUserPrice.deleteMany({ where: { service: removableWhere } })).count;
        deleted.favorites = (await dbtx.smmFavoriteService.deleteMany({ where: { service: removableWhere } })).count;
        // No subscription is deleted here, unlike the provider purge: a
        // customer's plan history is their data, and the service it points at is
        // being kept (disabled) precisely because something references it.
        const gone = await dbtx.smmService.deleteMany({ where: removableWhere });
        deleted.services = gone.count;
        // An order or subscription landing between the count and the delete
        // must abort the whole batch — including the price and favourite rows
        // already removed — rather than half-wipe a catalog under a purchase.
        const mismatch = assertDeletionCounts(decision.servicesToDelete, gone.count);
        if (mismatch) {
          throw createError(409, 'SMM_SERVICES_IN_USE', `The catalog is still in use — ${mismatch}; nothing was deleted`);
        }
        // History-pinned services are switched off, not deleted, so every order
        // keeps the service row it was charged against.
        disabled.services = (await dbtx.smmService.updateMany({
          where: { AND: [pinnedWhere, { is_enabled: true }] },
          data: { is_enabled: false },
        })).count;
        disabled.subscriptionsPaused = (await dbtx.smmSubscription.updateMany({
          where: { status: 'ACTIVE', service: pinnedWhere },
          data: { status: 'PAUSED', last_error: 'SMM catalog archived by admin' },
        })).count;
        // `service_count` is the denormalized figure the provider table shows;
        // refresh it for every provider the wipe touched so it cannot lie.
        if (impact.providerIds.length > 0) {
          const remaining = await dbtx.smmService.groupBy({
            by: ['provider_id'],
            where: { provider_id: { in: impact.providerIds } },
            _count: { _all: true },
          });
          const counts = new Map(remaining.map((row) => [row.provider_id, row._count._all]));
          for (const id of impact.providerIds) {
            await dbtx.smmProvider.update({ where: { id }, data: { service_count: counts.get(id) ?? 0 } });
          }
        }
      }

      return {
        result: {
          scope: { kind: 'catalog' as const, providerId: scope.providerId },
          mode,
          deleted: { providers: 0, ...deleted },
          disabled,
          ordersPreserved: impact.ordersTotal,
          billedVolumePreserved: impact.billedVolume,
          secretRemoved: false,
          serviceCountsRefreshed: mode === 'hard' ? impact.providerIds : [],
          message: decision.message,
        } satisfies SmmDeletionResult,
        audit: {
          providerId: scope.providerId,
          reason: input.reason?.slice(0, 300) ?? null,
          services: impact.services,
          ordersTotal: impact.ordersTotal,
          ordersActive: impact.ordersActive,
        },
      };
    });

    await recordAdminAudit(adminId, mode === 'hard' ? 'smm_services_bulk_delete' : 'smm_services_bulk_archive', 'smm_services', null, {
      ...result.audit,
      deleted: result.result.deleted,
      disabled: result.result.disabled,
      ordersPreserved: result.result.ordersPreserved,
    });
    return result.result;
  } catch (error) {
    await recordAdminAudit(adminId, 'smm_services_bulk_delete_denied', 'smm_services', null, {
      mode,
      providerId: input.providerId ?? null,
      code: (error as { code?: string } | null)?.code ?? 'UNKNOWN',
    });
    rethrowSmmDeleteError(error);
  }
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
export async function quoteOrder(input: Omit<PlaceOrderInput, 'idempotencyKey'> & { userId?: number }) {
  const service = await withTenantContext(smmPlatformContext(), async (dbtx) =>
    dbtx.smmService.findFirst({ where: { id: input.serviceId }, include: { provider: true } })
  );
  if (!service) throw createError(404, 'SMM_SERVICE_NOT_FOUND', 'Service not found');
  const rate = await rateForUser(input.userId, service);
  const plan = planSmmOrder({
    kind: service.kind as SmmServiceKindName,
    rate,
    minQuantity: service.min_quantity,
    maxQuantity: service.max_quantity,
    dripfeed: service.dripfeed,
    isEnabled: service.is_enabled && service.provider.is_active,
  }, input);
  return {
    serviceId: service.id,
    serviceName: service.name,
    rate,
    listRate: Number(service.rate),
    hasCustomRate: rate !== Number(service.rate),
    currency: service.currency,
    quantity: plan.quantity,
    charge: plan.charge,
    dripfeed: plan.dripfeed,
    runs: plan.runs,
    interval: plan.interval,
    avgTimeLabel: formatAverageTime(service.avg_time_seconds),
  };
}

export async function placeOrder(
  userId: number,
  input: PlaceOrderInput & { source?: 'MANUAL' | 'MASS' | 'SUBSCRIPTION' | 'API'; subscriptionId?: number },
): Promise<SmmOrderView> {
  const idempotencyKey = normalizeSmmIdempotencyKey(input.idempotencyKey);
  const link = normalizeSmmLink(input.link);

  const service = await withTenantContext(smmPlatformContext(), async (dbtx) =>
    dbtx.smmService.findFirst({ where: { id: input.serviceId }, include: { provider: true } })
  );
  if (!service) throw createError(404, 'SMM_SERVICE_NOT_FOUND', 'Service not found');
  // The customer's own rate (VIP/reseller override) is the authoritative one.
  const rate = await rateForUser(userId, service);
  const plan = planSmmOrder({
    kind: service.kind as SmmServiceKindName,
    rate,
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
          rate_per_thousand: rate,
          source: input.source ?? 'MANUAL',
          subscription_id: input.subscriptionId ?? null,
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

// ============================================================
// Phase 2 (2026-08-19) — the four SmartPanel features the first pass left out,
// plus the reseller API surface. All of them reuse placeOrder(), so there is
// exactly ONE money path into an SMM order no matter how it was requested
// (manual, mass, subscription or reseller API).
// ============================================================

// ---- Favourite services (§23) --------------------------------------------

export async function listFavorites(userId: number) {
  return withTenantContext(getServiceContext('smmPanel.service'), async (dbtx) => {
    const rows = await dbtx.smmFavoriteService.findMany({
      where: { user_id: userId },
      include: { service: true },
      orderBy: { created_at: 'desc' },
      take: 200,
    });
    return rows.map((row) => serviceView(row.service));
  });
}

export async function toggleFavorite(userId: number, serviceId: number): Promise<{ serviceId: number; isFavorite: boolean }> {
  return withTenantContext(getServiceContext('smmPanel.service'), async (dbtx) => {
    const service = await dbtx.smmService.findUnique({ where: { id: serviceId }, select: { id: true } });
    if (!service) throw createError(404, 'SMM_SERVICE_NOT_FOUND', 'Service not found');
    const existing = await dbtx.smmFavoriteService.findUnique({
      where: { user_id_service_id: { user_id: userId, service_id: serviceId } },
    });
    if (existing) {
      await dbtx.smmFavoriteService.delete({ where: { id: existing.id } });
      return { serviceId, isFavorite: false };
    }
    await dbtx.smmFavoriteService.create({ data: withTenantId({ user_id: userId, service_id: serviceId }) as never });
    return { serviceId, isFavorite: true };
  });
}

// ---- Per-user pricing (§22) ----------------------------------------------

export async function listUserPrices(adminId: number, userId: number) {
  return withTenantContext(getServiceContext('smmPanel.service'), async (dbtx) => {
    const rows = await dbtx.smmUserPrice.findMany({
      where: { user_id: userId },
      include: { service: { select: { id: true, name: true, rate: true, currency: true } } },
      orderBy: { updated_at: 'desc' },
      take: 500,
    });
    return rows.map((row) => ({
      id: row.id,
      serviceId: row.service_id,
      serviceName: row.service.name,
      listRate: Number(row.service.rate),
      rate: Number(row.rate),
      discountPercent: discountPercent(Number(row.service.rate), Number(row.rate)),
      note: row.note,
    }));
  });
}

/** Admin-only: set or clear a customer's rate for one service. */
export async function setUserPrice(adminId: number, input: { userId: number; serviceId: number; rate: number | null; note?: string }) {
  return withTenantContext(getServiceContext('smmPanel.service'), async (dbtx) => {
    const service = await dbtx.smmService.findUnique({ where: { id: input.serviceId }, select: { id: true, rate: true, provider_rate: true, provider_currency: true } });
    if (!service) throw createError(404, 'SMM_SERVICE_NOT_FOUND', 'Service not found');

    if (input.rate === null) {
      await dbtx.smmUserPrice.deleteMany({ where: { user_id: input.userId, service_id: input.serviceId } });
      await recordAdminAudit(adminId, 'smm_user_price_cleared', 'smm_user_prices', input.serviceId, { userId: input.userId });
      return { serviceId: input.serviceId, rate: Number(service.rate), cleared: true };
    }

    const rate = Number(input.rate);
    if (!Number.isFinite(rate) || rate <= 0) throw createError(400, 'INVALID_RATE', 'Rate must be a positive number');
    // A custom rate below provider cost would sell at a guaranteed loss on
    // every order — refuse rather than let a typo bleed money.
    const providerCost = Number(service.provider_rate);
    if (providerCost > 0 && rate < providerCost) {
      throw createError(400, 'RATE_BELOW_COST', `Rate must be at least the provider cost (${providerCost})`);
    }

    const saved = await dbtx.smmUserPrice.upsert({
      where: { user_id_service_id: { user_id: input.userId, service_id: input.serviceId } },
      create: withTenantId({ user_id: input.userId, service_id: input.serviceId, rate, note: input.note?.slice(0, 300) ?? null, created_by: adminId }) as never,
      update: { rate, note: input.note?.slice(0, 300) ?? null },
    });
    await recordAdminAudit(adminId, 'smm_user_price_set', 'smm_user_prices', saved.id, { userId: input.userId, serviceId: input.serviceId, rate });
    return { serviceId: input.serviceId, rate: Number(saved.rate), cleared: false };
  });
}

// ---- Mass order (§33) -----------------------------------------------------

export interface MassOrderResult {
  lineNumber: number;
  raw: string;
  orderId?: number;
  charge?: number;
  status?: string;
  error?: string;
}

/**
 * Place many orders from the `service | link | quantity` text format.
 *
 * Each line is placed through the SAME placeOrder() path with its own
 * deterministic idempotency key, so a failed line never rolls back a
 * successful one and re-submitting the identical batch creates nothing new.
 */
export async function placeMassOrder(userId: number, input: { text: string; batchKey: string }): Promise<{
  batchKey: string; total: number; placed: number; failed: number; totalCharge: number; results: MassOrderResult[];
}> {
  const batchKey = normalizeSmmIdempotencyKey(input.batchKey);
  const lines: MassOrderLine[] = parseMassOrder(input.text);
  const results: MassOrderResult[] = [];
  let placed = 0;
  let totalCharge = 0;

  for (const line of lines) {
    if (line.error) {
      results.push({ lineNumber: line.lineNumber, raw: line.raw, error: line.error });
      continue;
    }
    try {
      const order = await placeOrder(userId, {
        serviceId: line.serviceId!,
        link: line.link!,
        quantity: line.quantity!,
        comments: line.comments,
        idempotencyKey: massOrderIdempotencyKey(batchKey, line),
        source: 'MASS',
      });
      results.push({ lineNumber: line.lineNumber, raw: line.raw, orderId: order.id, charge: order.charge, status: order.status });
      placed += 1;
      totalCharge += order.charge;
    } catch (error) {
      // One bad line (insufficient balance, disabled service, duplicate) must
      // not discard the rest of the batch.
      results.push({ lineNumber: line.lineNumber, raw: line.raw, error: (error as Error).message.slice(0, 300) });
    }
  }

  return {
    batchKey,
    total: lines.length,
    placed,
    failed: lines.length - placed,
    totalCharge: Math.round(totalCharge * 100) / 100,
    results,
  };
}

// ---- Subscriptions (§28) --------------------------------------------------

export interface CreateSubscriptionInput {
  serviceId: number;
  username: string;
  link: string;
  quantity: number;
  posts: number;
  delayMinutes: number;
  expiresAt?: string | null;
}

export async function createSubscription(userId: number, input: CreateSubscriptionInput) {
  const service = await withTenantContext(smmPlatformContext(), async (dbtx) =>
    dbtx.smmService.findFirst({ where: { id: input.serviceId }, include: { provider: true } })
  );
  if (!service) throw createError(404, 'SMM_SERVICE_NOT_FOUND', 'Service not found');
  if (!service.is_enabled || !service.provider.is_active) throw createError(400, 'SERVICE_DISABLED', 'This service is not currently available');
  if (service.kind !== 'SUBSCRIPTIONS' && !service.dripfeed) {
    throw createError(400, 'SUBSCRIPTION_UNSUPPORTED', 'This service cannot be subscribed to');
  }
  const link = normalizeSmmLink(input.link);
  const rate = await rateForUser(userId, service);
  // Validate + cost the whole schedule up front so the customer is told the
  // maximum spend before the first debit.
  const plan = planSubscription(rate, {
    quantity: input.quantity, posts: input.posts, delayMinutes: input.delayMinutes, expiresAt: input.expiresAt,
  });

  return withTenantContext(getServiceContext('smmPanel.service'), async (dbtx) => {
    const saved = await dbtx.smmSubscription.create({
      data: withTenantId({
        user_id: userId,
        service_id: service.id,
        username: String(input.username ?? '').trim().slice(0, 200) || link,
        link,
        quantity: plan.quantity,
        posts: plan.posts,
        delay_minutes: plan.delayMinutes,
        expires_at: plan.expiresAt,
        next_run_at: plan.firstRunAt,
        status: 'ACTIVE',
      }) as never,
    });
    return { ...subscriptionView(saved), maxTotalCharge: plan.maxTotalCharge };
  });
}

function subscriptionView(row: {
  id: number; service_id: number; username: string; link: string; quantity: number; posts: number;
  runs_completed: number; delay_minutes: number; status: string; next_run_at: Date | null;
  last_run_at: Date | null; expires_at: Date | null; last_error: string | null; created_at: Date;
}) {
  return {
    id: row.id,
    serviceId: row.service_id,
    username: row.username,
    link: row.link,
    quantity: row.quantity,
    posts: row.posts,
    runsCompleted: row.runs_completed,
    delayMinutes: row.delay_minutes,
    status: row.status,
    nextRunAt: row.next_run_at,
    lastRunAt: row.last_run_at,
    expiresAt: row.expires_at,
    lastError: row.last_error,
    createdAt: row.created_at,
  };
}

export async function listSubscriptions(userId: number) {
  return withTenantContext(getServiceContext('smmPanel.service'), async (dbtx) => {
    const rows = await dbtx.smmSubscription.findMany({
      where: { user_id: userId }, orderBy: { created_at: 'desc' }, take: 100,
    });
    return rows.map(subscriptionView);
  });
}

/** PAUSE / RESUME / CANCEL, guarded so a terminal subscription cannot restart. */
export async function updateSubscriptionStatus(userId: number, subscriptionId: number, action: 'PAUSE' | 'RESUME' | 'CANCEL') {
  return withTenantContext(getServiceContext('smmPanel.service'), async (dbtx) => {
    const row = await dbtx.smmSubscription.findFirst({ where: { id: subscriptionId, user_id: userId } });
    if (!row) throw createError(404, 'SUBSCRIPTION_NOT_FOUND', 'Subscription not found');
    if (['COMPLETED', 'CANCELED', 'EXPIRED'].includes(row.status)) {
      throw createError(409, 'SUBSCRIPTION_TERMINAL', 'This subscription has already finished');
    }
    const status = action === 'PAUSE' ? 'PAUSED' : action === 'RESUME' ? 'ACTIVE' : 'CANCELED';
    const saved = await dbtx.smmSubscription.update({
      where: { id: subscriptionId },
      data: {
        status: status as never,
        // Resuming schedules the next run immediately rather than replaying
        // every interval that elapsed while paused.
        ...(action === 'RESUME' ? { next_run_at: new Date() } : {}),
      },
    });
    return subscriptionView(saved);
  });
}

/**
 * Subscription sweep: one order per due subscription, charged through the
 * normal order path. The run index is part of the idempotency key, so a
 * replayed sweep cannot double-charge a run.
 */
export async function runSmmSubscriptionSweep(opts: { limit?: number } = {}) {
  const limit = Math.min(Math.max(1, opts.limit ?? 50), 200);
  const due = await withTenantContext(smmPlatformContext(), async (dbtx) =>
    dbtx.smmSubscription.findMany({
      where: { status: 'ACTIVE', OR: [{ next_run_at: null }, { next_run_at: { lte: new Date() } }] },
      orderBy: { next_run_at: 'asc' },
      take: limit,
    })
  );

  let ordered = 0;
  let completed = 0;
  let expired = 0;
  let failed = 0;

  for (const subscription of due) {
    const decision = subscriptionRunDecision({
      status: subscription.status,
      runsCompleted: subscription.runs_completed,
      posts: subscription.posts,
      delayMinutes: subscription.delay_minutes,
      nextRunAt: subscription.next_run_at,
      expiresAt: subscription.expires_at,
    });

    if (decision.action === 'SKIP') continue;
    if (decision.action !== 'RUN') {
      await withTenantContext(getServiceContext('smmPanel.service'), async (dbtx) => {
        await dbtx.smmSubscription.updateMany({
          where: { id: subscription.id, status: 'ACTIVE' },
          data: { status: (decision.action === 'EXPIRE' ? 'EXPIRED' : 'COMPLETED') as never, next_run_at: null },
        });
      });
      if (decision.action === 'EXPIRE') expired += 1;
      else completed += 1;
      continue;
    }

    const runIndex = subscription.runs_completed + 1;
    try {
      await placeOrder(subscription.user_id, {
        serviceId: subscription.service_id,
        link: subscription.link,
        quantity: subscription.quantity,
        idempotencyKey: subscriptionRunKey(subscription.id, runIndex),
        source: 'SUBSCRIPTION',
        subscriptionId: subscription.id,
      });
      await withTenantContext(getServiceContext('smmPanel.service'), async (dbtx) => {
        await dbtx.smmSubscription.updateMany({
          // Guarded on the run counter so two workers cannot both advance it.
          where: { id: subscription.id, runs_completed: subscription.runs_completed },
          data: {
            runs_completed: { increment: 1 },
            last_run_at: new Date(),
            next_run_at: decision.nextRunAt,
            last_error: null,
            ...(runIndex >= subscription.posts ? { status: 'COMPLETED' as never, next_run_at: null } : {}),
          },
        });
      });
      ordered += 1;
      if (runIndex >= subscription.posts) completed += 1;
    } catch (error) {
      // A failed run (e.g. insufficient balance) pauses nothing — it retries
      // on the next interval and records why.
      await withTenantContext(getServiceContext('smmPanel.service'), async (dbtx) => {
        await dbtx.smmSubscription.update({
          where: { id: subscription.id },
          data: { next_run_at: decision.nextRunAt, last_error: (error as Error).message.slice(0, 300) },
        });
      });
      failed += 1;
    }
  }

  return { considered: due.length, ordered, completed, expired, failed };
}

// ---- Average completion time (§59) ---------------------------------------

/**
 * Recompute `avg_time_seconds` per service from recently completed orders.
 * Services without enough completed orders keep a NULL average, so the
 * storefront says "not enough data" instead of quoting an invented figure.
 */
export async function runSmmAvgTimeSweep(opts: { sampleSize?: number } = {}) {
  const sampleSize = Math.min(Math.max(5, opts.sampleSize ?? 25), 200);
  return withTenantContext(getServiceContext('smmPanel.service'), async (dbtx) => {
    const services = await dbtx.smmService.findMany({ where: { is_enabled: true }, select: { id: true } });
    let updated = 0;
    for (const service of services) {
      const samples = await dbtx.smmOrder.findMany({
        where: { service_id: service.id, status: 'COMPLETED', completed_at: { not: null }, charged_at: { not: null } },
        orderBy: { completed_at: 'desc' },
        take: sampleSize,
        select: { charged_at: true, completed_at: true },
      });
      const average = averageCompletionSeconds(samples.map((row) => ({ chargedAt: row.charged_at, completedAt: row.completed_at })));
      if (average === null) continue;
      await dbtx.smmService.update({ where: { id: service.id }, data: { avg_time_seconds: average } });
      updated += 1;
    }
    return { services: services.length, updated };
  });
}

// ---- Reseller API (§52–§57) ----------------------------------------------

/**
 * Resolve an inbound reseller API key to its owner. Keys are stored as
 * SHA-256 hashes on the shared ApiKey table with the `smm:reseller` scope —
 * the plaintext exists only in the response of the issuing call.
 */
export async function resolveResellerKey(rawKey: string): Promise<{ userId: number; keyId: number }> {
  const key = String(rawKey ?? '').trim();
  if (key.length < 16) throw createError(401, 'INVALID_API_KEY', 'Invalid API key');
  const hash = crypto.createHash('sha256').update(key).digest('hex');
  const row = await withTenantContext(smmPlatformContext(), async (dbtx) =>
    dbtx.apiKey.findFirst({ where: { key_hash: hash, is_active: true, scopes: { has: RESELLER_SCOPE } }, select: { id: true, user_id: true } })
  );
  if (!row) throw createError(401, 'INVALID_API_KEY', 'Invalid API key');
  // Fire-and-forget last-used stamp; never blocks the API call.
  withTenantContext(getServiceContext('smmPanel.service'), async (dbtx) => {
    await dbtx.apiKey.update({ where: { id: row.id }, data: { last_used_at: new Date() } });
  }).catch(() => undefined);
  return { userId: row.user_id, keyId: row.id };
}

export const RESELLER_SCOPE = 'smm:reseller';

/** Issue a reseller key. The plaintext is returned exactly once. */
export async function issueResellerKey(userId: number, name: string) {
  const key = `wmpc_smm_${crypto.randomBytes(24).toString('hex')}`;
  const hash = crypto.createHash('sha256').update(key).digest('hex');
  const saved = await withTenantContext(getServiceContext('smmPanel.service'), async (dbtx) =>
    dbtx.apiKey.create({
      data: withTenantId({
        user_id: userId,
        name: (name || 'SMM reseller key').slice(0, 120),
        key_hash: hash,
        key_prefix: key.slice(0, 16),
        scopes: [RESELLER_SCOPE],
        is_active: true,
      }) as never,
    })
  );
  return { id: saved.id, key, prefix: saved.key_prefix, createdAt: saved.created_at };
}

export async function walletBalance(userId: number): Promise<{ balance: number; currency: string }> {
  const { ensureWallet } = await import('./wallet.service.js');
  const wallet = await ensureWallet(userId);
  return { balance: Number(wallet.balance), currency: BILLING_CURRENCY };
}

/** Reseller-facing service catalogue (their own rates applied). */
export async function resellerServices(userId: number) {
  const services = await listServices({ enabledOnly: true, userId });
  return services.map((service) => ({
    service: service.id,
    name: service.name,
    category: service.category,
    rate: service.rate.toFixed(4),
    min: String(service.minQuantity),
    max: String(service.maxQuantity),
    dripfeed: service.dripfeed,
    refill: service.refill,
    cancel: service.cancelable,
    type: service.kind === 'CUSTOM_COMMENTS' ? 'Custom Comments' : service.kind === 'PACKAGE' ? 'Package' : 'Default',
  }));
}

export async function resellerOrderStatuses(userId: number, orderIds: number[]) {
  const rows = await withTenantContext(getServiceContext('smmPanel.service'), async (dbtx) =>
    dbtx.smmOrder.findMany({
      // Ownership is part of the WHERE clause: a reseller can only ever read
      // their own orders, whatever ids they send.
      where: { id: { in: orderIds }, user_id: userId },
      select: { id: true, charge: true, currency: true, status: true, start_count: true, remains: true },
    })
  );
  const byId = new Map(rows.map((row) => [row.id, row]));
  const out: Record<string, unknown> = {};
  for (const id of orderIds) {
    const row = byId.get(id);
    out[String(id)] = row
      ? {
        charge: Number(row.charge).toFixed(2),
        start_count: row.start_count ?? 0,
        status: toResellerStatus(row.status),
        remains: row.remains ?? 0,
        currency: row.currency,
      }
      : { error: 'Incorrect order ID' };
  }
  return out;
}
