/**
 * Session 40 — the ONE status vocabulary for security and payout protection.
 *
 * This file is byte-identical (except for this paragraph) to
 * `frontend/src/lib/securityStatus.ts` and is asserted to stay in sync by
 * backend/tests/payoutProtectionDb.test.ts (AC-11). Both clients map
 * the backend's status codes through this table, so a customer sees the same
 * words on web and mobile (acceptance test AC-11), and no client invents its
 * own wording for money states.
 */

export const SECURITY_STATUS_LABELS = {
  VERIFICATION_REQUIRED: 'Verification Required',
  PENDING_SECURITY_REVIEW: 'Pending Security Review',
  PENDING_REVIEW: 'Pending Review',
  DESTINATION_UNVERIFIED: 'Destination Unverified',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  RESTRICTED: 'Payout Restricted',
  UNVERIFIED: 'Unverified — Payout Restricted',
  VERIFIED: 'Verified',
  RELEASED: 'Released',
  ESCALATED: 'Escalated',
  PENDING_APPROVAL: 'Awaiting Second Approval',
  ACTIVE: 'Active',
  LOCKED: 'Temporarily Locked',
  EXPIRED: 'Expired',
  MISSING: 'Not Issued',
} as const;

export type SecurityStatusKey = keyof typeof SECURITY_STATUS_LABELS;
export type SecurityTone = 'success' | 'warning' | 'danger' | 'info' | 'default';

export function securityStatusLabel(status?: string | null): string {
  if (!status) return 'Unknown';
  return (SECURITY_STATUS_LABELS as Record<string, string>)[status.toUpperCase()] ?? status.replace(/_/g, ' ');
}

export const SECURITY_STATUS_TONES: Record<string, SecurityTone> = {
  VERIFIED: 'success',
  APPROVED: 'success',
  RELEASED: 'success',
  ACTIVE: 'success',
  VERIFICATION_REQUIRED: 'warning',
  PENDING_SECURITY_REVIEW: 'warning',
  PENDING_REVIEW: 'warning',
  PENDING_APPROVAL: 'warning',
  DESTINATION_UNVERIFIED: 'warning',
  UNVERIFIED: 'warning',
  LOCKED: 'warning',
  REJECTED: 'danger',
  RESTRICTED: 'danger',
  ESCALATED: 'danger',
  EXPIRED: 'default',
  MISSING: 'default',
};

export function securityStatusTone(status?: string | null): SecurityTone {
  if (!status) return 'default';
  return SECURITY_STATUS_TONES[status.toUpperCase()] ?? 'default';
}

/** Plain-language explanation. Never promises a provider arrival time. */
export const SECURITY_STATUS_DESCRIPTIONS: Record<string, string> = {
  VERIFICATION_REQUIRED:
    'We need to confirm this payout destination belongs to you before any money can be sent to it.',
  PENDING_SECURITY_REVIEW:
    'A WMPC security reviewer is looking at this. Your funds are reserved and have not been released.',
  PENDING_REVIEW:
    'Your new payout destination is pending security review. It cannot receive payouts until explicitly approved.',
  DESTINATION_UNVERIFIED:
    'Payouts to this destination are blocked until it is verified. Your previous verified destination is unaffected.',
  APPROVED: 'This item has been reviewed and approved.',
  REJECTED: 'This item was rejected. Your funds have not been sent to the rejected destination.',
  RESTRICTED: 'Payouts to this destination are restricted. Contact WMPC support to appeal.',
  VERIFIED: 'This destination is verified and can receive payouts.',
  ACTIVE: 'Active.',
  LOCKED: 'Temporarily locked after too many incorrect attempts.',
  EXPIRED: 'Expired — a new value has been issued automatically.',
  MISSING: 'Not issued yet.',
};

export function securityStatusDescription(status?: string | null): string {
  if (!status) return '';
  return SECURITY_STATUS_DESCRIPTIONS[status.toUpperCase()] ?? '';
}
