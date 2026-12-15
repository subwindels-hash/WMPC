'use client';

import { useEffect, useState, FormEvent, ReactNode } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useRouter } from 'next/navigation';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Alert from '@/components/ui/Alert';
import { BrandLockup } from '@/components/brand/BrandLogo';
import SocialLoginButtons from '@/components/auth/SocialLoginButtons';
import BotProtection, { useBotChallenge } from '@/components/auth/BotProtection';
import EmailVerificationNotice from '@/components/auth/EmailVerificationNotice';
import { oauthErrorMessage } from '@/lib/authProviders';

export default function LoginForm() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [challengeError, setChallengeError] = useState<string | null>(null);
  const [notice, setNotice] = useState<ReactNode | null>(null);
  const [redirectTo, setRedirectTo] = useState<string | null>(null);
  const { login, isLoading, error, clearError } = useAuth();
  const bot = useBotChallenge('login');
  const router = useRouter();

  useEffect(() => {
    // OAuth failures and "registered, please sign in" both arrive as query
    // parameters on this page; the codes are chosen server-side and are safe.
    const params = new URLSearchParams(window.location.search);
    setRedirectTo(params.get('redirect'));
    const oauth = oauthErrorMessage(params.get('oauth_error'));
    if (oauth) setNotice(oauth);
    else if (params.get('registered') === '1') {
      setNotice(<EmailVerificationNotice tone="inherit" showSignInHint />);
    }
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    clearError();
    setChallengeError(null);
    let captchaToken: string | undefined;
    try {
      captchaToken = await bot.getToken();
    } catch (challengeFailure) {
      setChallengeError((challengeFailure as Error).message);
      return;
    }
    const result = await login({ email, password, ...(captchaToken ? { captchaToken } : {}) });
    if (result.meta?.requestStatus === 'fulfilled') {
      const redirectTo = (result.payload as any)?.redirectTo || '/dashboard';
      router.push(redirectTo);
    } else {
      // Tokens are single-use: a rejected attempt needs a fresh challenge.
      bot.reset();
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="flex justify-center">
            <BrandLockup className="h-10" priority />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-gray-900">Welcome back</h1>
          <p className="mt-2 text-sm text-gray-500">
            Sign in to your WINDELS account
          </p>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
          {notice && (
            <Alert variant="info" className="mb-4" onClose={() => setNotice(null)}>
              {notice}
            </Alert>
          )}

          {(error || challengeError) && (
            <Alert
              variant="error"
              className="mb-4"
              onClose={() => {
                clearError();
                setChallengeError(null);
              }}
            >
              {challengeError || error}
            </Alert>
          )}

          <SocialLoginButtons redirectTo={redirectTo} />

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

            <BotProtection controller={bot} />

            <Button type="submit" isLoading={isLoading} className="w-full">
              Sign in
            </Button>
          </form>

          <div className="mt-6 text-center">
            <p className="text-sm text-gray-500">
              Don&apos;t have an account?{' '}
              <a href="/register" className="text-primary-600 hover:text-primary-700 font-medium">
                Sign up
              </a>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
