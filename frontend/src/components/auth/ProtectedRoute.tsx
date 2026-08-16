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
}

export default function ProtectedRoute({ children, allowedRoles }: ProtectedRouteProps) {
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
      router.push('/portal');
    }
  }, [isAuthenticated, isLoading, dispatch, router]);

  useEffect(() => {
    if (isAuthenticated && user && allowedRoles) {
      if (!allowedRoles.includes(user.roleName)) {
        router.push('/dashboard');
      }
    }
  }, [isAuthenticated, user, allowedRoles, router]);

  if (isLoading || !isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loading size="lg" text="Loading..." />
      </div>
    );
  }

  return <>{children}</>;
}
