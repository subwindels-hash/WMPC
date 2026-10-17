'use client';

import { ReactNode, useEffect } from 'react';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { useRouter } from 'next/navigation';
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
  const authenticated = isAuthenticated && Boolean(user);
  const allowed = Boolean(!allowedRoles || (user && allowedRoles.includes(user.roleName)));

  useEffect(() => {
    if (!hasInitialized || isLoading) return;
    if (!authenticated) router.replace(redirectTo);
    else if (!allowed) router.replace('/access-denied');
  }, [hasInitialized, isLoading, authenticated, allowed, redirectTo, router]);

  // Do not mount children (or start their effects) until both session and
  // role have been verified. AuthSession restores the session once globally.
  if (!hasInitialized || isLoading || !authenticated || !allowed) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50" aria-busy="true">
        <Loading size="lg" text="Checking your account…" />
      </div>
    );
  }

  return <>{children}</>;
}
