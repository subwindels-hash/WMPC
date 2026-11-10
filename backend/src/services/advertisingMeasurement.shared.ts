import { z } from 'zod';

/** Shared consent purpose; it never authorizes marketing messages. */
export const ADVERTISING_MEASUREMENT_CONSENT_TYPE = 'advertising_measurement';
/** Current customer-facing Meta + Google advertising notice. */
export const ADVERTISING_MEASUREMENT_NOTICE_VERSION = 2;
const DEVICE_CONSENT_CLOCK_SKEW_MS = 5 * 60_000;
export const advertisingDeviceConsentSchema = z.object({
  userId: z.number().int().positive(), grantedAt: z.string().datetime(),
  policyVersion: z.number().int().min(1).max(100_000),
}).strict();
export function isValidAdvertisingDeviceConsent(
  value: unknown, userId: number, now = new Date(), requiredVersion = ADVERTISING_MEASUREMENT_NOTICE_VERSION,
): value is { userId: number; grantedAt: string; policyVersion: number } {
  const parsed = advertisingDeviceConsentSchema.safeParse(value);
  if (!parsed.success || parsed.data.userId !== userId || parsed.data.policyVersion < requiredVersion) return false;
  const grantedAt = Date.parse(parsed.data.grantedAt);
  return Number.isFinite(grantedAt) && grantedAt <= now.getTime() + DEVICE_CONSENT_CLOCK_SKEW_MS;
}

export type AdvertisingMeasurementIneligibilityReason =
  | 'INTEGRATION_DISABLED'
  | 'EVENT_DISABLED'
  | 'EVENT_BEFORE_ACTIVATION'
  | 'CONSENT_REQUIRED'
  | 'CONSENT_INVALID'
  | 'CONSENT_VERSION_REQUIRED'
  | 'EVENT_BEFORE_CONSENT';

/**
 * Shared fail-closed account-consent and activation gate. Browser-local device
 * consent is checked separately by the authenticated browser claim path.
 */
export function advertisingMeasurementEligibility(input: {
  integrationActive: boolean;
  eventEnabled: boolean;
  activatedAt: string | null;
  occurredAt: Date;
  consent: { valid: boolean; version: number; grantedAt: Date } | null;
}): { eligible: true } | { eligible: false; reason: AdvertisingMeasurementIneligibilityReason } {
  if (!input.integrationActive) return { eligible: false, reason: 'INTEGRATION_DISABLED' };
  if (!input.eventEnabled) return { eligible: false, reason: 'EVENT_DISABLED' };
  const activatedAt = input.activatedAt ? Date.parse(input.activatedAt) : Number.NaN;
  const occurredAt = input.occurredAt.getTime();
  if (!Number.isFinite(activatedAt) || !Number.isFinite(occurredAt) || occurredAt < activatedAt) {
    return { eligible: false, reason: 'EVENT_BEFORE_ACTIVATION' };
  }
  if (!input.consent) return { eligible: false, reason: 'CONSENT_REQUIRED' };
  if (!input.consent.valid) return { eligible: false, reason: 'CONSENT_INVALID' };
  if (input.consent.version < ADVERTISING_MEASUREMENT_NOTICE_VERSION) {
    return { eligible: false, reason: 'CONSENT_VERSION_REQUIRED' };
  }
  const grantedAt = input.consent.grantedAt.getTime();
  if (!Number.isFinite(grantedAt) || occurredAt < grantedAt) {
    return { eligible: false, reason: 'EVENT_BEFORE_CONSENT' };
  }
  return { eligible: true };
}

export const VERIFIED_PAID_ORDER_STATUSES = ['PAID', 'PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'COMPLETED'] as const;
export const NON_BLOCKING_REFUND_STATUSES = ['REJECTED'] as const;
/** Payment facts shared by advertising integrations, never client supplied. */
export function isVerifiedPaidOrder(order: {
  status: string; paid_at: Date | null; is_demo: boolean;
  cancelled_at?: Date | null; refunds?: Array<{ status: string }> | null;
}): boolean {
  return order.paid_at instanceof Date && Number.isFinite(order.paid_at.getTime())
    && (VERIFIED_PAID_ORDER_STATUSES as readonly string[]).includes(order.status)
    && order.is_demo !== true && order.cancelled_at == null
    && !(order.refunds ?? []).some((refund) => !(NON_BLOCKING_REFUND_STATUSES as readonly string[]).includes(refund.status));
}
