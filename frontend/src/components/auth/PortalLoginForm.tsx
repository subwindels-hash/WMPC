'use client';

import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useDispatch } from 'react-redux';
import { useAuth } from '@/hooks/useAuth';
import { setRedirectTo } from '@/store/authSlice';
import { DASHBOARD_ROUTES, ROLE_LABELS } from '@/lib/constants';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Alert from '@/components/ui/Alert';

interface PortalLoginFormProps {
  portalRole: string;
  title?: string;
  description?: string;
  icon?: string;
  accentColor?: string;
}

const ROLE_ICONS: Record<string, string> = {
  CUSTOMER: '🛍️',
  VENDOR: '🏪',
  ADMIN: '⚙️',
  SUPER_ADMIN: '🔐',
  CONTROL_ADMIN: '🛡️',
  DELIVERY: '🚚',
};

/** Only relative, single-slash paths are accepted as post-login redirects. */
function safeRedirect(value: string | null): string | null {
  if (!value) return null;
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return null;
  return value;
}

export default function PortalLoginForm({
  portalRole,
  title,
  description,
  icon,
  accentColor = 'violet',
}: PortalLoginFormProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { login, isLoading, error, clearError } = useAuth();
  const router = useRouter();
  const dispatch = useDispatch();

  const roleLabel = ROLE_LABELS[portalRole] || portalRole;
  const displayTitle = title || `${roleLabel} sign in`;
  const displayDescription = description || `Sign in to your ${roleLabel.toLowerCase()} account`;
  const displayIcon = icon || ROLE_ICONS[portalRole] || '🛍️';

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    clearError();

    dispatch(setRedirectTo(DASHBOARD_ROUTES[portalRole] || '/dashboard'));
    const result = await login({ email, password });

    if (result.meta?.requestStatus !== 'fulfilled') return;

    const userRole = (result.payload as any)?.user?.roleName as string | undefined;
    const requested = safeRedirect(new URLSearchParams(window.location.search).get('redirect'));

    // A visitor who signed in on the customer portal and asked to return to
    // /wallet (or any other page) goes straight back there after login.
    if (requested && (!userRole || userRole === portalRole)) {
      router.replace(requested);
      return;
    }

    if (userRole && userRole !== portalRole) {
      router.replace(DASHBOARD_ROUTES[userRole] || '/dashboard');
      return;
    }

    router.replace(DASHBOARD_ROUTES[userRole ?? ''] || '/dashboard');
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-950 px-4 py-10">
      <div className="pointer-events-none absolute -left-32 top-0 h-80 w-80 rounded-full bg-violet-600/20 blur-3xl" aria-hidden="true" />
      <div className="pointer-events-none absolute -right-24 bottom-0 h-72 w-72 rounded-full bg-fuchsia-500/10 blur-3xl" aria-hidden="true" />

      <div className="relative w-full max-w-md">
        <div className="text-center">
          <Link href="/" className="inline-flex items-center gap-2.5" aria-label="Windels Marketplace Community home">
            <span className="flex h-12 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 via-indigo-500 to-fuchsia-500 px-3 text-xl font-black text-white">
              <span className="-mr-1 -rotate-12">W</span>
              <span className="rotate-12">W</span>
            </span>
            <span className="text-left">
              <strong className="block text-sm font-extrabold leading-none tracking-tight text-white">
                WINDELS <span className="text-violet-300">MARKETPLACE</span>
              </strong>
              <span className="mt-1 block text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                Shop. Sell. Succeed.
              </span>
            </span>
          </Link>
          <h1 className="mt-6 text-2xl font-black text-white">{displayTitle}</h1>
          <p className="mt-2 text-sm text-slate-400">{displayDescription}</p>
        </div>

        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
          <div className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200">
            <span aria-hidden="true">{displayIcon}</span>
            <span>{roleLabel} account</span>
            <span className="ml-auto h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
            <span className="text-emerald-700">Secure connection</span>
          </div>

          {error && (
            <Alert variant="error" className="mt-4" onClose={clearError}>
              {error}
            </Alert>
          )}

          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <Input
              id="email"
              label="Email address"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              required
              autoComplete="email"
            />
            <Input
              id="password"
              label="Password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Enter your password"
              required
              autoComplete="current-password"
            />

            <div className="flex items-center justify-between gap-2">
              <label htmlFor="remember-me" className="flex cursor-pointer items-center gap-2 text-xs text-slate-600">
                <input id="remember-me" type="checkbox" className="h-3.5 w-3.5 rounded border-slate-300 text-violet-600 focus:ring-violet-500" />
                Remember me
              </label>
              <Link href="/forgot-password" className="text-xs font-semibold text-violet-700 hover:underline">
                Forgot password?
              </Link>
            </div>

            <Button type="submit" isLoading={isLoading} className="w-full">
              Sign in
            </Button>
          </form>

          <p className="mt-4 text-center text-[11px] text-slate-500">
            New to WMPC?{' '}
            <Link href="/register" className="font-bold text-violet-700 hover:underline">Create a free account</Link>
          </p>

          <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4 text-[11px]">
            <Link href="/" className="font-semibold text-slate-500 hover:text-violet-700">← Back to marketplace</Link>
            <Link href="/portal" className="font-semibold text-slate-500 hover:text-violet-700">Other portals</Link>
          </div>
        </div>

        <p className="mt-5 text-center text-[10px] leading-4 text-slate-500">
          Protected by encryption and monitored for fraud. WMPC will never ask for your password or one-time code by
          email or chat.
        </p>
      </div>
    </main>
  );
}
