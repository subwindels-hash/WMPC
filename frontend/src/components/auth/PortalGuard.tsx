'use client';

import { ReactNode, useEffect } from 'react';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import { useRouter } from 'next/navigation';
import { DASHBOARD_ROUTES, ROLE_LABELS } from '@/lib/constants';
import Loading from '@/components/ui/Loading';

interface PortalGuardProps {
  children: ReactNode;
  requiredRole: string;
  fallbackRoute?: string;
}

export default function PortalGuard({ children, requiredRole, fallbackRoute }: PortalGuardProps) {
  const { user, isAuthenticated, isLoading, hasInitialized } = useSelector(
    (state: RootState) => state.auth
  );
  const router = useRouter();
  const authenticated = isAuthenticated && Boolean(user);
  const allowed = user?.roleName === requiredRole;

  useEffect(() => {
    if (!hasInitialized || isLoading) return;
    if (!authenticated) {
      const portalSlug = requiredRole.toLowerCase().replaceAll('_', '-');
      router.replace(fallbackRoute || `/${portalSlug}/login`);
    } else if (!allowed && user) {
      router.replace(DASHBOARD_ROUTES[user.roleName] || '/dashboard');
    }
  }, [hasInitialized, isLoading, authenticated, allowed, user, requiredRole, fallbackRoute, router]);

  if (!hasInitialized || isLoading || !authenticated || !allowed) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50" aria-busy="true">
        <Loading size="lg" text={`Checking ${ROLE_LABELS[requiredRole] || requiredRole} access…`} />
      </div>
    );
  }

  return <>{children}</>;
}
