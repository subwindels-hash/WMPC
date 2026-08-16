'use client';

import { useRouter } from 'next/navigation';
import { useSelector } from 'react-redux';
import { RootState } from '@/store';
import { DASHBOARD_ROUTES } from '@/lib/constants';
import Button from '@/components/ui/Button';

export default function AccessDeniedPage() {
  const router = useRouter();
  const { user } = useSelector((state: RootState) => state.auth);

  const handleGoHome = () => {
    if (user?.roleName) {
      router.push(DASHBOARD_ROUTES[user.roleName] || '/dashboard');
    } else {
      router.push('/portal');
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <div className="text-center max-w-md">
        <div className="mx-auto w-20 h-20 bg-red-100 rounded-full flex items-center justify-center mb-6">
          <span className="text-4xl">🚫</span>
        </div>
        <h1 className="text-3xl font-bold text-gray-900 mb-2">403 — Access Denied</h1>
        <p className="text-gray-500 mb-6">
          You don&apos;t have permission to access this page.
          {user?.roleName && (
            <> Your current role is <strong>{user.roleName}</strong>.</>
          )}
        </p>
        <p className="text-sm text-gray-400 mb-8">
          If you believe this is an error, contact your administrator.
        </p>
        <Button onClick={handleGoHome}>
          Go to my dashboard
        </Button>
      </div>
    </div>
  );
}