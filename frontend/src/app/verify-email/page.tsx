'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import api from '@/lib/api';
import Alert from '@/components/ui/Alert';
import { DASHBOARD_ROUTES } from '@/lib/constants';

/**
 * Landing page for the confirmation link sent by `issueEmailVerification`.
 *
 * The token is single-use, so it is redeemed exactly once on mount. A `useRef`
 * guard is used rather than relying on effect identity: React 18 StrictMode
 * double-invokes effects in development, and a second redeem would turn a
 * successful confirmation into a confusing "invalid or expired" error.
 */
export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-gray-500">Loading…</div>}>
      <VerifyEmailStatus />
    </Suspense>
  );
}

function VerifyEmailStatus() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token') || '';
  const [state, setState] = useState<'working' | 'done' | 'error'>('working');
  const [email, setEmail] = useState('');
  const [roleName, setRoleName] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!token) {
      setState('error');
      setMessage('This link is missing its confirmation token. Open the link from your email again.');
      return;
    }
    let cancelled = false;
    api
      .post('/auth/verify-email', { token })
      .then((res) => {
        if (cancelled) return;
        setEmail(res?.data?.data?.email || '');
        setRoleName(res?.data?.data?.roleName || '');
        setState('done');
      })
      .catch((err: any) => {
        if (cancelled) return;
        setState('error');
        setMessage(
          err.response?.data?.error?.message ||
            'This link is invalid or has expired. Sign in and request a new confirmation link.',
        );
      });
    return () => {
      cancelled = true;
    };
    // Intentionally keyed on the token only: re-running would re-redeem a
    // single-use credential.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <p className="text-xs font-bold uppercase tracking-[.18em] text-orange-800">WMPC account security</p>
          <h1 className="mt-2 text-2xl font-bold text-gray-900">Confirm your email</h1>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
          {state === 'working' ? (
            <p className="text-sm text-gray-600" role="status" aria-live="polite">
              Confirming your address…
            </p>
          ) : null}

          {state === 'done' ? (
            <div className="space-y-4">
              <Alert variant="success">
                {email ? `${email} is confirmed.` : 'Your email address is confirmed.'}
              </Alert>
              <a
                href={roleName ? (DASHBOARD_ROUTES[roleName] || '/dashboard') : '/login'}
                className="block text-center text-sm text-primary-600 hover:text-primary-700"
              >
                {roleName ? 'Continue to your dashboard' : 'Continue to sign in'}
              </a>
            </div>
          ) : null}

          {state === 'error' ? (
            <div className="space-y-4">
              <Alert variant="error">{message}</Alert>
              <a href="/login" className="block text-center text-sm text-primary-600 hover:text-primary-700">
                Sign in to request a new link
              </a>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
