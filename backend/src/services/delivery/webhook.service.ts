// ============================================================
// WMPC Delivery Service — provider webhooks
//
// Processing rules:
//   1. The provider is resolved by code from the URL path. An unknown or
//      disabled provider is rejected (404/409) — the endpoint never guesses.
//   2. The RAW request body is signature-verified with the provider's stored
//      secret BEFORE anything is parsed or stored. An invalid signature gets
//      401 and leaves no shipment change.
//   3. Every callback is persisted to `delivery_webhook_events` with a
//      `dedupe_key` (UNIQUE). A repeat delivery of the same event is recorded
//      as DUPLICATE and returns 200 with no side effects — this is what stops
//      a retried webhook from sending the customer a second "delivered" SMS.
//   4. The provider status code is mapped to a WMPC status through the
//      operator-confirmed status map. An UNMAPPED code is recorded as an
//      informational webhook row and changes nothing — WMPC never invents a
//      status from a code it does not understand.
//   5. DELIVERED / COLLECTED require a real provider delivery event; the
//      webhook path applies them with `confirmation.method = COURIER_EVENT`.
// ============================================================

import crypto from 'crypto';
import { PrismaClient, type ShipmentStatus } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { withTenantContext, withTenantId } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { deliveryPlatformContext } from './context.js';
import { recordDeliveryAudit } from './audit.js';
import { resolveProvider } from './registry.js';
import { applyShipmentStatus, notifyForAppliedEvent } from './shipmentLifecycle.service.js';
import { isDelivered, normalizeStatus } from './status.js';
import { mapProviderStatus } from './status.js';

const prisma = new PrismaClient(prismaClientOptions());

export interface WebhookResult {
  outcome: 'PROCESSED' | 'DUPLICATE' | 'IGNORED';
  shipmentId?: number;
  status?: ShipmentStatus | null;
  reason?: string;
}

/** Headers as a lower-cased record (Express gives `req.headers`). */
function headerRecord(headers: Record<string, unknown>): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(headers)) {
    out[key.toLowerCase()] = Array.isArray(value) ? String(value[0]) : value == null ? undefined : String(value);
  }
  return out;
}

/**
 * Handle a provider callback end to end.
 *
 * `rawBody` must be the exact bytes received (the server captures them in the
 * JSON parser's `verify` hook), never a re-serialised object.
 */
export async function handleProviderWebhook(input: {
  providerCode: string;
  rawBody: string;
  headers: Record<string, unknown>;
}): Promise<WebhookResult> {
  const provider = await resolveProvider({ code: input.providerCode });
  if (!provider.capabilities.webhook || !provider.adapter.verifyWebhook) {
    throw createError(409, 'DELIVERY_WEBHOOK_UNSUPPORTED', `${provider.name} does not support webhooks`);
  }

  const headers = headerRecord(input.headers);
  const verification = provider.adapter.verifyWebhook({ rawBody: input.rawBody, headers }, provider.context);

  const parsed = provider.adapter.parseWebhook
    ? provider.adapter.parseWebhook(input.rawBody, provider.context)
    : null;
  const payloadHash = crypto.createHash('sha256').update(input.rawBody).digest('hex');
  // A rejection is stored as evidence but must never occupy the dedupe key of
  // the (possibly retried) legitimate delivery: an unsigned/replayed request
  // could otherwise poison the key and block the real callback forever.
  const dedupeKey = verification.valid
    ? `${provider.code}:${parsed?.eventRef ?? payloadHash}`
    : `${provider.code}:invalid:${payloadHash}`;

  // Persist the callback first: an invalid signature is evidence too, and the
  // UNIQUE dedupe key is what makes retries idempotent at the storage layer.
  const stored = await withTenantContext(deliveryPlatformContext('delivery.webhook.store'), async (dbtx) => {
    const existing = await dbtx.deliveryWebhookEvent.findUnique({ where: { dedupe_key: dedupeKey } });
    if (existing) {
      await dbtx.deliveryWebhookEvent.update({
        where: { id: existing.id },
        data: { status: 'DUPLICATE', signature_valid: verification.valid || existing.signature_valid },
      });
      return { duplicate: true, id: existing.id, shipmentId: existing.shipment_id };
    }
    const shipment = parsed?.trackingRef
      ? await dbtx.shipment.findFirst({
          where: { OR: [{ provider_tracking_ref: parsed.trackingRef }, { tracking_number: parsed.trackingRef }] },
          select: { id: true },
        })
      : null;
    const row = await dbtx.deliveryWebhookEvent.create({
      data: withTenantId({
        provider_id: provider.id,
        shipment_id: shipment?.id ?? null,
        dedupe_key: dedupeKey,
        event_ref: parsed?.eventRef ?? null,
        event_type: parsed?.eventType ?? null,
        status: verification.valid ? 'RECEIVED' : 'REJECTED',
        signature_valid: verification.valid,
        payload: { raw: JSON.parse(safeJson(input.rawBody)) } as never,
        processing_error: verification.valid ? null : verification.reason ?? 'invalid_signature',
      }),
    });
    return { duplicate: false, id: row.id, shipmentId: shipment?.id ?? null };
  });

  if (!verification.valid) {
    throw createError(401, 'DELIVERY_WEBHOOK_SIGNATURE_INVALID', verification.reason ?? 'Invalid webhook signature');
  }
  if (stored.duplicate) {
    return { outcome: 'DUPLICATE', reason: 'event_already_processed' };
  }
  if (!parsed) {
    return { outcome: 'IGNORED', reason: 'adapter_cannot_parse_webhook' };
  }
  if (!stored.shipmentId) {
    await withTenantContext(deliveryPlatformContext('delivery.webhook.unmatched'), (dbtx) =>
      dbtx.deliveryWebhookEvent.update({
        where: { id: stored.id },
        data: { status: 'IGNORED' as never, processing_error: 'no_shipment_matches_tracking_ref' },
      }),
    );
    return { outcome: 'IGNORED', reason: 'no_shipment_matches_tracking_ref' };
  }

  const config = (provider.context.provider.config ?? {}) as { statusMap?: Record<string, string> };
  const mapped = mapProviderStatus(parsed.providerStatus, config.statusMap);
  if (!mapped) {
    await withTenantContext(deliveryPlatformContext('delivery.webhook.unmapped'), (dbtx) =>
      dbtx.deliveryWebhookEvent.update({
        where: { id: stored.id },
        data: {
          status: 'IGNORED' as never,
          processing_error: `unmapped_provider_status:${parsed.providerStatus ?? 'none'}`,
        },
      }),
    );
    // The raw provider status is kept on the shipment for the operator, but
    // WMPC's own status is NOT moved.
    await withTenantContext(deliveryPlatformContext('delivery.webhook.unmapped.note'), (dbtx) =>
      dbtx.shipment.update({
        where: { id: stored.shipmentId! },
        data: { last_provider_status: parsed.providerStatus ?? null, last_provider_sync_at: new Date() },
      }),
    );
    return { outcome: 'IGNORED', reason: 'unmapped_provider_status' };
  }

  try {
    const applied = await withTenantContext(deliveryPlatformContext('delivery.webhook.apply'), (dbtx) =>
      applyShipmentStatus(dbtx, {
        shipmentId: stored.shipmentId!,
        status: mapped,
        source: 'PROVIDER_WEBHOOK',
        providerStatusCode: parsed.providerStatus ?? null,
        providerStatusText: parsed.providerStatusText ?? null,
        description: parsed.providerStatusText ?? null,
        location: parsed.location ?? null,
        occurredAt: parsed.occurredAt,
        dedupeKey: `${provider.code}:${parsed.eventRef}`,
        payload: parsed.raw as never,
        ...(isDelivered(normalizeStatus(mapped))
          ? {
              confirmation: {
                method: 'COURIER_EVENT' as const,
                verifiedBy: null,
                evidence: { provider: provider.code, providerStatus: parsed.providerStatus, eventRef: parsed.eventRef },
              },
            }
          : {}),
      }),
    );
    await withTenantContext(deliveryPlatformContext('delivery.webhook.done'), (dbtx) =>
      dbtx.deliveryWebhookEvent.update({
        where: { id: stored.id },
        data: { status: 'PROCESSED', processed_at: new Date(), processing_error: null },
      }),
    );
    await notifyForAppliedEvent(applied as never, {
      eventKey: `${provider.code}:${parsed.eventRef}`,
      note: parsed.providerStatusText ?? null,
    });
    return { outcome: 'PROCESSED', shipmentId: stored.shipmentId, status: applied.status };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await withTenantContext(deliveryPlatformContext('delivery.webhook.failed'), async (dbtx) => {
      await dbtx.deliveryWebhookEvent.update({
        where: { id: stored.id },
        data: { status: 'FAILED', processing_error: message },
      });
      await recordDeliveryAudit(dbtx, {
        action: 'webhook.apply_failed',
        entityType: 'shipment',
        entityId: stored.shipmentId,
        metadata: { providerCode: provider.code, error: message, providerStatus: parsed.providerStatus ?? null },
      });
    });
    return { outcome: 'IGNORED', shipmentId: stored.shipmentId ?? undefined, reason: message };
  }
}

function safeJson(raw: string): string {
  try {
    JSON.parse(raw);
    return raw;
  } catch {
    return JSON.stringify({ unparsed: raw.slice(0, 4000) });
  }
}

/** Provider webhook health (admin reporting). */
export async function webhookHealth(providerCode?: string) {
  return withTenantContext(deliveryPlatformContext('delivery.webhook.health'), async (dbtx) => {
    const provider = providerCode ? await dbtx.deliveryProvider.findUnique({ where: { code: providerCode } }) : null;
    const since = new Date(Date.now() - 24 * 3600_000);
    const rows = await dbtx.deliveryWebhookEvent.groupBy({
      by: ['status'],
      where: { received_at: { gte: since }, ...(provider ? { provider_id: provider.id } : {}) },
      _count: { _all: true },
    });
    return {
      since: since.toISOString(),
      counts: Object.fromEntries(rows.map((r) => [String(r.status), r._count._all])),
      invalidSignatures: rows.find((r) => String(r.status) === 'REJECTED')?._count._all ?? 0,
    };
  });
}
