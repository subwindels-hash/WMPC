import { z } from 'zod';

// One strict contract for the database probe and the offline reviewer. A new
// metric must be classified here before it can appear in staging evidence.
const count = z.int().nonnegative();
const metrics = z.strictObject({
  tenantId: z.int().positive().max(2147483647),
  units: count,
  paidOrderGaps: count,
  oldestGapSeconds: count,
  ownershipGaps: count,
  organizationAccessHolds: count,
  duplicateOrdinals: count,
  invalidRights: count,
  overCap: count,
  activeDisputeHolds: count,
  disputeReviewsDue: count,
  pendingCancellations: count,
  refundReviewUnits: count,
  failedNotices: count,
  dueNotices: count,
  oldestDueSeconds: count,
  expiredNoticeLeases: count,
  dueHooks: count,
  expiredHookLeases: count,
  oldestHookSeconds: count,
  deadHooks: count,
  dueSupportCycles: count,
  oldestSupportSeconds: count,
  supportReviews: count,
  downloadStarts15m: count,
  grantConflicts15m: count,
  deliveryBusy15m: count,
  fileUnavailable15m: count,
});

// Keep preflight, offline review and incident routing on the same thresholds.
export const signals = [
  'probe',
  'integrity',
  'issuance',
  'refunds',
  'notices',
  'hooks',
  'support',
  'delivery',
] as const;
export type Signal = (typeof signals)[number];
export type Severity = 'warning' | 'critical';
export function findings(m: z.infer<typeof metrics>) {
  const issues = new Map<Signal, Severity>();
  // Inconsistent counters cannot demonstrate recovery of any other signal.
  if (
    m.organizationAccessHolds > m.units ||
    m.disputeReviewsDue > m.activeDisputeHolds ||
    m.expiredNoticeLeases > m.dueNotices ||
    m.expiredHookLeases > m.dueHooks ||
    (!m.dueHooks && m.oldestHookSeconds) ||
    (!m.dueSupportCycles && m.oldestSupportSeconds) ||
    (!m.dueNotices && m.oldestDueSeconds) ||
    (!m.paidOrderGaps && m.oldestGapSeconds)
  )
    issues.set('probe', 'critical');
  if (m.ownershipGaps || m.duplicateOrdinals || m.invalidRights || m.overCap) issues.set('integrity', 'critical');
  if (m.paidOrderGaps) issues.set('issuance', m.oldestGapSeconds > 300 ? 'critical' : 'warning');
  if (m.pendingCancellations || m.refundReviewUnits) issues.set('refunds', 'warning');
  if (m.failedNotices || m.oldestDueSeconds > 300) issues.set('notices', 'warning');
  if (m.deadHooks || m.oldestHookSeconds > 300) issues.set('hooks', 'warning');
  if (m.oldestSupportSeconds > 300) issues.set('support', 'warning');
  if (m.deliveryBusy15m || m.fileUnavailable15m) issues.set('delivery', 'warning');
  return issues;
}

function healthy(m: z.infer<typeof metrics>) {
  return findings(m).size === 0;
}

export function healthSnapshot(input: unknown) {
  const counts = metrics.parse(input);
  return { ok: healthy(counts), ...counts };
}

// An empty tenant can be healthy but cannot demonstrate a staging canary.
export const healthEvidence = metrics.extend({ ok: z.literal(true), units: z.int().positive() }).refine(healthy);
