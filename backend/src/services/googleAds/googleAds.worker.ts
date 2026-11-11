import { Prisma } from '@prisma/client';
import { withFreshTenantContext } from '../../config/database.js';
import { getGoogleAdsSettings, isGoogleAdsActive, type GoogleAdsEventKey } from './googleAds.settings.js';
import { reconcileGoogleAdsConversions } from './googleAds.conversions.js';
import { GoogleAdsApiError, getGoogleAdsConnectionStatus, uploadGoogleAdsClickConversion } from './googleAds.oauth.js';
import { consentValid } from '../consentPrivacy.service.js';
import { ADVERTISING_MEASUREMENT_CONSENT_TYPE, advertisingMeasurementEligibility } from '../advertisingMeasurement.shared.js';

export const GOOGLE_ADS_MAX_DELIVERY_ATTEMPTS = 8;
export function googleAdsRetryDelayMs(attempt: number, retryAfterSeconds?: number): number {
  if (Number.isFinite(retryAfterSeconds)) return Math.min(6 * 60 * 60_000, Math.max(1, retryAfterSeconds!) * 1000);
  return Math.min(6 * 60 * 60_000, 30_000 * 2 ** Math.max(0, Math.min(10, attempt - 1)));
}
function workerContext() {
  return { tenantId: null, userId: null, platformRole: 'SUPER_ADMIN' as const, tenantRole: null, serviceIdentity: 'googleAds.delivery', requestId: undefined };
}
interface EventRow {
  id: number; user_id: number | null; event_key: string; transaction_id: string; occurred_at: Date;
  status: string; delivery_attempts: number; payload: Prisma.JsonValue;
}

export async function deliverGoogleAdsEvent(eventId: number): Promise<'delivered' | 'retry' | 'dead_letter' | 'deferred' | 'suppressed'> {
  const settings = await getGoogleAdsSettings();
  if (settings.testMode) return 'deferred';
  const claimed = await withFreshTenantContext(workerContext(), async (tx) => {
    const now = new Date();
    const event = await tx.googleAdsEvent.findFirst({ where: {
      id: eventId,
      OR: [{ status: { in: ['PENDING', 'RETRY'] }, next_attempt_at: { lte: now } }, { status: 'PROCESSING', processing_until: { lt: now } }],
    } });
    if (!event) return null;
    const eventSetting = settings.events[event.event_key as GoogleAdsEventKey];
    const consent = event.user_id === null ? null : await tx.consentRecord.findFirst({
      where: { user_id: event.user_id, consent_type: ADVERTISING_MEASUREMENT_CONSENT_TYPE },
    });
    const eligibility = advertisingMeasurementEligibility({
      integrationActive: isGoogleAdsActive(settings),
      eventEnabled: eventSetting?.enabled === true,
      activatedAt: eventSetting?.activatedAt ?? null,
      occurredAt: event.occurred_at,
      consent: consent ? { valid: consentValid(consent, now), version: consent.version, grantedAt: consent.granted_at } : null,
    });
    if (!eligibility.eligible) {
      const suppressed = await tx.googleAdsEvent.updateMany({
        where: { id: event.id, status: event.status, delivery_attempts: event.delivery_attempts },
        data: {
          status: 'SUPPRESSED', processing_until: null,
          last_error_code: eligibility.reason, last_error_message: 'Advertising measurement is not currently eligible for delivery.',
        },
      });
      return suppressed.count === 1 ? { outcome: 'suppressed' as const } : null;
    }
    const update = await tx.googleAdsEvent.updateMany({
      where: { id: event.id, status: event.status, delivery_attempts: event.delivery_attempts },
      data: { status: 'PROCESSING', processing_until: new Date(Date.now() + 2 * 60_000), delivery_attempts: { increment: 1 } },
    });
    return update.count === 1 ? { event: { ...event, delivery_attempts: event.delivery_attempts + 1 } as EventRow } : null;
  });
  if (!claimed) return 'deferred';
  if ('outcome' in claimed) return 'suppressed';
  const event = claimed.event;
  const eventSetting = settings.events[event.event_key as GoogleAdsEventKey];
  const payload = event.payload && typeof event.payload === 'object' && !Array.isArray(event.payload) ? event.payload as Record<string, unknown> : {};
  const attribution = payload.attribution && typeof payload.attribution === 'object' ? payload.attribution as { gclid?: string; gbraid?: string; wbraid?: string } : {};
  try {
    if (!eventSetting?.conversionActionResource) throw new GoogleAdsApiError(422, 'CONVERSION_ACTION_REQUIRED', 'Configure the API conversion action resource for this event.');
    if (!attribution.gclid && !attribution.gbraid && !attribution.wbraid) throw new GoogleAdsApiError(422, 'CLICK_ID_REQUIRED', 'Server upload requires Google click attribution.');
    if (typeof payload.value !== 'number' || typeof payload.currency !== 'string') throw new GoogleAdsApiError(422, 'CONVERSION_VALUE_INVALID', 'Verified conversion has no valid value or currency.');
    const response = await uploadGoogleAdsClickConversion({
      customerId: settings.accountCustomerId, conversionActionResource: eventSetting.conversionActionResource,
      transactionId: event.transaction_id, occurredAt: event.occurred_at, value: payload.value,
      currency: payload.currency, attribution,
    }) as { partialFailureError?: { code?: number } };
    if (response?.partialFailureError) throw new GoogleAdsApiError(422, 'GOOGLE_ADS_CONVERSION_REJECTED', 'Google rejected the click conversion. Check its conversion action and attribution.');
    await withFreshTenantContext(workerContext(), async (tx) => {
      await tx.googleAdsEvent.updateMany({ where: { id: event.id, status: 'PROCESSING' }, data: {
        status: 'DELIVERED', delivered_at: new Date(), processing_until: null, last_error_code: null, last_error_message: null,
      } });
    });
    return 'delivered';
  } catch (error) {
    const apiError = error instanceof GoogleAdsApiError ? error : new GoogleAdsApiError(500, 'GOOGLE_ADS_DELIVERY_ERROR', 'Conversion delivery failed.', true);
    const dead = event.delivery_attempts >= GOOGLE_ADS_MAX_DELIVERY_ATTEMPTS || (!apiError.retryable && apiError.status !== 401 && apiError.status !== 403);
    const retryAfter = (apiError as GoogleAdsApiError & { retryAfter?: number }).retryAfter;
    await withFreshTenantContext(workerContext(), async (tx) => {
      await tx.googleAdsEvent.updateMany({ where: { id: event.id, status: 'PROCESSING' }, data: {
        status: dead ? 'DEAD_LETTER' : 'RETRY', processing_until: null,
        next_attempt_at: new Date(Date.now() + googleAdsRetryDelayMs(event.delivery_attempts, retryAfter)),
        last_error_code: apiError.code.slice(0, 80), last_error_message: apiError.message.slice(0, 240),
      } });
    });
    return dead ? 'dead_letter' : 'retry';
  }
}

export async function processGoogleAdsOutbox(limit = 25) {
  const connection = await getGoogleAdsConnectionStatus();
  if (!connection.connected) return { processed: 0, delivered: 0, deferred: true };
  const due = await withFreshTenantContext(workerContext(), async (tx) => tx.googleAdsEvent.findMany({
    where: { OR: [{ status: { in: ['PENDING', 'RETRY'] }, next_attempt_at: { lte: new Date() } }, { status: 'PROCESSING', processing_until: { lt: new Date() } }] },
    orderBy: { next_attempt_at: 'asc' }, take: Math.max(1, Math.min(100, limit)), select: { id: true },
  }));
  let delivered = 0;
  for (const event of due) if (await deliverGoogleAdsEvent(event.id) === 'delivered') delivered += 1;
  return { processed: due.length, delivered, deferred: false };
}

let timer: ReturnType<typeof setInterval> | null = null;
let running = false;
export async function runGoogleAdsMaintenance(): Promise<void> {
  if (running) return;
  running = true;
  try {
    await reconcileGoogleAdsConversions();
    await processGoogleAdsOutbox();
  } catch (error) {
    // Only bounded, sanitized messages. No OAuth responses, payloads or PII.
    console.error('[google-ads] maintenance failed:', (error as Error).message.slice(0, 160));
  } finally { running = false; }
}
export function startGoogleAdsWorker(): void {
  if (timer) return;
  const initial = setTimeout(() => { void runGoogleAdsMaintenance(); }, 15_000); initial.unref();
  timer = setInterval(() => { void runGoogleAdsMaintenance(); }, 60_000); timer.unref();
}
export function stopGoogleAdsWorker(): void { if (timer) clearInterval(timer); timer = null; }
