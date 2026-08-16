'use client';

import { useState, FormEvent, useEffect } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useRouter } from 'next/navigation';
import { useDispatch } from 'react-redux';
import { setRedirectTo } from '@/store/authSlice';
import { DASHBOARD_ROUTES, ROLE_LABELS } from '@/lib/constants';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Alert from '@/components/ui/Alert';
import Link from 'next/link';

interface PortalLoginFormProps {
  portalRole: string;
  title?: string;
  description?: string;
  icon?: string;
  accentColor?: string;
}

export default function PortalLoginForm({
  portalRole,
  title,
  description,
  icon,
  accentColor = 'primary',
}: PortalLoginFormProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { login, isLoading, error, clearError } = useAuth();
  const router = useRouter();
  const dispatch = useDispatch();

  const roleLabel = ROLE_LABELS[portalRole] || portalRole;
  const displayTitle = title || `${roleLabel} Sign In`;
  const displayDescription = description || `Sign in to your ${roleLabel.toLowerCase()} account`;
  const displayIcon = icon || (portalRole === 'SUPER_ADMIN' ? '🔐' : portalRole === 'ADMIN' ? '⚙️' : portalRole === 'CONTROL_ADMIN' ? '🛡️' : portalRole === 'VENDOR' ? '🏪' : portalRole === 'DELIVERY' ? '🚚' : '🛍️');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    clearError();

    // Set the expected redirect BEFORE the login call
    dispatch(setRedirectTo(DASHBOARD_ROUTES[portalRole] || '/dashboard'));

    const result = await login({ email, password });
    if (result.meta?.requestStatus === 'fulfilled') {
      const userRole = (result.payload as any)?.user?.roleName;
      // Verify role matches the portal they tried to access
      const allowedPortals: Record<string, string[]> = {
        CUSTOMER: ['CUSTOMER'],
        VENDOR: ['VENDOR'],
        ADMIN: ['ADMIN'],
        SUPER_ADMIN: ['SUPER_ADMIN'],
        CONTROL_ADMIN: ['CONTROL_ADMIN'],
        DELIVERY: ['DELIVERY'],
      };

      const allowed = allowedPortals[portalRole] || [];

      if (!allowed.includes(userRole)) {
        // Role mismatch — redirect to the correct portal
        const correctRoute = DASHBOARD_ROUTES[userRole] || '/portal';
        router.push(correctRoute);
        return;
      }

      // Success — go to the role-appropriate dashboard
      router.push(DASHBOARD_ROUTES[userRole] || '/dashboard');
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <Link href="/portal" className="inline-block">
            <div className={`mx-auto h-12 w-12 bg-${accentColor}-600 rounded-xl flex items-center justify-center`}>
              <span className="text-white font-bold text-xl">W</span>
            </div>
          </Link>
          <h1 className="mt-4 text-2xl font-bold text-gray-900">{displayTitle}</h1>
          <p className="mt-2 text-sm text-gray-500">
            {displayDescription}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
          {error && (
            <Alert variant="error" className="mb-4" onClose={clearError}>
              {error}
            </Alert>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              id="email"
              label="Email address"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
              autoComplete="email"
            />
            <Input
              id="password"
              label="Password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
              autoComplete="current-password"
            />

            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" className="rounded border-gray-300" />
                <span className="text-gray-600">Remember me</span>
              </label>
              <a href="/forgot-password" className="text-sm text-primary-600 hover:text-primary-700">
                Forgot password?
              </a>
            </div>

            <Button type="submit" isLoading={isLoading} className="w-full">
              Sign in as {roleLabel}
            </Button>
          </form>

          <div className="mt-6 pt-4 border-t border-gray-100 text-center">
            <Link href="/portal" className="text-sm text-gray-500 hover:text-gray-700">
              ← Choose a different portal
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}