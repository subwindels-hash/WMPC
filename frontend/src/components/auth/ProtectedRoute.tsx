'use client';

import { ReactNode, useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Loading from '@/components/ui/Loading';

interface ProtectedRouteProps {
  children: ReactNode;
  allowedRoles?: string[];
  /** Where signed-out visitors are sent. Defaults to the portal chooser. */
  redirectTo?: string;
}

export default function ProtectedRoute({ children, allowedRoles, redirectTo = '/portal' }: ProtectedRouteProps) {
  const { user, isAuthenticated, isLoading, hasInitialized } = useSelector(
    (state: RootState) => state.auth
  );
  const router = useRouter();
  const [showTimeoutHelp, setShowTimeoutHelp] = useState(false);
  const authenticated = isAuthenticated && Boolean(user);
  const allowed = Boolean(!allowedRoles || (user && allowedRoles.includes(user.roleName)));
  // DB-authoritative verification state (login payload / profile fetch): an
  // unverified session is sent to the verification page and dashboard
  // children (and their effects) are never mounted.
  const unverified = authenticated && user?.emailVerified === false;

  useEffect(() => {
    if (!hasInitialized || isLoading) return;
    if (!authenticated) router.replace(redirectTo);
    else if (unverified) router.replace('/email-verification-required');
    else if (!allowed) router.replace('/access-denied');
  }, [hasInitialized, isLoading, authenticated, allowed, unverified, redirectTo, router]);

  // Show helper if auth check takes unusually long (backend down, slow network)
  useEffect(() => {
    if (hasInitialized && !isLoading) return;
    const id = setTimeout(() => setShowTimeoutHelp(true), 6000);
    return () => clearTimeout(id);
  }, [hasInitialized, isLoading]);

  // Do not mount children (or start their effects) until both session and
  // role have been verified. AuthSession restores the session once globally.
  if (!hasInitialized || isLoading || !authenticated || !allowed || unverified) {
    // If we have resolved that user is not authenticated, show redirecting state
    // with a fallback link in case router.replace is blocked or slow.
    if (hasInitialized && !isLoading && !authenticated) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 text-center">
          <Loading size="lg" text="Redirecting to sign in…" />
          <p className="mt-4 text-sm text-slate-500">
            Taking too long?{' '}
            <Link href={redirectTo} className="font-semibold text-primary-700 hover:underline">
              Go to sign in
            </Link>
          </p>
        </div>
      );
    }
    if (hasInitialized && !isLoading && unverified) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 text-center">
          <Loading size="lg" text="Verify your email to continue…" />
          <p className="mt-4 text-sm text-slate-500">Redirecting to email verification…</p>
          <Link href="/email-verification-required" className="mt-2 font-semibold text-primary-700 hover:underline">
            Verify your email address
          </Link>
        </div>
      );
    }
    if (hasInitialized && !isLoading && authenticated && !allowed) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 text-center">
          <Loading size="lg" text="Checking permissions…" />
          <p className="mt-4 text-sm text-slate-500">Redirecting to access page…</p>
        </div>
      );
    }
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 text-center" aria-busy="true">
        <Loading size="lg" text="Checking your account…" />
        {showTimeoutHelp && (
          <div className="mt-6 max-w-md rounded-xl border border-amber-200 bg-amber-50 p-4 text-left">
            <p className="text-sm font-semibold text-amber-900">Still loading?</p>
            <p className="mt-1 text-xs leading-5 text-amber-800">
              The dashboard needs to verify your session. If this takes more than a few seconds, your session may have
              expired or the server is temporarily unavailable.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link href={redirectTo} className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-700">
                Go to sign in
              </Link>
              <Link href="/" className="rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-amber-900 ring-1 ring-amber-200 hover:bg-amber-50">
                Back to marketplace
              </Link>
            </div>
          </div>
        )}
      </div>
    );
  }

  return <>{children}</>;
}
