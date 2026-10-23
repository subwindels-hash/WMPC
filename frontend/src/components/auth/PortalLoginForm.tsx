'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useDispatch } from 'react-redux';
import { useAuth } from '@/hooks/useAuth';
import { setRedirectTo } from '@/store/authSlice';
import { DASHBOARD_ROUTES, ROLE_LABELS } from '@/lib/constants';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Alert from '@/components/ui/Alert';
import { BrandLockup } from '@/components/brand/BrandLogo';
import api from '@/lib/api';
import SocialLoginButtons from '@/components/auth/SocialLoginButtons';
import BotProtection, { useBotChallenge } from '@/components/auth/BotProtection';
import { oauthErrorMessage } from '@/lib/authProviders';
export { default as StandardLoginForm } from './LoginForm';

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
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [isBootstrapMode, setIsBootstrapMode] = useState(false);
  const [bootstrapError, setBootstrapError] = useState<string | null>(null);
  const [bootstrapSubmitting, setBootstrapSubmitting] = useState(false);
  const [challengeError, setChallengeError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const { login, isLoading, error, clearError } = useAuth();
  const bot = useBotChallenge('login');
  const router = useRouter();
  const dispatch = useDispatch();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const oauth = oauthErrorMessage(params.get('oauth_error'));
    if (oauth) setNotice(oauth);
    else if (params.get('registered') === '1') setNotice('Your account was created. Please sign in to continue.');
  }, []);

  const isAdminRole = ['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'].includes(portalRole);
  const isSuperAdminPortal = portalRole === 'SUPER_ADMIN';

  const roleLabel = ROLE_LABELS[portalRole] || portalRole;
  const displayTitle = isBootstrapMode ? 'First Super Admin Sign-Up' : (title || `${roleLabel} sign in`);
  const displayDescription = isBootstrapMode
    ? 'Initialize the first Super Admin account, then manually create Admin and Control Admin accounts.'
    : (description || `Sign in to your ${roleLabel.toLowerCase()} account`);
  const displayIcon = icon || ROLE_ICONS[portalRole] || '🛍️';

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    clearError();
    setBootstrapError(null);

    if (isSuperAdminPortal && isBootstrapMode) {
      setBootstrapSubmitting(true);
      try {
        const response = await api.post('/auth/register', {
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          email: email.trim(),
          password,
          bootstrapFirstSuperAdmin: true,
        });
        if (response.data?.success === false) {
          setBootstrapError(response.data?.error?.message || 'Initial Super Admin setup was not accepted.');
          return;
        }
      } catch (requestError) {
        const message = (requestError as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
        setBootstrapError(message || 'Unable to initialize Super Admin. If an account already exists, sign in and create additional admins manually.');
        return;
      } finally {
        setBootstrapSubmitting(false);
      }
    }

    dispatch(setRedirectTo(DASHBOARD_ROUTES[portalRole] || '/dashboard'));

    // First-run Super Admin bootstrap is exempt from bot protection on the
    // server (a broken challenge must never lock a fresh install out), so it
    // is exempt here too.
    let captchaToken: string | undefined;
    if (!(isSuperAdminPortal && isBootstrapMode)) {
      try {
        captchaToken = await bot.getToken();
      } catch (challengeFailure) {
        setChallengeError((challengeFailure as Error).message);
        return;
      }
    }

    const result = await login({ email, password, ...(captchaToken ? { captchaToken } : {}) });

    if (result.meta?.requestStatus !== 'fulfilled') {
      bot.reset();
      return;
    }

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

  const showDemoHints = process.env.NODE_ENV !== 'production' && portalRole !== 'CUSTOMER';

  const demoAccounts: Record<string, { email: string; password: string; label: string }> = {
    CUSTOMER: { email: 'customer@windels.test', password: 'Password123!', label: 'Customer' },
    VENDOR: { email: 'vendor@windels.test', password: 'Password123!', label: 'Vendor' },
    ADMIN: { email: 'admin@windels.test', password: 'Password123!', label: 'Admin' },
    SUPER_ADMIN: { email: 'superadmin@windels.test', password: 'Password123!', label: 'Super Admin' },
    DELIVERY: { email: 'delivery@windels.test', password: 'Password123!', label: 'Delivery' },
  };
  const demoForThisPortal = demoAccounts[portalRole];

  function fillDemo() {
    if (!demoForThisPortal) return;
    setEmail(demoForThisPortal.email);
    setPassword(demoForThisPortal.password);
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-gray-50 px-4 py-10">

      <div className="relative w-full max-w-md">
        <div className="text-center">
          <Link href="/" className="inline-flex items-center" aria-label="Windels Marketplace Community home">
            <BrandLockup className="h-10" priority />
          </Link>
          <h1 className="mt-6 text-2xl font-black text-gray-900">{displayTitle}</h1>
          <p className="mt-2 text-sm text-gray-500">{displayDescription}</p>
        </div>

        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
          <div className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200">
            <span aria-hidden="true">{displayIcon}</span>
            <span>{roleLabel} account</span>
            <span className="ml-auto h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
            <span className="text-emerald-700">Secure connection</span>
          </div>

          {isSuperAdminPortal && (
            <div className="mt-3 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  setIsBootstrapMode(false);
                  setBootstrapError(null);
                }}
                className={`rounded-lg py-1.5 transition ${
                  !isBootstrapMode ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsBootstrapMode(true);
                  setBootstrapError(null);
                }}
                className={`rounded-lg py-1.5 transition ${
                  isBootstrapMode ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                First Super Admin Sign-Up
              </button>
            </div>
          )}

          {notice && (
            <Alert variant="info" className="mt-4" onClose={() => setNotice(null)}>
              {notice}
            </Alert>
          )}

          {(error || bootstrapError || challengeError) && (
            <Alert
              variant="error"
              className="mt-4"
              onClose={() => {
                clearError();
                setBootstrapError(null);
                setChallengeError(null);
              }}
            >
              {bootstrapError || challengeError || error}
            </Alert>
          )}

          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            {isSuperAdminPortal && isBootstrapMode && (
              <div className="grid grid-cols-2 gap-3">
                <Input
                  id="firstName"
                  label="First name"
                  value={firstName}
                  onChange={(event) => setFirstName(event.target.value)}
                  placeholder="First name"
                  required
                />
                <Input
                  id="lastName"
                  label="Last name"
                  value={lastName}
                  onChange={(event) => setLastName(event.target.value)}
                  placeholder="Last name"
                  required
                />
              </div>
            )}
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
              minLength={8}
              autoComplete="current-password"
            />

            <div className="flex items-center justify-between gap-2">
              <label htmlFor="remember-me" className="flex cursor-pointer items-center gap-2 text-xs text-slate-600">
                <input id="remember-me" type="checkbox" className="h-3.5 w-3.5 rounded border-slate-300 text-primary-600 focus:ring-primary-500" />
                Remember me
              </label>
              <Link href="/forgot-password" className="text-xs font-semibold text-primary-700 hover:underline">
                Forgot password?
              </Link>
            </div>

            <BotProtection controller={bot} />

            <Button type="submit" isLoading={isLoading || bootstrapSubmitting} className="w-full">
              {isSuperAdminPortal && isBootstrapMode ? 'Create First Super Admin & Sign In' : 'Sign in'}
            </Button>
          </form>

          {/* Social sign-in is for customer / vendor / delivery portals only.
              Staff portals (Admin, Control Admin, Super Admin) keep password +
              TOTP only — a social identity must never reach a staff surface. */}
          {!isAdminRole && <SocialLoginButtons />}

          {!isAdminRole ? (
            <p className="mt-4 text-center text-[11px] text-slate-500">
              New to WMPC?{' '}
              <Link href="/register" className="font-bold text-primary-700 hover:underline">Create a free account</Link>
            </p>
          ) : (
            <p className="mt-4 text-center text-[11px] text-slate-500">
              {isSuperAdminPortal
                ? 'Only the first Super Admin can sign up here. All other admins are created manually in the Super Admin Dashboard.'
                : 'Admin & Control Admin accounts cannot self-register — they are created manually by the Super Admin.'}
            </p>
          )}

          <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4 text-[11px]">
            <Link href="/" className="font-semibold text-slate-500 hover:text-primary-700">← Back to marketplace</Link>
            <Link
              href={isAdminRole ? '/admin' : '/portal'}
              className="font-semibold text-slate-500 hover:text-primary-700"
            >
              {isAdminRole ? 'Admin portals' : 'Other portals'}
            </Link>
          </div>
        </div>

        {showDemoHints && demoForThisPortal && (
          <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-white p-4">
            <p className="text-xs font-bold text-slate-700">Demo login for {demoForThisPortal.label}</p>
            <p className="mt-1 text-[11px] leading-4 text-slate-500">
              Use this demo account to explore the {demoForThisPortal.label.toLowerCase()} dashboard and see everything:
            </p>
            <div className="mt-2 rounded-lg bg-slate-50 p-2.5 font-mono text-[11px] leading-4 text-slate-700">
              <div>Email: {demoForThisPortal.email}</div>
              <div>Password: {demoForThisPortal.password}</div>
            </div>
            <button
              type="button"
              onClick={fillDemo}
              className="mt-2 w-full rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Fill demo credentials
            </button>
            <p className="mt-2 text-[10px] leading-4 text-slate-400">
              All demo accounts share the same password. After signing in, you’ll land on the {demoForThisPortal.label} dashboard.
            </p>
          </div>
        )}

        {showDemoHints && !demoForThisPortal && (
          <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-white p-4">
            <p className="text-xs font-bold text-slate-700">Demo accounts</p>
            <div className="mt-2 space-y-1 font-mono text-[11px] text-slate-600">
              <div>Customer: customer@windels.test / Password123!</div>
              <div>Vendor: vendor@windels.test / Password123!</div>
              <div>Admin: admin@windels.test / Password123!</div>
              <div>Super Admin: superadmin@windels.test / Password123!</div>
              <div>Delivery: delivery@windels.test / Password123!</div>
            </div>
          </div>
        )}

        <p className="mt-5 text-center text-[10px] leading-4 text-slate-500">
          Protected by encryption and monitored for fraud. WMPC will never ask for your password or one-time code by
          email or chat.
        </p>
      </div>
    </main>
  );
}
