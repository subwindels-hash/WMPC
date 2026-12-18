'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import api from '@/lib/api';

export type PayoutAccountType = 'CUSTOMER' | 'VENDOR';

export interface PreviousPayoutAccountGrant {
  token: string;
  stepUpToken: string;
  maskedAccount: string;
}

interface PreviousAccountContext {
  accountType: PayoutAccountType;
  requiresPreviousVerification: boolean;
  message: string;
  previousAccount: {
    bankName: string;
    maskedAccountNumber: string;
    accountName: string | null;
  } | null;
}

const SECURITY_MESSAGE =
  'For your security, you must verify your previously registered bank account number before changing your payout account. Your new bank account will remain pending review until it is approved.';

function apiError(error: unknown): string {
  const value = error as { response?: { data?: { error?: { message?: string } } } };
  return value?.response?.data?.error?.message ?? 'Verification could not be completed. Please try again.';
}

/**
 * Owner-only previous-destination verification. The full previous number is
 * used only for this request; it is cleared on success and is never sent to the
 * new-account endpoint. The returned grant is kept in memory only.
 */
export default function PreviousPayoutAccountVerification({
  accountType,
  onVerified,
  disabled = false,
  resetKey = 0,
  onContextChange,
}: {
  accountType: PayoutAccountType;
  onVerified: (grant: PreviousPayoutAccountGrant) => void;
  disabled?: boolean;
  resetKey?: number;
  onContextChange?: (requiresVerification: boolean | null) => void;
}) {
  const [context, setContext] = useState<PreviousAccountContext | null>(null);
  const [previousAccountNumber, setPreviousAccountNumber] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [verified, setVerified] = useState(false);
  const onVerifiedRef = useRef(onVerified);
  const onContextChangeRef = useRef(onContextChange);

  useEffect(() => {
    onVerifiedRef.current = onVerified;
  }, [onVerified]);
  useEffect(() => {
    onContextChangeRef.current = onContextChange;
  }, [onContextChange]);

  const load = useCallback(async () => {
    setContext(null);
    setError('');
    try {
      const response = await api.get('/account-security/previous-payout-account', {
        params: { accountType },
      });
      const nextContext = (response.data?.data ?? null) as PreviousAccountContext | null;
      setContext(nextContext);
      onContextChangeRef.current?.(
        typeof nextContext?.requiresPreviousVerification === 'boolean'
          ? nextContext.requiresPreviousVerification
          : null,
      );
    } catch (reason) {
      setContext(null);
      onContextChangeRef.current?.(null);
      setError(apiError(reason));
    }
  }, [accountType]);

  useEffect(() => {
    setVerified(false);
    setPreviousAccountNumber('');
    setPassword('');
    setTotpCode('');
    setError('');
    onVerifiedRef.current({ token: '', stepUpToken: '', maskedAccount: '' });
    onContextChangeRef.current?.(null);
    void load();
  }, [load, resetKey]);

  const verify = async () => {
    setBusy(true);
    setError('');
    try {
      const stepUp = await api.post('/account-security/step-up', {
        password,
        purpose: 'PAYOUT_DESTINATION_CHANGE',
        ...(totpCode ? { totpCode } : {}),
      });
      const stepUpToken = stepUp.data?.data?.token as string | undefined;
      if (!stepUpToken) throw new Error('Re-authentication did not return a token');
      const response = await api.post('/account-security/previous-payout-account/verify', {
        accountType,
        previousAccountNumber,
        stepUpToken,
      });
      const grant = response.data?.data;
      const token = grant?.verificationToken as string | undefined;
      if (!token) throw new Error('Verification did not return a grant');
      const maskedAccount = grant?.previousAccount?.maskedAccountNumber
        ?? context?.previousAccount?.maskedAccountNumber
        ?? '••••';
      setVerified(true);
      setPreviousAccountNumber('');
      setPassword('');
      setTotpCode('');
      onVerifiedRef.current({ token, stepUpToken, maskedAccount });
    } catch (reason) {
      setError(apiError(reason));
      // Do not leave a password or OTP in component state after a failed
      // re-authentication. The user can re-enter the previous number to retry.
      setPassword('');
      setTotpCode('');
    } finally {
      setBusy(false);
    }
  };

  const requiresVerification = context?.requiresPreviousVerification ?? false;
  return (
    <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm" data-testid={`previous-payout-verification-${accountType.toLowerCase()}`}>
      <p className="font-medium text-amber-900">{context?.message ?? SECURITY_MESSAGE}</p>
      {context?.previousAccount && (
        <p className="mt-2 text-amber-900">
          Previous account: <span className="font-mono font-semibold">{context.previousAccount.bankName} · {context.previousAccount.maskedAccountNumber}</span>
        </p>
      )}
      {requiresVerification && !verified && (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-medium text-amber-900">
            Account password
            <input
              type="password"
              autoComplete="current-password"
              className="mt-1 block w-full rounded border border-amber-300 bg-white px-3 py-2 text-sm text-gray-900"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
          <label className="text-xs font-medium text-amber-900">
            OTP / 2FA code (if enabled)
            <input
              inputMode="numeric"
              autoComplete="one-time-code"
              className="mt-1 block w-full rounded border border-amber-300 bg-white px-3 py-2 text-sm text-gray-900"
              value={totpCode}
              onChange={(event) => setTotpCode(event.target.value)}
            />
          </label>
          <label className="text-xs font-medium text-amber-900 sm:col-span-2">
            Full previous bank account number
            <input
              type="password"
              inputMode="numeric"
              autoComplete="off"
              className="mt-1 block w-full rounded border border-amber-300 bg-white px-3 py-2 font-mono text-sm text-gray-900"
              value={previousAccountNumber}
              onChange={(event) => setPreviousAccountNumber(event.target.value)}
            />
          </label>
          <div className="sm:col-span-2">
            <button
              type="button"
              className="rounded bg-amber-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
              disabled={disabled || busy || !password || !previousAccountNumber}
              onClick={() => void verify()}
            >
              {busy ? 'Verifying…' : 'Verify previous account'}
            </button>
          </div>
        </div>
      )}
      {verified && (
        <p className="mt-3 font-medium text-emerald-800" role="status">
          Previous account verified. You can now submit the new destination for security review.
        </p>
      )}
      {error && <p className="mt-3 rounded border border-red-200 bg-red-50 p-2 text-red-700" role="alert">{error}</p>}
    </div>
  );
}
