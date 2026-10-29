// ============================================================
// WMPC Delivery Service — administration
//
// Provider registry, coverage zones, pricing rules, delivery policy, provider
// invoices/reconciliation, and the operational dashboard.
//
// Security posture:
//   * credentials are sealed with AES-256-GCM and NEVER returned; the admin
//     API only reports which fields exist;
//   * enabling a provider is refused until the commercial/API prerequisite the
//     provider needs is recorded (`commercial_reference`) and its credentials
//     are present (except the manual adapter, which needs none);
//   * a sandbox provider cannot be enabled in production;
//   * every mutation writes a delivery audit row with the acting user.
// ============================================================

import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { withTenantContext, withTenantId } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { deliveryPlatformContext } from './context.js';
import { recordDeliveryAudit } from './audit.js';
import { sealCredentials, maskCredentialFields } from './credentials.js';
import { publicProviderView, sandboxEnvAllowed, ADAPTERS } from './registry.js';
import { normalizeStatus, STATUS_LABELS } from './status.js';

const prisma = new PrismaClient(prismaClientOptions());

export async function listProviders() {
  return withTenantContext(deliveryPlatformContext('delivery.admin.providers'), async (dbtx) => {
    const rows = await dbtx.deliveryProvider.findMany({ orderBy: [{ priority: 'asc' }, { id: 'asc' }] });
    return rows.map((row) => ({
      ...publicProviderView(row as never),
      credentials: maskCredentialFields(row.credentials_encrypted),
      webhookSecretConfigured: Boolean(row.webhook_secret_encrypted),
      sandboxAllowedHere: sandboxEnvAllowed(),
    }));
  });
}

export interface ProviderUpsertInput {
  code: string;
  name: string;
  kind?: 'MANUAL' | 'IN_HOUSE' | 'AGGREGATOR' | 'COURIER' | 'INTERNATIONAL';
  adapter: 'manual' | 'generic_http' | 'sandbox';
  priority?: number;
  isSandbox?: boolean;
  supportsServiceability?: boolean;
  supportsQuotation?: boolean;
  supportsShipmentCreate?: boolean;
  supportsPickupRequest?: boolean;
  supportsLabel?: boolean;
  supportsTracking?: boolean;
  supportsCancel?: boolean;
  supportsWebhook?: boolean;
  supportsCod?: boolean;
  config?: Record<string, unknown>;
  commercialReference?: string | null;
  credentials?: Record<string, string> | null;
  webhookSecret?: string | null;
}

/**
 * Creating a provider does NOT enable it. A row exists as configuration; the
 * platform has no delivery option until it is enabled by an authorized
 * administrator after the commercial agreement is recorded.
 */
export async function createProvider(input: ProviderUpsertInput, actor: { userId: number; role: string }) {
  if (!ADAPTERS[input.adapter]) {
    throw createError(400, 'DELIVERY_ADAPTER_UNKNOWN', `Unknown adapter "${input.adapter}"`);
  }
  return withTenantContext(deliveryPlatformContext('delivery.admin.provider.create'), async (dbtx) => {
    const existing = await dbtx.deliveryProvider.findUnique({ where: { code: input.code.toUpperCase() } });
    if (existing) throw createError(409, 'DELIVERY_PROVIDER_EXISTS', 'A provider with this code already exists');
    const created = await dbtx.deliveryProvider.create({
      data: withTenantId({
        code: input.code.trim().toUpperCase(),
        name: input.name,
        kind: (input.kind ?? 'MANUAL') as never,
        adapter: input.adapter,
        priority: input.priority ?? 100,
        is_sandbox: input.isSandbox ?? input.adapter === 'sandbox',
        is_enabled: false,
        supports_serviceability: input.supportsServiceability ?? false,
        supports_quotation: input.supportsQuotation ?? false,
        supports_shipment_create: input.supportsShipmentCreate ?? false,
        supports_pickup_request: input.supportsPickupRequest ?? false,
        supports_label: input.supportsLabel ?? false,
        supports_tracking: input.supportsTracking ?? false,
        supports_cancel: input.supportsCancel ?? false,
        supports_webhook: input.supportsWebhook ?? false,
        supports_cod: input.supportsCod ?? false,
        credentials_encrypted: input.credentials ? sealCredentials(input.credentials) : null,
        credentials_updated_at: input.credentials ? new Date() : null,
        webhook_secret_encrypted: input.webhookSecret
          ? sealCredentials({ webhookSecret: input.webhookSecret })
          : null,
        config: (input.config ?? {}) as never,
        commercial_reference: input.commercialReference ?? null,
        created_by: actor.userId,
        updated_by: actor.userId,
      }),
    });
    await recordDeliveryAudit(dbtx, {
      actorId: actor.userId,
      actorRole: actor.role,
      action: 'provider.created',
      entityType: 'delivery_provider',
      entityId: created.id,
      metadata: {
        code: created.code,
        adapter: created.adapter,
        credentialsConfigured: Boolean(input.credentials),
        commercialReference: input.commercialReference ?? null,
      },
    });
    return publicProviderView(created as never);
  });
}

export async function updateProvider(
  providerId: number,
  input: Partial<ProviderUpsertInput> & { isEnabled?: boolean },
  actor: { userId: number; role: string },
) {
  return withTenantContext(deliveryPlatformContext('delivery.admin.provider.update'), async (dbtx) => {
    const provider = await dbtx.deliveryProvider.findUnique({ where: { id: providerId } });
    if (!provider) throw createError(404, 'DELIVERY_PROVIDER_NOT_FOUND', 'Delivery provider not found');

    if (input.isEnabled === true) {
      // Every provider — API-driven or manual — needs a recorded commercial
      // agreement before it can carry a customer's parcel. Only the credential
      // requirement is adapter-specific: a manual/partner workflow has no API
      // key to store, but it still must be a contracted relationship.
      if (!provider.credentials_encrypted && !input.credentials && provider.adapter !== 'manual') {
        throw createError(400, 'DELIVERY_CREDENTIALS_REQUIRED', 'Store the provider API credentials before enabling it');
      }
      if (!input.commercialReference && !provider.commercial_reference) {
        throw createError(
          400,
          'DELIVERY_COMMERCIAL_REFERENCE_REQUIRED',
          'Record the commercial agreement / onboarding reference before enabling this provider',
        );
      }
      if ((provider.is_sandbox || input.isSandbox) && !sandboxEnvAllowed()) {
        throw createError(409, 'DELIVERY_SANDBOX_NOT_ALLOWED', 'A sandbox provider cannot be enabled in this environment');
      }
      if (provider.adapter === 'generic_http') {
        const config = ((input.config ?? provider.config) ?? {}) as { baseUrl?: string; endpoints?: Record<string, unknown> };
        if (!config.baseUrl || !config.endpoints || Object.keys(config.endpoints).length === 0) {
          throw createError(
            400,
            'DELIVERY_ENDPOINTS_REQUIRED',
            'Configure the provider base URL and at least one documented endpoint before enabling it',
          );
        }
      }
    }

    const updated = await dbtx.deliveryProvider.update({
      where: { id: providerId },
      data: {
        ...(input.name ? { name: input.name } : {}),
        ...(input.kind ? { kind: input.kind as never } : {}),
        ...(input.adapter ? { adapter: input.adapter } : {}),
        ...(input.priority != null ? { priority: input.priority } : {}),
        ...(input.isSandbox != null ? { is_sandbox: input.isSandbox } : {}),
        ...(input.isEnabled != null ? { is_enabled: input.isEnabled } : {}),
        ...(input.supportsServiceability != null ? { supports_serviceability: input.supportsServiceability } : {}),
        ...(input.supportsQuotation != null ? { supports_quotation: input.supportsQuotation } : {}),
        ...(input.supportsShipmentCreate != null ? { supports_shipment_create: input.supportsShipmentCreate } : {}),
        ...(input.supportsPickupRequest != null ? { supports_pickup_request: input.supportsPickupRequest } : {}),
        ...(input.supportsLabel != null ? { supports_label: input.supportsLabel } : {}),
        ...(input.supportsTracking != null ? { supports_tracking: input.supportsTracking } : {}),
        ...(input.supportsCancel != null ? { supports_cancel: input.supportsCancel } : {}),
        ...(input.supportsWebhook != null ? { supports_webhook: input.supportsWebhook } : {}),
        ...(input.supportsCod != null ? { supports_cod: input.supportsCod } : {}),
        ...(input.config ? { config: input.config as never } : {}),
        ...(input.commercialReference !== undefined ? { commercial_reference: input.commercialReference } : {}),
        ...(input.credentials
          ? { credentials_encrypted: sealCredentials(input.credentials), credentials_updated_at: new Date() }
          : {}),
        ...(input.webhookSecret ? { webhook_secret_encrypted: sealCredentials({ webhookSecret: input.webhookSecret }) } : {}),
        updated_by: actor.userId,
      },
    });
    await recordDeliveryAudit(dbtx, {
      actorId: actor.userId,
      actorRole: actor.role,
      action: 'provider.updated',
      entityType: 'delivery_provider',
      entityId: providerId,
      metadata: {
        enabled: updated.is_enabled,
        credentialsRotated: Boolean(input.credentials),
        capabilities: {
          quotation: updated.supports_quotation,
          shipment_create: updated.supports_shipment_create,
          tracking: updated.supports_tracking,
          webhook: updated.supports_webhook,
        },
      },
    });
    return publicProviderView(updated as never);
  });
}

/**
 * Configuration readiness check. This does NOT call the provider: WMPC will
 * not invent a "test" request. It reports exactly what is missing before a
 * real integration test (a sandbox shipment) can be run.
 */
export async function providerReadiness(providerId: number) {
  return withTenantContext(deliveryPlatformContext('delivery.admin.provider.readiness'), async (dbtx) => {
    const provider = await dbtx.deliveryProvider.findUnique({ where: { id: providerId } });
    if (!provider) throw createError(404, 'DELIVERY_PROVIDER_NOT_FOUND', 'Delivery provider not found');
    const config = (provider.config ?? {}) as { baseUrl?: string; endpoints?: Record<string, unknown>; statusMap?: Record<string, string>; webhook?: { signatureHeader?: string } };
    const blockers: string[] = [];
    if (provider.adapter !== 'manual') {
      if (!provider.credentials_encrypted) blockers.push('API credentials are not stored');
      if (!provider.commercial_reference) blockers.push('No commercial/API agreement reference on record');
      if (provider.adapter === 'generic_http') {
        if (!config.baseUrl) blockers.push('Base URL is not configured');
        if (!config.endpoints || Object.keys(config.endpoints).length === 0) blockers.push('No endpoints configured');
        if (!config.statusMap || Object.keys(config.statusMap).length === 0) {
          blockers.push('No provider status→WMPC status map configured (webhook/tracking statuses would be ignored)');
        }
      }
    }
    if (provider.supports_webhook && !provider.webhook_secret_encrypted) blockers.push('Webhook signing secret is not stored');
    return {
      providerId,
      code: provider.code,
      adapter: provider.adapter,
      enabled: provider.is_enabled,
      credentials: maskCredentialFields(provider.credentials_encrypted),
      blockers,
      // Live verification is a real sandbox shipment/quote, not a config check.
      liveVerified: false,
      nextStep:
        blockers.length === 0
          ? 'Configuration is complete. Run a sandbox integration test (quote → shipment → webhook → delivery) before enabling in production.'
          : 'Resolve the blockers above, then run the sandbox integration test.',
    };
  });
}

// ---- Zones ----

export async function upsertZone(
  input: {
    id?: number;
    code: string;
    name: string;
    country?: string;
    state?: string | null;
    city?: string | null;
    areas?: string[];
    isRemote?: boolean;
    isActive?: boolean;
    providerId?: number | null;
  },
  actor: { userId: number; role: string },
) {
  return withTenantContext(deliveryPlatformContext('delivery.admin.zone'), async (dbtx) => {
    const data = {
      code: input.code.trim().toUpperCase(),
      name: input.name,
      country: (input.country ?? 'NG').toUpperCase(),
      state: input.state ?? null,
      city: input.city ?? null,
      areas: input.areas ?? [],
      is_remote: input.isRemote ?? false,
      is_active: input.isActive ?? true,
      provider_id: input.providerId ?? null,
      created_by: actor.userId,
    };
    const zone = input.id
      ? await dbtx.deliveryZone.update({ where: { id: input.id }, data })
      : await dbtx.deliveryZone.upsert({ where: { code: data.code }, update: data, create: withTenantId(data) });
    await recordDeliveryAudit(dbtx, {
      actorId: actor.userId,
      actorRole: actor.role,
      action: input.id ? 'zone.updated' : 'zone.created',
      entityType: 'delivery_zone',
      entityId: zone.id,
      metadata: { code: zone.code, state: zone.state, city: zone.city, providerId: zone.provider_id },
    });
    return zone;
  });
}

export async function listZones() {
  return withTenantContext(deliveryPlatformContext('delivery.admin.zones'), (dbtx) =>
    dbtx.deliveryZone.findMany({ orderBy: [{ state: 'asc' }, { city: 'asc' }], include: { provider: { select: { code: true, name: true } } } }),
  );
}

// ---- Pricing rules ----

export async function upsertPricingRule(
  input: {
    id?: number;
    name: string;
    providerId?: number | null;
    zoneId?: number | null;
    vendorId?: number | null;
    method?: 'HOME_DELIVERY' | 'PICKUP_POINT' | 'VENDOR_PICKUP' | 'WAREHOUSE_FULFILMENT' | null;
    serviceLevel?: 'ECONOMY' | 'STANDARD' | 'EXPRESS' | 'SAME_DAY' | null;
    basis: 'FLAT' | 'ZONE' | 'DISTANCE' | 'WEIGHT_SLAB' | 'DIMENSION_SLAB' | 'PROVIDER_QUOTE';
    parcelSize?: 'SMALL' | 'MEDIUM' | 'LARGE' | 'OVERSIZE' | null;
    destinationState?: string | null;
    destinationCity?: string | null;
    minWeightGrams?: number | null;
    maxWeightGrams?: number | null;
    minDistanceKm?: number | null;
    maxDistanceKm?: number | null;
    baseAmount: number;
    perKgAmount?: number;
    minCharge?: number;
    codFee?: number;
    subsidyAmount?: number;
    subsidyPercent?: number;
    isEstimate?: boolean;
    etaMinDays?: number | null;
    etaMaxDays?: number | null;
    priority?: number;
    isActive?: boolean;
    effectiveFrom?: Date | null;
    effectiveTo?: Date | null;
    notes?: string | null;
  },
  actor: { userId: number; role: string },
) {
  if (input.baseAmount < 0) throw createError(400, 'INVALID_AMOUNT', 'A base amount cannot be negative');
  if (input.subsidyPercent != null && (input.subsidyPercent < 0 || input.subsidyPercent > 100)) {
    throw createError(400, 'INVALID_SUBSIDY', 'Subsidy percent must be between 0 and 100');
  }
  return withTenantContext(deliveryPlatformContext('delivery.admin.rule'), async (dbtx) => {
    const data = {
      name: input.name,
      provider_id: input.providerId ?? null,
      zone_id: input.zoneId ?? null,
      vendor_id: input.vendorId ?? null,
      method: (input.method ?? null) as never,
      service_level: (input.serviceLevel ?? null) as never,
      basis: input.basis as never,
      parcel_size: (input.parcelSize ?? null) as never,
      destination_state: input.destinationState ?? null,
      destination_city: input.destinationCity ?? null,
      min_weight_grams: input.minWeightGrams ?? null,
      max_weight_grams: input.maxWeightGrams ?? null,
      min_distance_km: input.minDistanceKm ?? null,
      max_distance_km: input.maxDistanceKm ?? null,
      base_amount: input.baseAmount,
      per_kg_amount: input.perKgAmount ?? 0,
      min_charge: input.minCharge ?? 0,
      cod_fee: input.codFee ?? 0,
      subsidy_amount: input.subsidyAmount ?? 0,
      subsidy_percent: input.subsidyPercent ?? 0,
      is_estimate: input.isEstimate ?? true,
      eta_min_days: input.etaMinDays ?? null,
      eta_max_days: input.etaMaxDays ?? null,
      priority: input.priority ?? 100,
      is_active: input.isActive ?? true,
      effective_from: input.effectiveFrom ?? null,
      effective_to: input.effectiveTo ?? null,
      notes: input.notes ?? null,
      created_by: actor.userId,
    };
    // A PROVIDER_QUOTE rule is a live-quote reference, not a stored price:
    // refuse it here so an operator cannot create a rule that pretends to be
    // a provider quote.
    if (input.basis === 'PROVIDER_QUOTE') {
      throw createError(
        400,
        'RULE_BASIS_NOT_STATIC',
        'PROVIDER_QUOTE pricing comes from a provider quotation call, not a stored rule. Configure a FLAT/ZONE/WEIGHT rule instead.',
      );
    }
    const rule = input.id
      ? await dbtx.deliveryPricingRule.update({ where: { id: input.id }, data })
      : await dbtx.deliveryPricingRule.create({ data: withTenantId(data) });
    await recordDeliveryAudit(dbtx, {
      actorId: actor.userId,
      actorRole: actor.role,
      action: input.id ? 'pricing_rule.updated' : 'pricing_rule.created',
      entityType: 'delivery_pricing_rule',
      entityId: rule.id,
      metadata: { name: rule.name, baseAmount: Number(rule.base_amount), destinationState: rule.destination_state },
    });
    return rule;
  });
}

export async function listPricingRules() {
  return withTenantContext(deliveryPlatformContext('delivery.admin.rules'), (dbtx) =>
    dbtx.deliveryPricingRule.findMany({ orderBy: [{ priority: 'asc' }, { id: 'asc' }] }),
  );
}

// ---- Policy ----

export async function getPolicy() {
  return withTenantContext(deliveryPlatformContext('delivery.admin.policy'), async (dbtx) => {
    return dbtx.deliveryPolicy.upsert({ where: { policy_key: 'PLATFORM' }, update: {}, create: { policy_key: 'PLATFORM' } });
  });
}

export async function updatePolicy(
  input: Partial<{
    vendorAcceptDeadlineHours: number;
    vendorDispatchDeadlineHours: number;
    reminderLeadHours: number;
    escalationHours: number;
    autoCancelOnLate: boolean;
    escrowReleaseAfterDeliveryDays: number;
    deliveryOtpRequired: boolean;
    codEnabled: boolean;
    codFeeAmount: number;
    pickupPointsEnabled: boolean;
    pickupCollectionDeadlineDays: number;
    warehouseFulfilmentEnabled: boolean;
    warehouseFeesEnabled: boolean;
    minDeliveryCharge: number;
    freeDeliveryThreshold: number | null;
    maxQuoteAgeMinutes: number;
  }>,
  actor: { userId: number; role: string },
) {
  return withTenantContext(deliveryPlatformContext('delivery.admin.policy.update'), async (dbtx) => {
    const existing = await dbtx.deliveryPolicy.upsert({ where: { policy_key: 'PLATFORM' }, update: {}, create: { policy_key: 'PLATFORM' } });
    if (input.pickupPointsEnabled === true) {
      const verified = await dbtx.pickupLocation.count({ where: { status: 'VERIFIED', is_active: true } });
      if (verified === 0) {
        // Pickup cannot be switched on with nowhere to pick up from.
        throw createError(
          409,
          'NO_VERIFIED_PICKUP_POINTS',
          'Add and verify at least one pickup point before enabling pickup delivery',
        );
      }
    }
    if (input.warehouseFulfilmentEnabled === true) {
      const warehouses = await dbtx.warehouse.count({ where: { is_active: true } });
      if (warehouses === 0) {
        throw createError(409, 'NO_WAREHOUSE', 'No active warehouse exists — warehouse fulfilment cannot be enabled');
      }
    }
    const updated = await dbtx.deliveryPolicy.update({
      where: { id: existing.id },
      data: {
        ...(input.vendorAcceptDeadlineHours != null ? { vendor_accept_deadline_hours: input.vendorAcceptDeadlineHours } : {}),
        ...(input.vendorDispatchDeadlineHours != null ? { vendor_dispatch_deadline_hours: input.vendorDispatchDeadlineHours } : {}),
        ...(input.reminderLeadHours != null ? { reminder_lead_hours: input.reminderLeadHours } : {}),
        ...(input.escalationHours != null ? { escalation_hours: input.escalationHours } : {}),
        ...(input.autoCancelOnLate != null ? { auto_cancel_on_late: input.autoCancelOnLate } : {}),
        ...(input.escrowReleaseAfterDeliveryDays != null ? { escrow_release_after_delivery_days: input.escrowReleaseAfterDeliveryDays } : {}),
        ...(input.deliveryOtpRequired != null ? { delivery_otp_required: input.deliveryOtpRequired } : {}),
        ...(input.codEnabled != null ? { cod_enabled: input.codEnabled } : {}),
        ...(input.codFeeAmount != null ? { cod_fee_amount: input.codFeeAmount } : {}),
        ...(input.pickupPointsEnabled != null ? { pickup_points_enabled: input.pickupPointsEnabled } : {}),
        ...(input.pickupCollectionDeadlineDays != null ? { pickup_collection_deadline_days: input.pickupCollectionDeadlineDays } : {}),
        ...(input.warehouseFulfilmentEnabled != null ? { warehouse_fulfilment_enabled: input.warehouseFulfilmentEnabled } : {}),
        ...(input.warehouseFeesEnabled != null ? { warehouse_fees_enabled: input.warehouseFeesEnabled } : {}),
        ...(input.minDeliveryCharge != null ? { min_delivery_charge: input.minDeliveryCharge } : {}),
        ...(input.freeDeliveryThreshold !== undefined ? { free_delivery_threshold: input.freeDeliveryThreshold } : {}),
        ...(input.maxQuoteAgeMinutes != null ? { max_quote_age_minutes: input.maxQuoteAgeMinutes } : {}),
        updated_by: actor.userId,
      },
    });
    await recordDeliveryAudit(dbtx, {
      actorId: actor.userId,
      actorRole: actor.role,
      action: 'policy.updated',
      entityType: 'delivery_policy',
      entityId: updated.id,
      metadata: input as never,
    });
    return updated;
  });
}

// ---- Provider invoices / reconciliation ----

export async function recordProviderInvoice(
  input: {
    providerId: number;
    invoiceRef: string;
    periodStart?: Date | null;
    periodEnd?: Date | null;
    lines: Array<{ shipmentId?: number | null; amount: number; customerCharge?: number | null }>;
    currency?: string;
    documentUrl?: string | null;
  },
  actor: { userId: number; role: string },
) {
  if (!input.lines.length) throw createError(400, 'INVOICE_LINES_REQUIRED', 'An invoice needs at least one line');
  return withTenantContext(deliveryPlatformContext('delivery.admin.invoice'), async (dbtx) => {
    const provider = await dbtx.deliveryProvider.findUnique({ where: { id: input.providerId } });
    if (!provider) throw createError(404, 'DELIVERY_PROVIDER_NOT_FOUND', 'Delivery provider not found');
    const created = [];
    for (const line of input.lines) {
      if (!Number.isFinite(line.amount) || line.amount < 0) {
        throw createError(400, 'INVALID_INVOICE_LINE', 'Invoice line amounts must be non-negative numbers');
      }
      const customerCharge = line.customerCharge ?? null;
      const variance = customerCharge == null ? null : Math.round((customerCharge - line.amount) * 100) / 100;
      created.push(
        await dbtx.deliveryProviderBilling.create({
          data: withTenantId({
            provider_id: provider.id,
            shipment_id: line.shipmentId ?? null,
            invoice_ref: input.invoiceRef,
            period_start: input.periodStart ?? null,
            period_end: input.periodEnd ?? null,
            amount: line.amount,
            currency: (input.currency ?? 'NGN').toUpperCase(),
            customer_charge: customerCharge,
            variance,
            status: 'ISSUED',
            document_url: input.documentUrl ?? null,
          }),
        }),
      );
      if (line.shipmentId) {
        await dbtx.shipment.updateMany({
          where: { id: line.shipmentId, provider_id: provider.id },
          data: { provider_cost: line.amount },
        });
      }
    }
    await recordDeliveryAudit(dbtx, {
      actorId: actor.userId,
      actorRole: actor.role,
      action: 'provider.invoice.recorded',
      entityType: 'delivery_provider',
      entityId: provider.id,
      metadata: { invoiceRef: input.invoiceRef, lines: created.length },
    });
    return { invoiceRef: input.invoiceRef, lines: created.length, records: created };
  });
}

/** Reconcile an invoice line: match, dispute or settle. */
export async function reconcileBillingRecord(
  input: { billingId: number; status: 'MATCHED' | 'DISPUTED' | 'SETTLED'; note?: string | null },
  actor: { userId: number; role: string },
) {
  return withTenantContext(deliveryPlatformContext('delivery.admin.reconcile'), async (dbtx) => {
    const record = await dbtx.deliveryProviderBilling.findUnique({ where: { id: input.billingId } });
    if (!record) throw createError(404, 'BILLING_RECORD_NOT_FOUND', 'Provider billing record not found');
    const updated = await dbtx.deliveryProviderBilling.update({
      where: { id: input.billingId },
      data: {
        status: input.status,
        dispute_note: input.status === 'DISPUTED' ? (input.note ?? 'Disputed — no note recorded') : record.dispute_note,
        reconciled_by: actor.userId,
        reconciled_at: new Date(),
      },
    });
    await recordDeliveryAudit(dbtx, {
      actorId: actor.userId,
      actorRole: actor.role,
      action: `provider.billing.${input.status.toLowerCase()}`,
      entityType: 'delivery_provider_billing',
      entityId: updated.id,
      metadata: { invoiceRef: updated.invoice_ref, note: input.note ?? null, variance: updated.variance == null ? null : Number(updated.variance) },
    });
    return updated;
  });
}

export async function listBillingRecords(query: { providerId?: number; status?: string } = {}) {
  return withTenantContext(deliveryPlatformContext('delivery.admin.billing'), (dbtx) =>
    dbtx.deliveryProviderBilling.findMany({
      where: { ...(query.providerId ? { provider_id: query.providerId } : {}), ...(query.status ? { status: query.status as never } : {}) },
      orderBy: { created_at: 'desc' },
      take: 200,
      include: { provider: { select: { code: true, name: true } }, shipment: { select: { tracking_number: true } } },
    }),
  );
}

// ---- Operational dashboard ----

export async function deliveryDashboard() {
  return withTenantContext(deliveryPlatformContext('delivery.admin.dashboard'), async (dbtx) => {
    const now = new Date();
    const since24h = new Date(now.getTime() - 86_400_000);
    const [
      shipmentsByStatus,
      delayed,
      openExceptions,
      failedAttempts,
      providers,
      pickupLocations,
      quotesToday,
      recentWebhooks,
      billingOpen,
    ] = await Promise.all([
      dbtx.shipment.groupBy({ by: ['status'], _count: { _all: true } }),
      dbtx.shipment.count({
        where: {
          status: { in: ['AWAITING_VENDOR_ACCEPTANCE', 'PREPARING', 'READY_FOR_DISPATCH', 'AWAITING_COURIER_PICKUP', 'PICKED_UP', 'IN_TRANSIT', 'AT_SORTING_FACILITY', 'OUT_FOR_DELIVERY'] },
          created_at: { lt: new Date(now.getTime() - 5 * 86_400_000) },
        },
      }),
      dbtx.deliveryException.count({ where: { status: { in: ['OPEN', 'INVESTIGATING'] } } }),
      dbtx.shipment.count({ where: { status: 'DELIVERY_ATTEMPT_FAILED' } }),
      dbtx.deliveryProvider.findMany({ select: { code: true, name: true, is_enabled: true, is_sandbox: true, adapter: true } }),
      dbtx.pickupLocation.groupBy({ by: ['status'], _count: { _all: true } }),
      dbtx.deliveryQuote.count({ where: { created_at: { gte: since24h } } }),
      dbtx.deliveryWebhookEvent.groupBy({ by: ['status'], where: { received_at: { gte: since24h } }, _count: { _all: true } }),
      dbtx.deliveryProviderBilling.count({ where: { status: { in: ['ISSUED', 'DISPUTED'] } } }),
    ]);

    const delivered = await dbtx.shipment.findMany({
      where: { delivered_at: { gte: new Date(now.getTime() - 30 * 86_400_000) } },
      select: { created_at: true, delivered_at: true, customer_charge: true, provider_cost: true },
    });
    const avgHours =
      delivered.length === 0
        ? null
        : Math.round(
            (delivered.reduce((sum, s) => sum + ((s.delivered_at!.getTime() - s.created_at.getTime()) / 3600_000), 0) / delivered.length) * 10,
          ) / 10;

    return {
      generatedAt: now.toISOString(),
      shipmentsByStatus: Object.fromEntries(
        shipmentsByStatus.map((row) => [STATUS_LABELS[normalizeStatus(row.status)] ?? row.status, row._count._all]),
      ),
      delayedShipments: delayed,
      openExceptions,
      failedAttempts,
      providers,
      enabledProviders: providers.filter((p) => p.is_enabled).length,
      pickupLocations: Object.fromEntries(pickupLocations.map((row) => [String(row.status), row._count._all])),
      quotesLast24h: quotesToday,
      webhooksLast24h: Object.fromEntries(recentWebhooks.map((row) => [String(row.status), row._count._all])),
      providerInvoicesOpen: billingOpen,
      avgDeliveryHours30d: avgHours,
      shippingRevenue30d: Math.round(delivered.reduce((sum, s) => sum + Number(s.customer_charge ?? 0), 0) * 100) / 100,
      providerCost30d: Math.round(delivered.reduce((sum, s) => sum + Number(s.provider_cost ?? 0), 0) * 100) / 100,
    };
  });
}

/** Admin shipment list (platform-wide). */
export async function listShipmentsAdmin(query: {
  status?: string;
  providerCode?: string;
  orderId?: number;
  page?: number;
  limit?: number;
  exceptionOnly?: boolean;
}) {
  return withTenantContext(deliveryPlatformContext('delivery.admin.shipments'), async (dbtx) => {
    const page = Math.max(1, Number(query.page ?? 1));
    const limit = Math.min(100, Math.max(1, Number(query.limit ?? 25)));
    const where = {
      ...(query.status ? { status: query.status as never } : {}),
      ...(query.providerCode ? { provider_code: query.providerCode } : {}),
      ...(query.orderId ? { order_id: query.orderId } : {}),
      ...(query.exceptionOnly
        ? { OR: [{ status: { in: ['DELIVERY_EXCEPTION', 'DELIVERY_ATTEMPT_FAILED', 'FAILED', 'RETURNING_TO_SENDER'] as never } }, { exceptions: { some: { status: 'OPEN' as never } } }] }
        : {}),
    };
    const [items, total] = await Promise.all([
      dbtx.shipment.findMany({
        where,
        include: {
          order: { select: { order_number: true, customer_id: true, vendor_id: true, status: true, total_amount: true } },
          items: true,
          exceptions: { where: { status: 'OPEN' }, select: { id: true, type: true, reason: true, created_at: true } },
          provider: { select: { code: true, name: true } },
          pickup_location: { select: { code: true, name: true } },
        },
        orderBy: { created_at: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      dbtx.shipment.count({ where }),
    ]);
    return { items, meta: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 } };
  });
}

/** Read the delivery audit trail for one entity (admin investigation). */
export async function listDeliveryAudit(query: { entityType?: string; entityId?: number; limit?: number }) {
  return withTenantContext(deliveryPlatformContext('delivery.admin.audit'), (dbtx) =>
    dbtx.deliveryAuditLog.findMany({
      where: {
        ...(query.entityType ? { entity_type: query.entityType } : {}),
        ...(query.entityId ? { entity_id: query.entityId } : {}),
      },
      orderBy: { created_at: 'desc' },
      take: Math.min(500, Math.max(1, Number(query.limit ?? 100))),
    }),
  );
}
