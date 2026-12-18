'use client';

// ============================================================
// Session 40 — Security & Payout Review Center (shared by the Admin and Super
// Admin dashboards).
//
// Everything rendered here comes from `/api/v1/security-review`, which is
// capability-gated on the server. This component only hides actions the
// CURRENT role cannot perform — the backend decision is what actually counts,
// and every denial is audited.
//
// Customer data shown here is masked: no full account numbers, no PINs, no
// passwords, ever.
// ============================================================

import { useCallback, useEffect, useMemo, useState } from 'react';
import Badge from '@/components/ui/Badge';
import Card from '@/components/ui/Card';
import api from '@/lib/api';
import {
  securityStatusDescription,
  securityStatusLabel,
  securityStatusTone,
} from '@/lib/securityStatus';

const errorMessage = (error: unknown) => {
  const e = error as { response?: { data?: { error?: { message?: string } } } };
  return e?.response?.data?.error?.message ?? 'Request failed. Please retry.';
};

type Tone = 'success' | 'warning' | 'danger' | 'info' | 'default';
const badgeVariant = (tone: Tone): 'success' | 'warning' | 'danger' | 'info' | 'default' =>
  tone === 'default' ? 'default' : tone;

interface Person { customerId?: string | null; username?: string | null }

interface DestinationChange {
  changeUid: string;
  caseRef: string;
  customer: Person;
  accountType: string;
  changeType: string;
  status: string;
  riskLevel: string;
  riskFlags: string[];
  requiresSecondApproval: boolean;
  identityVerified: boolean;
  ownershipVerified: boolean;
  previousDestination: { bankName: string | null; maskedAccount: string } | null;
  newDestination: { bankName: string; maskedAccount: string; accountName: string | null };
  createdAt: string;
}

interface HoldRow {
  holdUid: string;
  caseRef: string;
  subjectType: string;
  subjectId: number;
  reasonCode: string;
  status: string;
  riskLevel: string;
  amountNgn?: string | null;
  customer?: Person;
  createdAt: string;
}

interface VerificationCase {
  challengeUid: string;
  caseRef: string;
  customer?: Person;
  channel: string;
  destinationMasked: string | null;
  status: string;
  attempts: number;
  maxAttempts: number;
  expiresAt: string;
  createdAt: string;
}

interface SupportSessionRow {
  sessionUid: string;
  adminId: number;
  targetUserId: number;
  caseRef: string;
  status: string;
  scope: string[];
  expiresAt: string;
  approvedBy?: number | null;
  admin?: Person;
  target?: Person;
}

interface AuditRow {
  eventUid: string;
  occurredAt: string;
  actorType: string;
  actorId: number | null;
  actorRole: string | null;
  action: string;
  outcome: string | null;
  reason: string | null;
  caseRef: string | null;
  customerId?: string | null;
  username?: string | null;
}

interface AlertRow {
  id: number;
  severity: string;
  domain: string;
  title: string;
  description: string;
  createdAt: string;
}

interface ReviewCenterPayload {
  generatedAt: string;
  counts: Record<string, number>;
  payoutDestinationChanges: DestinationChange[];
  paymentHolds: HoldRow[];
  withdrawalsPendingReview: Array<{ withdrawalUid: string; amountNgn: string; reviewStatus: string; providerStatus: string; customer: Person }>;
  suspiciousActivity: Array<{ eventUid: string; occurredAt: string; action: string; outcome: string | null; reason: string | null; customer?: Person }>;
  supportSessions: SupportSessionRow[];
  verificationCases: VerificationCase[];
  alerts: AlertRow[];
  auditTrail: AuditRow[];
}

interface Props {
  /** Capabilities are DISPLAY hints only; the API enforces them. */
  canDecide: boolean;
  canStartSupportSession: boolean;
}

const EMPTY_FILTERS = { customerId: '', username: '', riskLevel: '', payoutStatus: '', caseStatus: '', from: '', to: '' };

export default function SecurityReviewCenter({ canDecide, canStartSupportSession }: Props) {
  const [data, setData] = useState<ReviewCenterPayload | null>(null);
  const [filters, setFilters] = useState({ ...EMPTY_FILTERS });
  const [tab, setTab] = useState<'overview' | 'destinations' | 'holds' | 'support' | 'audit' | 'pin'>('overview');
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [decision, setDecision] = useState<{ kind: 'destination' | 'hold'; id: string; choice: 'APPROVE' | 'REJECT' | 'ESCALATE' } | null>(null);
  const [decisionReason, setDecisionReason] = useState('');
  const [secondApproverId, setSecondApproverId] = useState('');

  const [lookup, setLookup] = useState({ customerId: '', username: '', caseRef: '' });
  const [challenge, setChallenge] = useState<VerificationCase | null>(null);
  const [challengeCode, setChallengeCode] = useState('');
  const [sessionForm, setSessionForm] = useState({ reason: '', scope: 'PROFILE,ORDERS,TRANSACTIONS', durationMinutes: '15' });
  const [sessionToken, setSessionToken] = useState('');

  // ---- Administrator PIN Verification state (verification-only) -----------
  const [pinForm, setPinForm] = useState({ customerId: '', username: '', reason: '', caseRef: '', candidatePin: '', approvedBy: '' });
  const [adminPassword, setAdminPassword] = useState('');
  const [pinStatus, setPinStatus] = useState<Record<string, unknown> | null>(null);
  const [pinVerifyResult, setPinVerifyResult] = useState<{ verified: boolean; status: string; display?: string } | null>(null);
  const [pinChallenge, setPinChallenge] = useState<VerificationCase | null>(null);
  const [pinChallengeCode, setPinChallengeCode] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const params = Object.fromEntries(Object.entries(filters).filter(([, v]) => v));
      const response = await api.get('/security-review', { params });
      setData(response.data?.data ?? null);
    } catch (e) { setError(errorMessage(e)); }
  }, [filters]);

  useEffect(() => { void load(); }, [load]);

  const run = async (action: () => Promise<unknown>, successText: string) => {
    setBusy(true); setError(''); setStatus('');
    try { await action(); setStatus(successText); await load(); }
    catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  };

  const submitDecision = async () => {
    if (!decision) return;
    const path = decision.kind === 'destination'
      ? `/security-review/destinations/${decision.id}/decision`
      : `/security-review/holds/${decision.id}/decision`;
    await run(
      () => api.post(path, {
        decision: decision.choice,
        reason: decisionReason,
        secondApproverId: secondApproverId ? Number(secondApproverId) : undefined,
      }),
      `Decision recorded: ${securityStatusLabel(decision.choice === 'APPROVE' ? 'APPROVED' : decision.choice === 'REJECT' ? 'REJECTED' : 'ESCALATED')}.`,
    );
    setDecision(null);
    setDecisionReason('');
    setSecondApproverId('');
  };

  const createChallenge = async () => {
    await run(async () => {
      const response = await api.post('/security-review/support/challenges', {
        customerId: lookup.customerId || undefined,
        username: lookup.username || undefined,
        caseRef: lookup.caseRef,
        channel: 'EMAIL',
      });
      setChallenge(response.data?.data ?? null);
    }, 'One-time verification code sent to the customer’s verified channel. Ask the customer to read it back — staff never see it.');
  };

  const verifyChallenge = async () => {
    if (!challenge) return;
    await run(
      () => api.post(`/security-review/support/challenges/${challenge.challengeUid}/verify`, { code: challengeCode }),
      'Customer identity verified for this case.',
    );
  };

  const startSession = async () => {
    await run(async () => {
      const response = await api.post('/security-review/support/sessions', {
        customerId: lookup.customerId || undefined,
        username: lookup.username || undefined,
        caseRef: lookup.caseRef,
        reason: sessionForm.reason,
        scope: sessionForm.scope.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean),
        durationMinutes: Number(sessionForm.durationMinutes) || 15,
      });
      setSessionToken(response.data?.data?.token ?? '');
    }, 'Administrative session opened. It is time-limited, fully audited, and cannot change credentials, payout destinations or move money.');
  };

  const endSession = async (sessionUid: string) => {
    await run(
      () => api.post(`/security-review/support/sessions/${sessionUid}/end`, { reason: 'Closed after support case completed' }),
      'Session ended.',
    );
  };

  // ---- PIN verification helpers (never reveal the PIN) ---------------
  const obtainAdminStepUp = async (): Promise<string> => {
    if (!adminPassword) throw new Error('Administrator re-authentication required: enter your password for this case.');
    const resp = await api.post('/account-security/step-up', { password: adminPassword, purpose: 'ADMIN_PIN_VERIFY' });
    return resp.data?.data?.token as string;
  };

  const checkPinStatus = async () => {
    await run(async () => {
      const token = await obtainAdminStepUp();
      const resp = await api.post('/security-review/pin/status', {
        customerId: pinForm.customerId || undefined,
        username: pinForm.username || undefined,
        reason: pinForm.reason,
        caseRef: pinForm.caseRef,
      }, { headers: { 'x-step-up-token': token } });
      setPinStatus(resp.data?.data ?? null);
      setPinVerifyResult(null);
      setAdminPassword('');
    }, 'PIN status retrieved — no secret exposed.');
  };

  const verifyPin = async () => {
    await run(async () => {
      const token = await obtainAdminStepUp();
      const resp = await api.post('/security-review/pin/verify', {
        customerId: pinForm.customerId || undefined,
        username: pinForm.username || undefined,
        candidatePin: pinForm.candidatePin,
        reason: pinForm.reason,
        caseRef: pinForm.caseRef,
        approvedBy: pinForm.approvedBy ? Number(pinForm.approvedBy) : undefined,
      }, { headers: { 'x-step-up-token': token } });
      setPinVerifyResult(resp.data?.data ?? null);
      setAdminPassword('');
    }, 'Verification recorded — PIN never revealed.');
  };

  const createPinChallenge = async () => {
    await run(async () => {
      const resp = await api.post('/security-review/pin/challenge', {
        customerId: pinForm.customerId || undefined,
        username: pinForm.username || undefined,
        caseRef: pinForm.caseRef,
        channel: 'EMAIL',
      });
      setPinChallenge(resp.data?.data ?? null);
    }, 'One-time challenge sent to customer’s verified channel for this case — prefer this when displaying the PIN is unnecessary.');
  };

  const verifyPinChallenge = async () => {
    if (!pinChallenge) return;
    await run(
      () => api.post(`/security-review/pin/challenge/${pinChallenge.challengeUid}/verify`, { code: pinChallengeCode }),
      'Challenge verified — customer identity confirmed without revealing PIN.',
    );
  };

  const counts = useMemo(() => data?.counts ?? {}, [data]);

  const countCards = [
    ['destinationChangesAwaitingVerification', 'Destination changes awaiting customer verification'],
    ['destinationChangesPendingReview', 'Destination changes pending review'],
    ['holdsPendingReview', 'Payment holds pending review'],
    ['withdrawalsPendingReview', 'Withdrawals pending risk review'],
    ['activeSupportSessions', 'Active administrative sessions'],
    ['accountsMissingCustomerId', 'Accounts missing a Customer ID'],
    ['expiredSecurityPins', 'Security PINs due for rotation'],
    ['lockedSecurityPins', 'Locked Security PINs'],
  ] as const;

  return (
    <div className="space-y-6">
      <Card title="Security & Payout Review Center" subtitle="Payout destination changes, security holds, suspicious access, verification cases, support sessions and the immutable audit trail.">
        {error && <div className="mb-3 rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
        {status && <div className="mb-3 rounded border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">{status}</div>}

        <div className="grid gap-2 md:grid-cols-4">
          <input className="rounded border px-3 py-2 text-sm" placeholder="Customer ID (6 digits)" value={filters.customerId} onChange={(e) => setFilters({ ...filters, customerId: e.target.value })} />
          <input className="rounded border px-3 py-2 text-sm" placeholder="Username" value={filters.username} onChange={(e) => setFilters({ ...filters, username: e.target.value })} />
          <select className="rounded border px-3 py-2 text-sm" value={filters.riskLevel} onChange={(e) => setFilters({ ...filters, riskLevel: e.target.value })}>
            <option value="">All risk levels</option>
            <option value="LOW">Low</option>
            <option value="MEDIUM">Medium</option>
            <option value="HIGH">High</option>
          </select>
          <select className="rounded border px-3 py-2 text-sm" value={filters.payoutStatus} onChange={(e) => setFilters({ ...filters, payoutStatus: e.target.value })}>
            <option value="">All payout statuses</option>
            <option value="VERIFIED">Verified</option>
            <option value="VERIFICATION_REQUIRED">Verification Required</option>
            <option value="PENDING_SECURITY_REVIEW">Pending Security Review</option>
            <option value="PENDING_REVIEW">Pending Review</option>
            <option value="RESTRICTED">Payout Restricted</option>
          </select>
          <select className="rounded border px-3 py-2 text-sm" value={filters.caseStatus} onChange={(e) => setFilters({ ...filters, caseStatus: e.target.value })}>
            <option value="">All case statuses</option>
            <option value="VERIFICATION_REQUIRED">Verification Required</option>
            <option value="PENDING_SECURITY_REVIEW">Pending Security Review</option>
            <option value="PENDING_REVIEW">Pending Review</option>
            <option value="ESCALATED">Escalated</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
          </select>
          <input type="date" className="rounded border px-3 py-2 text-sm" value={filters.from} onChange={(e) => setFilters({ ...filters, from: e.target.value })} />
          <input type="date" className="rounded border px-3 py-2 text-sm" value={filters.to} onChange={(e) => setFilters({ ...filters, to: e.target.value })} />
          <div className="flex gap-2">
            <button className="rounded bg-neutral-900 px-3 py-2 text-sm text-white" onClick={() => void load()} disabled={busy}>Apply</button>
            <button className="rounded border px-3 py-2 text-sm" onClick={() => setFilters({ ...EMPTY_FILTERS })} disabled={busy}>Reset</button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {(['overview', 'destinations', 'holds', 'support', 'pin', 'audit'] as const).map((key) => (
            <button key={key} onClick={() => setTab(key)} className={`rounded-full px-3 py-1 text-sm ${tab === key ? 'bg-neutral-900 text-white' : 'border'}`}>
              {key === 'overview' ? 'Overview' : key === 'destinations' ? 'Destination changes' : key === 'holds' ? 'Holds & withdrawals' : key === 'support' ? 'Support access' : key === 'pin' ? 'PIN verification' : 'Audit trail'}
            </button>
          ))}
        </div>
      </Card>

      {tab === 'overview' && (
        <div className="grid gap-3 md:grid-cols-4">
          {countCards.map(([key, label]) => (
            <Card key={key}>
              <p className="text-2xl font-semibold">{counts[key] ?? 0}</p>
              <p className="mt-1 text-xs text-neutral-600">{label}</p>
            </Card>
          ))}
          <Card className="md:col-span-4" title="Real-time security alerts">
            {(data?.alerts ?? []).length === 0 && <p className="text-sm text-neutral-500">No alerts.</p>}
            <ul className="space-y-2">
              {(data?.alerts ?? []).slice(0, 10).map((alert) => (
                <li key={alert.id} className="flex items-start justify-between gap-3 border-b pb-2 text-sm last:border-0">
                  <div>
                    <p className="font-medium">{alert.title}</p>
                    <p className="text-neutral-600">{alert.description}</p>
                  </div>
                  <Badge variant={alert.severity === 'CRITICAL' || alert.severity === 'HIGH' ? 'danger' : 'warning'}>{alert.severity}</Badge>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}

      {tab === 'destinations' && (
        <Card title="Payout destination changes" subtitle="A change stays Unverified — Payout Restricted until identity, ownership and an authorised review are all on record.">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase text-neutral-500">
                  <th className="py-2">Customer</th><th>Case</th><th>From → To</th><th>Risk</th><th>Evidence</th><th>Status</th><th>Action</th>
                </tr>
              </thead>
              <tbody>
                {(data?.payoutDestinationChanges ?? []).map((change) => (
                  <tr key={change.changeUid} className="border-t">
                    <td className="py-2">
                      <p className="font-medium">{change.customer?.username ?? '—'}</p>
                      <p className="text-xs text-neutral-500">{change.customer?.customerId ?? '—'} · {change.accountType}</p>
                    </td>
                    <td className="font-mono text-xs">{change.caseRef}</td>
                    <td className="text-xs">
                      <p>{change.previousDestination ? `${change.previousDestination.bankName ?? ''} ${change.previousDestination.maskedAccount}` : 'First destination'}</p>
                      <p className="text-neutral-500">→ {change.newDestination.bankName} {change.newDestination.maskedAccount}</p>
                    </td>
                    <td><Badge variant={change.riskLevel === 'HIGH' ? 'danger' : change.riskLevel === 'MEDIUM' ? 'warning' : 'success'}>{change.riskLevel}</Badge></td>
                    <td className="text-xs">
                      <p>{change.identityVerified ? 'identity ✓' : 'identity ✗'}</p>
                      <p>{change.ownershipVerified ? 'ownership ✓' : 'ownership ✗'}</p>
                      {change.requiresSecondApproval && <p className="text-amber-700">second approval required</p>}
                    </td>
                    <td><Badge variant={badgeVariant(securityStatusTone(change.status))}>{securityStatusLabel(change.status)}</Badge></td>
                    <td>
                      {canDecide && ['VERIFICATION_REQUIRED', 'PENDING_SECURITY_REVIEW', 'PENDING_REVIEW', 'ESCALATED'].includes(change.status) ? (
                        <div className="flex gap-1">
                          <button className="rounded bg-green-700 px-2 py-1 text-xs text-white" onClick={() => setDecision({ kind: 'destination', id: change.changeUid, choice: 'APPROVE' })}>Approve</button>
                          <button className="rounded bg-red-700 px-2 py-1 text-xs text-white" onClick={() => setDecision({ kind: 'destination', id: change.changeUid, choice: 'REJECT' })}>Reject</button>
                          <button className="rounded border px-2 py-1 text-xs" onClick={() => setDecision({ kind: 'destination', id: change.changeUid, choice: 'ESCALATE' })}>Escalate</button>
                        </div>
                      ) : (
                        <span className="text-xs text-neutral-500">{canDecide ? 'No action' : 'Oversight only'}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {decision && decision.kind === 'destination' && (
            <div className="mt-4 rounded border bg-neutral-50 p-3">
              <p className="text-sm font-medium">Record decision: {securityStatusLabel(decision.choice === 'APPROVE' ? 'APPROVED' : decision.choice === 'REJECT' ? 'REJECTED' : 'ESCALATED')}</p>
              <p className="mb-2 text-xs text-neutral-600">{securityStatusDescription(decision.choice === 'APPROVE' ? 'APPROVED' : decision.choice === 'REJECT' ? 'REJECTED' : 'ESCALATED')}</p>
              <textarea className="w-full rounded border p-2 text-sm" rows={2} placeholder="Documented reason (at least 10 characters)" value={decisionReason} onChange={(e) => setDecisionReason(e.target.value)} />
              <div className="mt-2 flex gap-2">
                <input className="w-48 rounded border px-2 py-1 text-sm" placeholder="Second approver user id (high risk only)" value={secondApproverId} onChange={(e) => setSecondApproverId(e.target.value)} />
                <button className="rounded bg-neutral-900 px-3 py-1 text-sm text-white" onClick={() => void submitDecision()} disabled={busy || decisionReason.trim().length < 10}>Submit</button>
                <button className="rounded border px-3 py-1 text-sm" onClick={() => setDecision(null)}>Cancel</button>
              </div>
            </div>
          )}
        </Card>
      )}

      {tab === 'holds' && (
        <div className="space-y-4">
          <Card title="Payment holds for security review">
            {(data?.paymentHolds ?? []).length === 0 && <p className="text-sm text-neutral-500">No holds.</p>}
            <ul className="space-y-2">
              {(data?.paymentHolds ?? []).map((hold) => (
                <li key={hold.holdUid} className="flex flex-wrap items-center justify-between gap-2 border-b pb-2 text-sm last:border-0">
                  <div>
                    <p className="font-medium">{hold.reasonCode.replace(/_/g, ' ')} · {hold.subjectType}</p>
                    <p className="text-xs text-neutral-500">
                      {hold.customer?.username ?? '—'} · {hold.customer?.customerId ?? '—'} · case {hold.caseRef}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={badgeVariant(securityStatusTone(hold.status))}>{securityStatusLabel(hold.status)}</Badge>
                    {canDecide && ['PENDING_SECURITY_REVIEW', 'ESCALATED'].includes(hold.status) && (
                      <div className="flex gap-1">
                        <button className="rounded bg-green-700 px-2 py-1 text-xs text-white" onClick={() => setDecision({ kind: 'hold', id: hold.holdUid, choice: 'APPROVE' })}>Release</button>
                        <button className="rounded bg-red-700 px-2 py-1 text-xs text-white" onClick={() => setDecision({ kind: 'hold', id: hold.holdUid, choice: 'REJECT' })}>Reject</button>
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            {decision && decision.kind === 'hold' && (
              <div className="mt-4 rounded border bg-neutral-50 p-3">
                <textarea className="w-full rounded border p-2 text-sm" rows={2} placeholder="Documented reason (at least 10 characters)" value={decisionReason} onChange={(e) => setDecisionReason(e.target.value)} />
                <div className="mt-2 flex gap-2">
                  <input className="w-48 rounded border px-2 py-1 text-sm" placeholder="Second approver user id" value={secondApproverId} onChange={(e) => setSecondApproverId(e.target.value)} />
                  <button className="rounded bg-neutral-900 px-3 py-1 text-sm text-white" onClick={() => void submitDecision()} disabled={busy || decisionReason.trim().length < 10}>Submit</button>
                  <button className="rounded border px-3 py-1 text-sm" onClick={() => setDecision(null)}>Cancel</button>
                </div>
              </div>
            )}
          </Card>
          <Card title="Withdrawals held for risk review">
            {(data?.withdrawalsPendingReview ?? []).length === 0 && <p className="text-sm text-neutral-500">No withdrawals awaiting review.</p>}
            <ul className="space-y-1 text-sm">
              {(data?.withdrawalsPendingReview ?? []).map((w) => (
                <li key={w.withdrawalUid} className="flex justify-between border-b pb-1 last:border-0">
                  <span>{w.customer?.username ?? w.withdrawalUid}</span>
                  <span>₦{w.amountNgn}</span>
                  <Badge variant="warning">{securityStatusLabel(w.reviewStatus)}</Badge>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}

      {tab === 'support' && (
        <div className="space-y-4">
          <Card title="Support verification" subtitle="Locate by Customer ID and username, then send a one-time challenge to the customer's verified channel. A Customer ID alone never grants access.">
            <div className="grid gap-2 md:grid-cols-3">
              <input className="rounded border px-3 py-2 text-sm" placeholder="Customer ID" value={lookup.customerId} onChange={(e) => setLookup({ ...lookup, customerId: e.target.value })} />
              <input className="rounded border px-3 py-2 text-sm" placeholder="Username" value={lookup.username} onChange={(e) => setLookup({ ...lookup, username: e.target.value })} />
              <input className="rounded border px-3 py-2 text-sm" placeholder="Case / ticket reference" value={lookup.caseRef} onChange={(e) => setLookup({ ...lookup, caseRef: e.target.value })} />
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              <button className="rounded border px-3 py-1 text-sm" onClick={() => void run(async () => {
                const response = await api.post('/security-review/support/locate', {
                  customerId: lookup.customerId || undefined,
                  username: lookup.username || undefined,
                });
                setStatus(`Account ${response.data?.data?.customerId ?? ''} ${response.data?.data?.username ?? ''} located (masked).`);
              }, 'Account located (masked).')} disabled={busy}>Locate account</button>
              <button className="rounded bg-neutral-900 px-3 py-1 text-sm text-white" onClick={() => void createChallenge()} disabled={busy || !lookup.caseRef}>Send one-time challenge</button>
            </div>
            {challenge && (
              <div className="mt-3 rounded border bg-neutral-50 p-3 text-sm">
                <p>Code delivered to <strong>{challenge.destinationMasked ?? 'the customer’s verified channel'}</strong> for case {challenge.caseRef}.</p>
                <p className="text-xs text-neutral-600">Expires {new Date(challenge.expiresAt).toLocaleTimeString()} · attempts {challenge.attempts}/{challenge.maxAttempts}</p>
                <div className="mt-2 flex gap-2">
                  <input className="w-32 rounded border px-2 py-1" placeholder="Customer code" value={challengeCode} onChange={(e) => setChallengeCode(e.target.value)} />
                  <button className="rounded bg-neutral-900 px-3 py-1 text-white" onClick={() => void verifyChallenge()} disabled={busy || challengeCode.trim().length < 4}>Verify</button>
                </div>
              </div>
            )}
          </Card>

          <Card title="Administrative account sessions" subtitle="Time-limited, scoped, audited. Cannot change passwords, Security PINs, recovery factors or payout destinations, and cannot move money.">
            {canStartSupportSession ? (
              <div className="space-y-2">
                <textarea className="w-full rounded border p-2 text-sm" rows={2} placeholder="Documented reason (at least 20 characters)" value={sessionForm.reason} onChange={(e) => setSessionForm({ ...sessionForm, reason: e.target.value })} />
                <div className="grid gap-2 md:grid-cols-3">
                  <input className="rounded border px-3 py-2 text-sm" placeholder="Scope e.g. PROFILE,ORDERS" value={sessionForm.scope} onChange={(e) => setSessionForm({ ...sessionForm, scope: e.target.value })} />
                  <input className="rounded border px-3 py-2 text-sm" placeholder="Minutes (5-30)" value={sessionForm.durationMinutes} onChange={(e) => setSessionForm({ ...sessionForm, durationMinutes: e.target.value })} />
                  <button className="rounded bg-neutral-900 px-3 py-2 text-sm text-white" onClick={() => void startSession()} disabled={busy || sessionForm.reason.trim().length < 20 || !lookup.caseRef}>Start session</button>
                </div>
                {sessionToken && (
                  <p className="rounded border border-amber-200 bg-amber-50 p-2 text-xs text-amber-800">
                    Session token (shown once): <code className="break-all">{sessionToken}</code> — send it as the <code>x-support-session-token</code> header for scoped reads only.
                  </p>
                )}
              </div>
            ) : (
              <p className="text-sm text-neutral-500">Your role can review sessions but cannot open one.</p>
            )}
            <ul className="mt-4 space-y-2 text-sm">
              {(data?.supportSessions ?? []).map((session) => (
                <li key={session.sessionUid} className="flex flex-wrap items-center justify-between gap-2 border-b pb-2 last:border-0">
                  <div>
                    <p className="font-medium">{session.target?.username ?? session.targetUserId} · case {session.caseRef}</p>
                    <p className="text-xs text-neutral-500">admin {session.adminId} · scope {session.scope.join(', ')} · expires {new Date(session.expiresAt).toLocaleString()}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={badgeVariant(securityStatusTone(session.status))}>{securityStatusLabel(session.status)}</Badge>
                    {session.status === 'ACTIVE' && <button className="rounded border px-2 py-1 text-xs" onClick={() => void endSession(session.sessionUid)} disabled={busy}>End</button>}
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}

      {tab === 'pin' && (
        <div className="space-y-4">
          <Card title="Secure PIN verification — customer & vendor identity" subtitle="Locate a customer or vendor by 6-digit Customer ID or username, then verify the 4-digit PIN supplied by the account holder. No real PIN is ever displayed or returned.">
            <div className="grid gap-2 md:grid-cols-3">
              <input className="rounded border px-3 py-2 text-sm" placeholder="Customer ID (6 digits)" value={pinForm.customerId} onChange={(e) => setPinForm({ ...pinForm, customerId: e.target.value })} />
              <input className="rounded border px-3 py-2 text-sm" placeholder="Username" value={pinForm.username} onChange={(e) => setPinForm({ ...pinForm, username: e.target.value })} />
              <input className="rounded border px-3 py-2 text-sm" placeholder="Case / ticket reference" value={pinForm.caseRef} onChange={(e) => setPinForm({ ...pinForm, caseRef: e.target.value })} />
            </div>
            <div className="mt-2 grid gap-2 md:grid-cols-2">
              <input className="rounded border px-3 py-2 text-sm" placeholder="Reason for verification (at least 10 characters)" value={pinForm.reason} onChange={(e) => setPinForm({ ...pinForm, reason: e.target.value })} />
              <input className="rounded border px-3 py-2 text-sm" placeholder="PIN supplied by account holder (4 digits)" value={pinForm.candidatePin} onChange={(e) => setPinForm({ ...pinForm, candidatePin: e.target.value })} maxLength={4} />
            </div>
            <div className="mt-2 grid gap-2 md:grid-cols-2">
              <input type="password" className="rounded border px-3 py-2 text-sm" placeholder="Your admin password (re-authentication)" value={adminPassword} onChange={(e) => setAdminPassword(e.target.value)} autoComplete="current-password" />
              <input className="rounded border px-3 py-2 text-sm" placeholder="Second approver user id (sensitive cases)" value={pinForm.approvedBy} onChange={(e) => setPinForm({ ...pinForm, approvedBy: e.target.value })} />
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button className="rounded border px-3 py-1 text-sm" onClick={() => void checkPinStatus()} disabled={busy || !pinForm.caseRef || pinForm.reason.trim().length < 10 || !adminPassword}>Check PIN status</button>
              <button className="rounded bg-neutral-900 px-3 py-1 text-sm text-white" onClick={() => void verifyPin()} disabled={busy || !pinForm.candidatePin || pinForm.candidatePin.length !== 4 || !pinForm.caseRef || pinForm.reason.trim().length < 10 || !adminPassword}>Verify PIN</button>
              <button className="rounded border border-amber-600 px-3 py-1 text-sm text-amber-700" onClick={() => void createPinChallenge()} disabled={busy || !pinForm.caseRef}>Send one-time challenge (verified channel)</button>
            </div>
            <p className="mt-2 text-xs text-neutral-500">PINs are stored as HMAC-SHA256 + AES-256-GCM and are never exposed via APIs, DB, logs or dashboards. Expired PINs always fail verification — rotation every 24h invalidates the previous value immediately. A successful verification never authorises withdrawals, payout changes, account recovery or other sensitive actions.</p>

            {pinStatus && (
              <div className="mt-3 rounded border bg-neutral-50 p-3 text-sm">
                <p className="font-medium">PIN status for {(pinStatus.target as Person)?.username ?? pinForm.username} · {(pinStatus.target as Person)?.customerId ?? pinForm.customerId}</p>
                <p>Status: <Badge variant={badgeVariant(securityStatusTone(pinStatus.status as string))}>{securityStatusLabel(pinStatus.status as string)}</Badge></p>
                <p className="text-xs text-neutral-600">Expires: {pinStatus.expiresAt ? new Date(pinStatus.expiresAt as string).toLocaleString() : '—'} · Locked until: {pinStatus.lockedUntil ? new Date(pinStatus.lockedUntil as string).toLocaleString() : '—'}</p>
                <p className="text-xs text-neutral-500">Rotation due: {(pinStatus.rotationDue as boolean) ? 'yes' : 'no'} · Last viewed: {pinStatus.lastViewedAt ? new Date(pinStatus.lastViewedAt as string).toLocaleString() : 'never'}</p>
              </div>
            )}



            {pinVerifyResult && (
              <div className={`mt-3 rounded border p-3 text-sm ${pinVerifyResult.verified ? 'border-green-200 bg-green-50 text-green-800' : 'border-red-200 bg-red-50 text-red-800'}`}>
                <p className="font-medium">{pinVerifyResult.verified ? 'Identity Verification Successful' : 'Verification Failed'}</p>
                <p className="text-xs">Status: {pinVerifyResult.status} · Case {pinForm.caseRef}</p>
              </div>
            )}

            {pinChallenge && (
              <div className="mt-3 rounded border bg-neutral-50 p-3 text-sm">
                <p>One-time code delivered to <strong>{pinChallenge.destinationMasked ?? 'verified channel'}</strong> for case {pinChallenge.caseRef}.</p>
                <p className="text-xs text-neutral-600">Expires {new Date(pinChallenge.expiresAt).toLocaleString()} · attempts {pinChallenge.attempts}/{pinChallenge.maxAttempts}</p>
                <div className="mt-2 flex gap-2">
                  <input className="w-32 rounded border px-2 py-1" placeholder="Customer code" value={pinChallengeCode} onChange={(e) => setPinChallengeCode(e.target.value)} />
                  <button className="rounded bg-neutral-900 px-3 py-1 text-white" onClick={() => void verifyPinChallenge()} disabled={busy || pinChallengeCode.trim().length < 4}>Verify challenge</button>
                </div>
                <p className="mt-1 text-xs text-neutral-500">Prefer this when displaying the PIN is unnecessary — identity is proved without revealing the secret.</p>
              </div>
            )}
          </Card>
          <Card title="How verification stays private and safe" subtitle="Verification-only — the dashboard never possesses the real PIN.">
            <ul className="list-disc pl-5 text-sm text-neutral-600">
              <li><strong>No plain-text storage:</strong> PINs are stored as a keyed HMAC-SHA256 (verification) plus an AES-256-GCM sealed copy openable only by the owner — never in APIs, DB dumps, logs or dashboards.</li>
              <li><strong>Verification without retrieval:</strong> staff submit the PIN supplied by the account holder; the backend compares the HMAC and returns only <em>Identity Verification Successful</em> or <em>Verification Failed</em>.</li>
              <li><strong>Role &amp; second approval:</strong> Super Admin, Admin and Control Admin follow their assigned capabilities; sensitive cases (withdrawals, payout changes, locked PINs, open holds, recent friction) require an additional approver and stronger re-authentication (password + TOTP when 2FA is enabled).</li>
              <li><strong>24-hour rotation:</strong> PINs auto-rotate every 24 hours; expired PINs fail verification and the previous value is immediately invalid on web, mobile and background jobs.</li>
              <li><strong>Abuse prevention:</strong> per-admin rate limits, failed-attempt monitoring, temporary lockouts and security alerts block enumeration of the 4-digit space.</li>
              <li><strong>Audit trail:</strong> every attempt records administrator, target Customer ID, verification result, reason, case reference and timestamp — never the submitted PIN.</li>
              <li><strong>High-risk guard:</strong> withdrawals, payout changes and recovery require ownership verification — a PIN check alone is insufficient.</li>
            </ul>
          </Card>
        </div>
      )}

      {tab === 'audit' && (
        <Card title="Immutable security audit trail" subtitle="Append-only and hash-chained. No passwords, PINs, tokens or full payment credentials are ever recorded.">
          <div className="mb-2">
            <button className="rounded border px-3 py-1 text-sm" onClick={() => void run(async () => {
              const response = await api.post('/security-review/audit/verify');
              setStatus(`Audit chain verified through entry ${response.data?.data?.checked ?? 'n/a'} (${response.data?.data?.valid ? 'intact' : 'BROKEN'}).`);
            }, 'Audit chain checked.')} disabled={busy}>Verify chain integrity</button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left uppercase text-neutral-500"><th className="py-2">When</th><th>Actor</th><th>Action</th><th>Outcome</th><th>Target</th><th>Case</th></tr>
              </thead>
              <tbody>
                {(data?.auditTrail ?? []).map((row) => (
                  <tr key={row.eventUid} className="border-t">
                    <td className="py-1">{new Date(row.occurredAt).toLocaleString()}</td>
                    <td>{row.actorType}{row.actorId ? ` #${row.actorId}` : ''} {row.actorRole ? `(${row.actorRole})` : ''}</td>
                    <td className="font-mono">{row.action}</td>
                    <td>{row.outcome ?? '—'}</td>
                    <td>{row.customerId ?? row.username ?? '—'}</td>
                    <td>{row.caseRef ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
