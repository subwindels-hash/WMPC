'use client';

import { useEffect, useState } from 'react';
import { getPublicAuthProviders, oauthStartUrl, type PublicAuthProviders, type SocialProviderId } from '@/lib/authProviders';

// ---------------------------------------------------------------------------
// Social login buttons
//
// Rendered ONLY for providers the backend reports as enabled and validated.
// On a fresh installation nothing is enabled, so this component renders
// nothing — no placeholder, no disabled button, no flash of Google branding.
// The start link is a full-page navigation to the backend, which redirects to
// the provider; no credential material passes through this component.
// ---------------------------------------------------------------------------

const LABELS: Record<SocialProviderId, string> = {
  google: 'Continue with Google',
  apple: 'Continue with Apple',
};

export default function SocialLoginButtons({
  redirectTo,
  providers,
}: {
  redirectTo?: string | null;
  /** Test/dashboard override; the component fetches when omitted. */
  providers?: PublicAuthProviders | null;
}) {
  const [config, setConfig] = useState<PublicAuthProviders | null>(providers ?? null);

  useEffect(() => {
    if (providers !== undefined) {
      setConfig(providers);
      return;
    }
    let active = true;
    getPublicAuthProviders()
      .then((value) => {
        if (active) setConfig(value);
      })
      .catch(() => {
        if (active) setConfig(null);
      });
    return () => {
      active = false;
    };
  }, [providers]);

  if (!config) return null;
  const enabled = (['google', 'apple'] as const).filter((id) => config.socialLogin[id]?.enabled);
  if (enabled.length === 0) return null;

  return (
    <div className="mt-4" data-testid="social-login-buttons">
      <div className="flex items-center gap-2 text-[11px] uppercase tracking-wide text-gray-400">
        <span className="h-px flex-1 bg-gray-200" />
        or
        <span className="h-px flex-1 bg-gray-200" />
      </div>
      <div className="mt-3 space-y-2">
        {enabled.map((id) => (
          <a
            key={id}
            href={oauthStartUrl(id, redirectTo)}
            data-provider={id}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 transition hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
          >
            <span aria-hidden="true">{id === 'google' ? 'G' : ''}</span>
            {LABELS[id]}
          </a>
        ))}
      </div>
    </div>
  );
}
