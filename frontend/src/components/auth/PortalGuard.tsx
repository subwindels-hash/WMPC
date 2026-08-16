'use client';

import { ReactNode, useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { RootState } from '@/store';
import { fetchProfile, logout } from '@/store/authSlice';
import { getAccessToken } from '@/lib/api';
import { useRouter, usePathname } from 'next/navigation';
import { DASHBOARD_ROUTES, ROLE_LABELS } from '@/lib/constants';
import Loading from '@/components/ui/Loading';

interface PortalGuardProps {
  children: ReactNode;
  requiredRole: string;
  fallbackRoute?: string;
}

export default function PortalGuard({ children, requiredRole, fallbackRoute }: PortalGuardProps) {
  const { user, isAuthenticated, isLoading } = useSelector(
    (state: RootState) => state.auth
  );
  const dispatch = useDispatch();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const token = getAccessToken();
    if (token && !isAuthenticated && !isLoading) {
      dispatch(fetchProfile() as any);
    } else if (!token && !isLoading) {
      // Redirect to the appropriate login for the portal
      const portalSlug = requiredRole.toLowerCase().replace('_', '-');
      router.push(`/${portalSlug}/login`);
    }
  }, [isAuthenticated, isLoading, dispatch, router, requiredRole]);

  // Role check — redirect to correct portal if wrong role
  useEffect(() => {
    if (isAuthenticated && user && !isLoading) {
      if (user.roleName !== requiredRole) {
        // User is in the wrong portal — redirect to their correct one
        const correctDashboard = DASHBOARD_ROUTES[user.roleName] || '/dashboard';
        router.push(correctDashboard);
      }
    }
  }, [isAuthenticated, user, isLoading, requiredRole, router]);

  if (isLoading || !isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <Loading size="lg" text={`Loading ${ROLE_LABELS[requiredRole] || requiredRole} Portal...`} />
      </div>
    );
  }

  // Double-check role on render (prevents flash of wrong content)
  if (user?.roleName !== requiredRole) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <Loading size="lg" text="Redirecting..." />
      </div>
    );
  }

  return <>{children}</>;
}