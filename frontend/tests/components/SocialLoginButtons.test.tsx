import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import SocialLoginButtons from '@/components/auth/SocialLoginButtons';
import { oauthStartUrl, safeRelativePath, type PublicAuthProviders } from '@/lib/authProviders';

// ---------------------------------------------------------------------------
// Social login buttons.
//
// The button is a plain link to the backend start endpoint, so the provider
// round trip happens without any JavaScript handling a credential. What the
// component must never do is render a provider the backend has not enabled.
// ---------------------------------------------------------------------------

function config(overrides: Partial<Record<'google' | 'apple', boolean>> = {}): PublicAuthProviders {
  return {
    socialLogin: {
      google: { enabled: overrides.google ?? false, label: 'Google Login' },
      apple: { enabled: overrides.apple ?? false, label: 'Apple Login' },
    },
    botProtection: { forms: { login: null, register: null, password_reset: null } },
  };
}

describe('social login buttons', () => {
  it('renders nothing when no provider is enabled (default installation)', () => {
    const { container } = render(<SocialLoginButtons providers={config()} />);
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.queryByText(/Continue with Google/)).toBeNull();
  });

  it('renders only the enabled provider', () => {
    render(<SocialLoginButtons providers={config({ apple: true })} />);
    expect(screen.getByRole('link', { name: /Continue with Apple/ })).toHaveAttribute(
      'href',
      '/api/v1/auth/oauth/apple/start',
    );
    expect(screen.queryByRole('link', { name: /Continue with Google/ })).toBeNull();
  });

  it('links to the backend start endpoint and carries a whitelisted relative redirect', () => {
    render(<SocialLoginButtons providers={config({ google: true, apple: true })} redirectTo="/orders?tab=open" />);
    const google = screen.getByRole('link', { name: /Continue with Google/ });
    expect(google).toHaveAttribute('href', '/api/v1/auth/oauth/google/start?redirect=%2Forders%3Ftab%3Dopen');
    expect(screen.getByRole('link', { name: /Continue with Apple/ })).toBeInTheDocument();
    // Nothing in the markup can carry a secret or a token.
    expect(document.body.innerHTML).not.toMatch(/client_secret|access_token|secret/i);
  });

  it('drops an absolute redirect instead of sending it to the provider', () => {
    expect(oauthStartUrl('google', 'https://attacker.example/steal')).toBe('/api/v1/auth/oauth/google/start');
    expect(oauthStartUrl('google', '//attacker.example')).toBe('/api/v1/auth/oauth/google/start');
    expect(safeRelativePath('/dashboard')).toBe('/dashboard');
  });
});
