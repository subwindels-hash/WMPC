// ============================================================
// WMPC Delivery Service — provider registry
//
// Turns a `delivery_providers` row into a callable adapter with an explicit,
// verified capability set:
//
//   effective capability = what the ADAPTER can do
//                        ∩ what the PROVIDER ROW declares for this account
//                        ∩ what this environment is allowed to run
//
// The third term matters: a sandbox provider is refused unless
// ALLOW_SANDBOX_DELIVERY_PROVIDER=true (or NODE_ENV=test), so a staging
// integration cannot be switched on in production by flipping a row.
//
// No provider is seeded by any migration. With an empty registry the platform
// has NO delivery options — which is the honest state until a commercial/API
// agreement exists.
// ============================================================

import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { withFreshTenantContext } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { deliveryPlatformContext } from './context.js';
import { openCredentials, scrubSecrets } from './credentials.js';
import { manualAdapter, MANUAL_ADAPTER_KEY } from './adapters/manual.js';
import { genericHttpAdapter, configuredCapabilities, GENERIC_HTTP_ADAPTER_KEY } from './adapters/genericHttp.js';
import { sandboxAdapter, SANDBOX_ADAPTER_KEY } from './adapters/sandbox.js';
import {
  ProviderOperationUnsupportedError,
  type AdapterCapabilities,
  type AdapterContext,
  type AdapterOperation,
  type DeliveryProviderAdapter,
} from './adapters/types.js';

const prisma = new PrismaClient(prismaClientOptions());

export const ADAPTERS: Record<string, DeliveryProviderAdapter> = {
  [MANUAL_ADAPTER_KEY]: manualAdapter,
  [GENERIC_HTTP_ADAPTER_KEY]: genericHttpAdapter,
  [SANDBOX_ADAPTER_KEY]: sandboxAdapter,
};

export interface ResolvedProvider {
  id: number;
  code: string;
  name: string;
  kind: string;
  adapterKey: string;
  isSandbox: boolean;
  capabilities: AdapterCapabilities;
  adapter: DeliveryProviderAdapter;
  context: AdapterContext;
}

export interface ProviderRowLike {
  id: number;
  code: string;
  name: string;
  kind: string;
  adapter: string;
  is_enabled: boolean;
  is_sandbox: boolean;
  priority: number;
  supports_serviceability: boolean;
  supports_quotation: boolean;
  supports_shipment_create: boolean;
  supports_pickup_request: boolean;
  supports_label: boolean;
  supports_tracking: boolean;
  supports_cancel: boolean;
  supports_webhook: boolean;
  supports_cod: boolean;
  credentials_encrypted: string | null;
  webhook_secret_encrypted?: string | null;
  config: unknown;
}

/** Is this environment permitted to run a sandbox courier? */
export function sandboxEnvAllowed(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.NODE_ENV === 'test') return true;
  return String(env.ALLOW_SANDBOX_DELIVERY_PROVIDER ?? '').toLowerCase() === 'true';
}

/**
 * Effective capabilities for a provider row. Pure (no DB, no env) so the
 * capability matrix is directly testable.
 */
export function effectiveCapabilities(row: ProviderRowLike, adapterKey?: string): AdapterCapabilities {
  const key = adapterKey ?? row.adapter;
  const adapter = ADAPTERS[key];
  const declared = {
    serviceability: row.supports_serviceability,
    quotation: row.supports_quotation,
    shipment_create: row.supports_shipment_create,
    pickup_request: row.supports_pickup_request,
    label: row.supports_label,
    tracking: row.supports_tracking,
    cancel: row.supports_cancel,
    webhook: row.supports_webhook,
    cod: row.supports_cod,
  };
  if (!adapter) {const none = { ...declared };for (const k of Object.keys(none) as AdapterOperation[]) none[k] = false;return none;}
  const base =
    key === GENERIC_HTTP_ADAPTER_KEY
      ? configuredCapabilities((row.config ?? {}) as Parameters<typeof configuredCapabilities>[0])
      : adapter.capabilities();
  const out = {} as AdapterCapabilities;
  for (const op of Object.keys(declared) as AdapterOperation[]) {
    out[op] = Boolean(base[op] && declared[op]);
  }
  return out;
}

/** Throw unless `provider` genuinely supports `operation`. */
export function assertCapability(provider: ResolvedProvider, operation: AdapterOperation): void {
  if (!provider.capabilities[operation]) {
    throw new ProviderOperationUnsupportedError(provider.code, operation);
  }
  if (!provider.adapter[operationToMethod(operation)]) {
    throw new ProviderOperationUnsupportedError(provider.code, operation);
  }
}

function operationToMethod(operation: AdapterOperation): keyof DeliveryProviderAdapter {
  switch (operation) {
    case 'serviceability': return 'checkServiceability';
    case 'quotation': return 'quote';
    case 'shipment_create': return 'createShipment';
    case 'pickup_request': return 'schedulePickup';
    case 'label': return 'getLabel';
    case 'tracking': return 'track';
    case 'cancel': return 'cancel';
    case 'webhook': return 'verifyWebhook';
    case 'cod': return 'capabilities';
  }
}

/**
 * Build the adapter context (decrypts credentials for adapter use only).
 *
 * The webhook signing secret lives in its own sealed column, so it is merged
 * into the credential bundle as `webhookSecret` — that is the single key every
 * adapter's `verifyWebhook` reads. It is never returned by a read API.
 */
export function providerContext(row: ProviderRowLike): AdapterContext {
  const credentials = openCredentials(row.credentials_encrypted);
  const webhookSecret = openCredentials(row.webhook_secret_encrypted ?? null).webhookSecret;
  if (webhookSecret) credentials.webhookSecret = webhookSecret;
  return {
    provider: {
      id: row.id,
      code: row.code,
      name: row.name,
      kind: row.kind,
      adapter: row.adapter,
      isSandbox: row.is_sandbox,
      config: (row.config ?? {}) as Record<string, unknown>,
    },
    credentials,
  };
}

/**
 * Resolve an ENABLED, environment-permitted provider by code or id.
 * Throws 404 (unknown), 409 (disabled) or 409 (sandbox not allowed).
 */
export async function resolveProvider(ref: { code?: string; id?: number }): Promise<ResolvedProvider> {
  const row = await withFreshTenantContext(deliveryPlatformContext('delivery.registry'), (dbtx) =>
    ref.id != null
      ? dbtx.deliveryProvider.findUnique({ where: { id: ref.id } })
      : dbtx.deliveryProvider.findUnique({ where: { code: String(ref.code) } }),
  );
  if (!row) throw createError(404, 'DELIVERY_PROVIDER_NOT_FOUND', 'Delivery provider not found');
  if (!row.is_enabled) {
    throw createError(409, 'DELIVERY_PROVIDER_DISABLED', `Delivery provider ${row.code} is disabled`);
  }
  if (row.is_sandbox && !sandboxEnvAllowed()) {
    throw createError(
      409,
      'DELIVERY_PROVIDER_SANDBOX_NOT_ALLOWED',
      'This sandbox delivery provider is not permitted in this environment',
    );
  }
  const adapter = ADAPTERS[row.adapter];
  if (!adapter) {
    throw createError(
      409,
      'DELIVERY_PROVIDER_ADAPTER_UNKNOWN',
      `No adapter is registered for "${row.adapter}" — configure a supported adapter before enabling this provider`,
    );
  }
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    kind: row.kind,
    adapterKey: row.adapter,
    isSandbox: row.is_sandbox,
    capabilities: effectiveCapabilities(row as ProviderRowLike),
    adapter,
    context: providerContext(row as ProviderRowLike),
  };
}

/** Enabled providers usable in this environment, highest priority first. */
export async function listEnabledProviders(): Promise<ResolvedProvider[]> {
  const rows = await withFreshTenantContext(deliveryPlatformContext('delivery.registry'), (dbtx) =>
    dbtx.deliveryProvider.findMany({ where: { is_enabled: true }, orderBy: [{ priority: 'asc' }, { id: 'asc' }] }),
  );
  const allowed = rows.filter((row) => !row.is_sandbox || sandboxEnvAllowed());
  return allowed
    .filter((row) => Boolean(ADAPTERS[row.adapter]))
    .map((row) => ({
      id: row.id,
      code: row.code,
      name: row.name,
      kind: row.kind,
      adapterKey: row.adapter,
      isSandbox: row.is_sandbox,
      capabilities: effectiveCapabilities(row as ProviderRowLike),
      adapter: ADAPTERS[row.adapter],
      context: providerContext(row as ProviderRowLike),
    }));
}

/**
 * Safe projection of a provider row for admin/API responses.
 * Credentials are represented by their FIELD NAMES only.
 */
export function publicProviderView(row: {
  id: number;
  code: string;
  name: string;
  kind: string;
  adapter: string;
  is_enabled: boolean;
  is_sandbox: boolean;
  priority: number;
  supports_serviceability: boolean;
  supports_quotation: boolean;
  supports_shipment_create: boolean;
  supports_pickup_request: boolean;
  supports_label: boolean;
  supports_tracking: boolean;
  supports_cancel: boolean;
  supports_webhook: boolean;
  supports_cod: boolean;
  credentials_encrypted: string | null;
  credentials_updated_at: Date | null;
  config: unknown;
  commercial_reference: string | null;
  last_verified_at: Date | null;
  created_at: Date;
  updated_at: Date;
}) {
  const capabilities = effectiveCapabilities(row as unknown as ProviderRowLike);
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    kind: row.kind,
    adapter: row.adapter,
    isEnabled: row.is_enabled,
    isSandbox: row.is_sandbox,
    priority: row.priority,
    credentialsConfigured: Boolean(row.credentials_encrypted),
    credentialsUpdatedAt: row.credentials_updated_at,
    config: scrubSecrets(row.config ?? {}),
    commercialReference: row.commercial_reference,
    lastVerifiedAt: row.last_verified_at,
    capabilities,
    // A provider only advertises an operation when it genuinely has it.
    offeredOperations: Object.entries(capabilities)
      .filter(([, enabled]) => enabled)
      .map(([operation]) => operation),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
