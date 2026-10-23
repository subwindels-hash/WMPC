'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useDispatch } from 'react-redux';
import api, { setTokens } from '@/lib/api';
import { fetchProfile } from '@/store/authSlice';
import { DASHBOARD_ROUTES } from '@/lib/constants';
import { safeRelativePath } from '@/lib/authProviders';
import Loading from '@/components/ui/Loading';
import Alert from '@/components/ui/Alert';

// ---------------------------------------------------------------------------
// OAuth return page
//
// The backend callback never puts tokens (or provider credentials) in a URL.
// It redirects here with a single-use, two-minute code; this page exchanges it
// over POST for the normal access/refresh pair, which is stored exactly the way
// password sign-in stores it.
//
// The code is removed from the address bar as soon as it has been read so it
// cannot be replayed from browser history or leak through a Referer header.
// ---------------------------------------------------------------------------

function OAuthCallbackInner() {
  const params = useSearchParams();
  const router = useRouter();
  const dispatch = useDispatch();
  const [error, setError] = useState<string | null>(null);
  const attempted = useRef(false);

  useEffect(() => {
    if (attempted.current) return;
    attempted.current = true;

    const code = params.get('code');
    const next = safeRelativePath(params.get('next'));
    if (code && typeof window !== 'undefined') {
      try {
        window.history.replaceState(null, '', window.location.pathname);
      } catch {
        // History may be unavailable in privacy mode; the exchange is still one-time.
      }
    }

    if (!code) {
      setError('This sign-in link is incomplete. Please try again.');
      return;
    }

    (async () => {
      try {
        const response = await api.post('/auth/oauth/exchange', { code });
        const data = response.data?.data as { accessToken?: string; refreshToken?: string; user?: { roleName?: string } };
        if (!data?.accessToken || !data?.refreshToken) throw new Error('The sign-in response was incomplete');
        setTokens(data.accessToken, data.refreshToken);
        dispatch(fetchProfile() as never);
        const destination = next ?? DASHBOARD_ROUTES[data.user?.roleName ?? ''] ?? '/dashboard';
        router.replace(destination);
      } catch (err) {
        const message =
          (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message ||
          'We could not complete sign-in with that provider. Please try again.';
        setError(message);
      }
    })();
  }, [params, router, dispatch]);

  if (error) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-gray-50 px-4">
        <div className="w-full max-w-md space-y-4">
          <Alert variant="error" title="Sign-in could not be completed">
            {error}
          </Alert>
          <Link href="/login" className="block text-center text-sm font-semibold text-primary-700 hover:underline">
            Back to sign in
          </Link>
        </div>
      </main>
    );
  }

  return <Loading text="Completing sign-in…" />;
}

export default function OAuthCallbackPage() {
  return (
    <Suspense fallback={<Loading text="Completing sign-in…" />}>
      <OAuthCallbackInner />
    </Suspense>
  );
}
