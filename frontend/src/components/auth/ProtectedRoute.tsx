'use client';

import { ReactNode, useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { RootState } from '@/store';
import { fetchProfile } from '@/store/authSlice';
import { getAccessToken } from '@/lib/api';
import { useRouter } from 'next/navigation';
import Loading from '@/components/ui/Loading';

interface ProtectedRouteProps {
  children: ReactNode;
  allowedRoles?: string[];
  /** Where signed-out visitors are sent. Defaults to the portal chooser. */
  redirectTo?: string;
}

export default function ProtectedRoute({ children, allowedRoles, redirectTo = '/portal' }: ProtectedRouteProps) {
  const { user, isAuthenticated, isLoading } = useSelector(
    (state: RootState) => state.auth
  );
  const dispatch = useDispatch();
  const router = useRouter();

  useEffect(() => {
    const token = getAccessToken();
    if (token && !isAuthenticated && !isLoading) {
      dispatch(fetchProfile() as any);
    } else if (!token && !isLoading) {
      router.replace(redirectTo);
    }
  }, [isAuthenticated, isLoading, dispatch, router, redirectTo]);

  useEffect(() => {
    if (isAuthenticated && user && allowedRoles) {
      if (!allowedRoles.includes(user.roleName)) {
        router.push('/dashboard');
      }
    }
  }, [isAuthenticated, user, allowedRoles, router]);

  if (isLoading || !isAuthenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50" aria-busy="true">
        <Loading size="lg" text="Checking your account…" />
      </div>
    );
  }

  return <>{children}</>;
}
