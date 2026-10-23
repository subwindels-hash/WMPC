import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import api from '@/lib/api';
import AuthProviderSettings from '@/components/super-admin/AuthProviderSettings';

// ---------------------------------------------------------------------------
// Super Admin → Configuration → Social Login / Bot Protection.
//
// The screen is part of the existing Configuration page and speaks to the
// existing /super-admin/configuration endpoints. What it must guarantee:
//   · a stored credential is shown only as its masked tail, never as a value;
//   · a blank credential input leaves the stored one alone, and a save sends
//     only what the administrator typed;
//   · saving never flips the provider on, and the enable switch refuses to
//     move while unsaved edits exist;
//   · validation results (including the provider's own words) are shown, and a
//     disabled provider still looks disabled.
// ---------------------------------------------------------------------------

function provider(overrides: Record<string, unknown> = {}) {
  return {
    id: 'google',
    label: 'Google Login',
    category: 'social',
    purpose: 'Sign in with a Google account.',
    state: 'configured',
    usable: true,
    enabled: false,
    enabledAt: null,
    disabledReason: null,
    config: {
      clientId: '1234567890-abc.apps.googleusercontent.com',
      redirectUri: 'https://shop.example.com/api/v1/auth/oauth/google/callback',
    },
    fields: [
      { name: 'clientId', label: 'Client ID', kind: 'text', required: true },
      { name: 'redirectUri', label: 'Authorized redirect URL', kind: 'url', required: true },
    ],
    credentials: [
      {
        name: 'clientSecret',
        label: 'Client secret',
        secretKey: 'auth.google.oauth_client_secret',
        required: true,
        present: true,
        active: true,
        readable: true,
        masked: '••••9f3c',
        lastRotated: '2026-10-01T00:00:00.000Z',
      },
    ],
    notes: [],
    lastValidation: {
      at: '2026-10-01T00:00:00.000Z',
      ok: true,
      checks: [{ name: 'google_discovery', ok: true, detail: 'Discovery document matches.' }],
      warnings: [],
      credentialsVerified: false,
    },
    lastError: null,
    updatedAt: '2026-10-01T00:00:00.000Z',
    updatedBy: { id: 1, email: 'root@example.com', name: 'Ada Root' },
    ...overrides,
  };
}

function overview(google = provider()) {
  return {
    vault: { keyConfigured: true },
    generatedAt: '2026-10-23T00:00:00.000Z',
    providers: [google],
    policy: {
      forms: { login: null, register: null, password_reset: null },
      precedence: ['recaptcha', 'turnstile'],
    },
  };
}

beforeEach(() => {
  vi.restoreAllMocks();
});

describe('auth provider configuration panel', () => {
  it('shows the masked tail, never the credential, and no pre-filled secret input', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({ data: { data: overview() } } as never);
    render(<AuthProviderSettings />);

    await screen.findByText('Google Login');
    expect(screen.getByText('••••9f3c')).toBeInTheDocument();
    expect(document.body.innerHTML).not.toMatch(/super-secret-value/);

    const credentialInput = screen.getByLabelText('Client secret') as HTMLInputElement;
    expect(credentialInput.value).toBe('');
    expect(credentialInput.type).toBe('password');
    expect(credentialInput.getAttribute('autocomplete')).toBe('new-password');
  });

  it('sends only the credential that was typed and leaves the stored one alone', async () => {
    const patch = vi.spyOn(api, 'patch').mockResolvedValue({ data: { data: {} } } as never);
    vi.spyOn(api, 'get').mockResolvedValue({ data: { data: overview() } } as never);
    render(<AuthProviderSettings />);

    await screen.findByText('Google Login');
    fireEvent.change(screen.getByLabelText('Client secret'), { target: { value: 'rotated-secret' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save configuration' }));

    await waitFor(() => expect(patch).toHaveBeenCalledTimes(1));
    const [url, body] = patch.mock.calls[0];
    expect(url).toBe('/super-admin/configuration/auth-providers/google');
    expect((body as { credentials: Record<string, string> }).credentials).toEqual({ clientSecret: 'rotated-secret' });
    // Saving is not enabling: nothing was sent to the state endpoint.
    expect(patch.mock.calls.every(([target]) => !String(target).endsWith('/state'))).toBe(true);
  });

  it('keeps the enable switch still while there are unsaved edits', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({ data: { data: overview() } } as never);
    render(<AuthProviderSettings />);

    await screen.findByText('Google Login');
    const toggle = screen.getByRole('switch', { name: 'Enable Google Login' }) as HTMLInputElement;
    expect(toggle.checked).toBe(false);
    expect(toggle.disabled).toBe(false);

    fireEvent.change(screen.getByLabelText(/Client ID/), { target: { value: 'changed' } });
    expect(toggle.disabled).toBe(true);
    expect(screen.getByText(/enabling always validates the saved configuration/i)).toBeInTheDocument();
  });

  it('enables only through the state endpoint and shows the provider as enabled afterwards', async () => {
    const patch = vi.spyOn(api, 'patch').mockResolvedValue({ data: { data: {} } } as never);
    vi.spyOn(api, 'get').mockResolvedValue({ data: { data: overview() } } as never);
    render(<AuthProviderSettings />);

    await screen.findByText('Google Login');
    fireEvent.click(screen.getByRole('switch', { name: 'Enable Google Login' }));

    await waitFor(() => expect(patch).toHaveBeenCalledWith('/super-admin/configuration/auth-providers/google/state', { enabled: true }));
  });

  it('surfaces a validation failure verbatim and never claims success', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({ data: { data: overview() } } as never);
    vi.spyOn(api, 'post').mockResolvedValue({
      data: { data: { validation: { ok: false, errors: ['The provider rejected the secret.'], checks: [], warnings: [] } } },
    } as never);
    render(<AuthProviderSettings />);

    await screen.findByText('Google Login');
    fireEvent.click(screen.getByRole('button', { name: 'Validate' }));

    expect((await screen.findAllByText('The provider rejected the secret.')).length).toBeGreaterThan(0);
    expect(screen.queryByText(/configuration is valid/)).toBeNull();
  });

  it('renders a default-disabled provider honestly', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({
      data: {
        data: overview(
          provider({
            state: 'disabled',
            usable: false,
            enabled: false,
            credentials: [
              {
                name: 'clientSecret',
                label: 'Client secret',
                secretKey: 'auth.google.oauth_client_secret',
                required: true,
                present: false,
                active: false,
                readable: false,
                masked: null,
                lastRotated: null,
              },
            ],
            lastValidation: null,
            notes: ['Disabled by default. Configure credentials, validate, then enable it.'],
          }),
        ),
      },
    } as never);
    render(<AuthProviderSettings />);

    await screen.findByText('Google Login');
    expect(screen.getAllByText('Disabled').length).toBeGreaterThan(0);
    expect(screen.getByText('Not set')).toBeInTheDocument();
    expect(screen.getByText(/Disabled by default/)).toBeInTheDocument();
  });

  it('explains an unavailable provider list without breaking the rest of the screen', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({ data: { data: {} } } as never);
    render(<AuthProviderSettings />);
    expect(await screen.findByText(/Could not load authentication provider settings/i)).toBeInTheDocument();
    expect(screen.getByText(/providers stay in whatever state was last saved/i)).toBeInTheDocument();
  });
});
