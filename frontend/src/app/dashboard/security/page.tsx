'use client';

// ============================================================
// Session 40 — customer account security center.
//
// Shows the Customer ID and username, the 24-hour Security PIN status (the PIN
// itself is revealed only after re-authentication and never stored in the
// component state beyond the current view), payout destination verification
// state and any open security cases — using the SAME status vocabulary as the
// mobile app (`src/lib/securityStatus.ts`).
// ============================================================

import { useCallback, useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Badge from '@/components/ui/Badge';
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

interface Identity { customerId: string | null; username: string | null; canChangeUsername: boolean; nextUsernameChangeAt: string | null }
interface Destination {
  id: number; bankName: string; maskedAccountNumber: string | null; accountName: string | null;
  isDefault: boolean; payoutStatus: string; verificationStatus: string;
}
interface Change {
  changeUid: string; caseRef: string; status: string; changeType: string; riskLevel: string;
  previousDestination: { bankName: string | null; maskedAccount: string } | null;
  newDestination: { bankName: string; maskedAccount: string; accountName: string | null };
  identityReauthenticatedAt: string | null; ownershipVerifiedAt: string | null;
}
interface StatusPayload {
  identity: Identity;
  securityPin: { status: string; expiresAt: string | null; nextRotationAt: string | null; canRevealNow: boolean };
  payouts: {
    destinations: Destination[];
    openDestinationChanges: Change[];
    securityHold: { holdUid: string; reason: string; since: string } | null;
  };
}

function toneVariant(tone: ReturnType<typeof securityStatusTone>): 'success' | 'warning' | 'danger' | 'info' | 'default' {
  return tone === 'default' ? 'default' : tone;
}

function AccountSecurity() {
  const [data, setData] = useState<StatusPayload | null>(null);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState('');
  const [revealedPin, setRevealedPin] = useState<{ pin: string; expiresAt: string } | null>(null);
  const [username, setUsername] = useState('');
  const [evidence, setEvidence] = useState<{ [changeUid: string]: string }>({});
  const [ownershipMethod, setOwnershipMethod] = useState('BANK_STATEMENT');

  const load = useCallback(async () => {
    setError('');
    try {
      const response = await api.get('/account-security/status');
      setData(response.data?.data ?? null);
      setUsername(response.data?.data?.identity?.username ?? '');
    } catch (e) { setError(errorMessage(e)); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const run = async (action: () => Promise<unknown>, successText: string) => {
    setBusy(true); setError(''); setStatus('');
    try { await action(); setStatus(successText); await load(); }
    catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  };

  const revealPin = async () => {
    await run(async () => {
      // Re-authentication is purpose-bound and expires in 10 minutes.
      const stepUp = await api.post('/account-security/step-up', { password, purpose: 'VIEW_SECURITY_PIN' });
      const token = stepUp.data?.data?.token;
      const response = await api.post('/account-security/pin/reveal', {}, { headers: { 'x-step-up-token': token } });
      setRevealedPin(response.data?.data ?? null);
      setPassword('');
    }, 'Security PIN revealed. It is valid until the time shown and then rotates automatically.');
  };

  const changeUsername = async () => {
    await run(() => api.post('/account-security/username', { username }), 'Username updated. You have been notified by email.');
  };

  const verifyIdentity = async (change: Change) => {
    await run(async () => {
      const stepUp = await api.post('/account-security/step-up', { password, purpose: 'PAYOUT_DESTINATION_CHANGE' });
      const token = stepUp.data?.data?.token;
      await api.post(`/account-security/payout-destinations/${change.changeUid}/verify-identity`, {}, { headers: { 'x-step-up-token': token } });
      setPassword('');
    }, 'Identity re-authenticated for this payout destination change.');
  };

  const submitEvidence = async (change: Change) => {
    await run(
      () => api.post(`/account-security/payout-destinations/${change.changeUid}/verify-ownership`, {
        method: ownershipMethod,
        reference: evidence[change.changeUid] || undefined,
      }),
      'Ownership evidence submitted for review.',
    );
  };

  return (
    <div className="mx-auto max-w-4xl space-y-4 p-4">
      <header>
        <h1 className="text-2xl font-semibold">Account security</h1>
        <p className="mt-1 text-sm text-neutral-600">
          Your Customer ID, username, 24-hour Security PIN and payout-destination protection.
        </p>
      </header>

      {error && <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      {status && <div className="rounded border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">{status}</div>}

      <Card title="Identity" subtitle="Your Customer ID is permanent. Your username can be changed once every 30 days.">
        <div className="grid gap-3 md:grid-cols-2">
          <div>
            <p className="text-xs uppercase text-neutral-500">Customer ID</p>
            <p className="font-mono text-lg">{data?.identity.customerId ?? '—'}</p>
          </div>
          <div>
            <p className="text-xs uppercase text-neutral-500">Username</p>
            <p className="text-lg">{data?.identity.username ?? '—'}</p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <input className="rounded border px-3 py-2 text-sm" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="New username" />
          <button className="rounded bg-neutral-900 px-3 py-2 text-sm text-white" onClick={() => void changeUsername()} disabled={busy || !data?.identity.canChangeUsername}>
            Change username
          </button>
          {data?.identity.canChangeUsername === false && (
            <span className="text-xs text-neutral-500">
              Next change available {data.identity.nextUsernameChangeAt ? new Date(data.identity.nextUsernameChangeAt).toLocaleDateString() : 'later'}.
            </span>
          )}
        </div>
      </Card>

      <Card title="Security PIN" subtitle="An additional factor for high-risk actions. It rotates every 24 hours; the previous PIN stops working immediately.">
        <div className="flex flex-wrap items-center gap-3">
          <Badge variant={toneVariant(securityStatusTone(data?.securityPin.status))}>{securityStatusLabel(data?.securityPin.status)}</Badge>
          <span className="text-sm text-neutral-600">{securityStatusDescription(data?.securityPin.status)}</span>
        </div>
        {data?.securityPin.expiresAt && (
          <p className="mt-2 text-xs text-neutral-500">Current PIN valid until {new Date(data.securityPin.expiresAt).toLocaleString()} (rotates automatically).</p>
        )}
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <input type="password" className="rounded border px-3 py-2 text-sm" placeholder="Account password (re-authentication)" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
          <button className="rounded bg-neutral-900 px-3 py-2 text-sm text-white" onClick={() => void revealPin()} disabled={busy || password.length < 1}>
            Reveal PIN
          </button>
        </div>
        {revealedPin && (
          <div className="mt-3 rounded border border-amber-200 bg-amber-50 p-3">
            <p className="text-xs uppercase text-amber-800">Current Security PIN</p>
            <p className="font-mono text-2xl tracking-[0.4em]">{revealedPin.pin}</p>
            <p className="mt-1 text-xs text-amber-800">
              Valid until {new Date(revealedPin.expiresAt).toLocaleString()}. Never share this PIN — WMPC staff will never ask for it.
            </p>
            <button className="mt-2 rounded border px-2 py-1 text-xs" onClick={() => setRevealedPin(null)}>Hide</button>
          </div>
        )}
      </Card>

      <Card title="Payout destinations" subtitle="A provider confirming that an account number exists is not proof that it belongs to you. A changed destination stays Unverified — Payout Restricted until identity, ownership and review are complete.">
        {data?.payouts.securityHold && (
          <div className="mb-3 rounded border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
            A security hold is open on this account ({data.payouts.securityHold.reason.replace(/_/g, ' ').toLowerCase()}) since {new Date(data.payouts.securityHold.since).toLocaleString()}. Funds are not lost; this review is protecting them.
          </div>
        )}
        <ul className="space-y-2">
          {(data?.payouts.destinations ?? []).map((destination) => (
            <li key={destination.id} className="flex flex-wrap items-center justify-between gap-2 border-b pb-2 text-sm last:border-0">
              <div>
                <p className="font-medium">{destination.bankName} · {destination.maskedAccountNumber ?? '••••'}</p>
                <p className="text-xs text-neutral-500">{destination.accountName ?? '—'}{destination.isDefault ? ' · default' : ''}</p>
              </div>
              <Badge variant={toneVariant(securityStatusTone(destination.payoutStatus))}>{securityStatusLabel(destination.payoutStatus)}</Badge>
            </li>
          ))}
          {(data?.payouts.destinations ?? []).length === 0 && <p className="text-sm text-neutral-500">No payout destination yet.</p>}
        </ul>

        {(data?.payouts.openDestinationChanges ?? []).map((change) => (
          <div key={change.changeUid} className="mt-3 rounded border p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-medium">Destination change · case {change.caseRef}</p>
                <p className="text-xs text-neutral-500">
                  {change.previousDestination ? `${change.previousDestination.bankName ?? ''} ${change.previousDestination.maskedAccount}` : 'First destination'} → {change.newDestination.bankName} {change.newDestination.maskedAccount}
                </p>
              </div>
              <Badge variant={toneVariant(securityStatusTone(change.status))}>{securityStatusLabel(change.status)}</Badge>
            </div>
            <p className="mt-1 text-xs text-neutral-600">{securityStatusDescription(change.status)}</p>
            <div className="mt-2 flex flex-wrap items-end gap-2">
              <button className="rounded border px-3 py-1 text-sm" onClick={() => void verifyIdentity(change)} disabled={busy || !password}>
                Step 1 · Re-authenticate
              </button>
              <select className="rounded border px-2 py-1 text-sm" value={ownershipMethod} onChange={(e) => setOwnershipMethod(e.target.value)}>
                <option value="BANK_STATEMENT">Bank statement</option>
                <option value="CALLBACK_VERIFICATION">Verification callback</option>
                <option value="MANUAL_EVIDENCE">Other evidence</option>
              </select>
              <input className="rounded border px-2 py-1 text-sm" placeholder="Evidence reference" value={evidence[change.changeUid] ?? ''} onChange={(e) => setEvidence({ ...evidence, [change.changeUid]: e.target.value })} />
              <button className="rounded bg-neutral-900 px-3 py-1 text-sm text-white" onClick={() => void submitEvidence(change)} disabled={busy}>
                Step 2 · Submit ownership evidence
              </button>
            </div>
            <p className="mt-1 text-xs text-neutral-500">
              Password is used only to mint a short-lived re-authentication token; it is never stored.
            </p>
          </div>
        ))}
      </Card>
    </div>
  );
}

export default function AccountSecurityPage() {
  return (
    <ProtectedRoute>
      <DashboardLayout>
        <AccountSecurity />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
