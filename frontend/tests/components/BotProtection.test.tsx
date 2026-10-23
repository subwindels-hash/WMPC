import { act, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import BotProtection, { useBotChallenge } from '@/components/auth/BotProtection';
import { getPublicAuthProviders, type BotChallenge, type PublicAuthProviders } from '@/lib/authProviders';

// ---------------------------------------------------------------------------
// Bot protection widget.
//
// Two invariants:
//   · the browser never chooses a provider — it renders whatever single
//     challenge the server returned for that form, and nothing when there is
//     none;
//   · a visible success flag from the widget is not a verification result: the
//     component only ever hands the token to the backend, which decides.
// ---------------------------------------------------------------------------

vi.mock('@/lib/authProviders', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/authProviders')>();
  return { ...actual, getPublicAuthProviders: vi.fn() };
});

const renderWidget = vi.fn();
vi.mock('@/lib/botProtectionClient', () => ({
  loadProviderScript: vi.fn().mockResolvedValue(undefined),
  renderChallengeWidget: (...args: unknown[]) => {
    renderWidget(...args);
    const container = args[1] as HTMLElement;
    container.innerHTML = '<div data-testid="rendered-widget" />';
    return () => {};
  },
  executeSilentChallenge: vi.fn(async () => 'silent-token'),
}));

const providersWith = (forms: Partial<Record<'login' | 'register' | 'password_reset', BotChallenge | null>>): PublicAuthProviders => ({
  socialLogin: {
    google: { enabled: false, label: 'Google Login' },
    apple: { enabled: false, label: 'Apple Login' },
  },
  botProtection: {
    forms: { login: null, register: null, password_reset: null, ...forms },
  },
});

function Harness({ form }: { form: 'login' | 'register' | 'password_reset' }) {
  const controller = useBotChallenge(form);
  const [token, setToken] = useState('none');
  const [failure, setFailure] = useState('none');
  return (
    <div>
      <BotProtection controller={controller} />
      <button
        onClick={async () => {
          try {
            setToken((await controller.getToken()) ?? 'undefined');
          } catch (error) {
            setFailure((error as Error).message);
          }
        }}
      >
        submit
      </button>
      <output data-testid="token">{token}</output>
      <output data-testid="failure">{failure}</output>
    </div>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('bot protection widget', () => {
  it('renders nothing and yields no token when the form is unprotected', async () => {
    vi.mocked(getPublicAuthProviders).mockResolvedValue(providersWith({}));
    render(<Harness form="login" />);
    await waitFor(() => expect(getPublicAuthProviders).toHaveBeenCalled());
    expect(screen.queryByTestId('bot-protection')).toBeNull();
    await act(async () => {
      screen.getByRole('button', { name: 'submit' }).click();
    });
    expect(screen.getByTestId('token')).toHaveTextContent('undefined');
  });

  it('renders exactly one widget even when both providers are enabled server-side', async () => {
    // The backend applies its precedence and returns one entry per form; the
    // client renders that entry and nothing else.
    vi.mocked(getPublicAuthProviders).mockResolvedValue(
      providersWith({
        login: { provider: 'recaptcha', siteKey: 'recaptcha-key', version: 'v2' },
        register: { provider: 'recaptcha', siteKey: 'recaptcha-key', version: 'v2' },
      }),
    );
    render(<Harness form="login" />);
    await screen.findByTestId('bot-protection');
    expect(screen.getAllByTestId('bot-protection')).toHaveLength(1);
    expect(screen.getByTestId('bot-protection')).toHaveAttribute('data-provider', 'recaptcha');
    expect(renderWidget).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('turnstile-widget')).toBeNull();
  });

  it('requires an interactive token before submitting a Turnstile-protected form', async () => {
    vi.mocked(getPublicAuthProviders).mockResolvedValue(
      providersWith({ login: { provider: 'turnstile', siteKey: 'turnstile-key' } }),
    );
    render(<Harness form="login" />);
    await screen.findByTestId('bot-protection');
    expect(screen.getByTestId('bot-protection')).toHaveAttribute('data-provider', 'turnstile');

    await act(async () => {
      screen.getByRole('button', { name: 'submit' }).click();
    });
    expect(screen.getByTestId('failure')).toHaveTextContent(/complete the verification challenge/i);

    // The widget callback is the only source of the token.
    const heightCalls = renderWidget.mock.calls;
    const handlers = heightCalls[0][2] as { onToken: (token: string) => void };
    await act(async () => {
      handlers.onToken('turnstile-token');
    });
    await act(async () => {
      screen.getByRole('button', { name: 'submit' }).click();
    });
    expect(screen.getByTestId('token')).toHaveTextContent('turnstile-token');
  });

  it('executes an invisible v3 challenge on demand rather than rendering a widget', async () => {
    vi.mocked(getPublicAuthProviders).mockResolvedValue(
      providersWith({ login: { provider: 'recaptcha', siteKey: 'recaptcha-key', version: 'v3', action: 'wmpc_auth_login' } }),
    );
    render(<Harness form="login" />);
    await screen.findByTestId('bot-protection');
    expect(screen.queryByTestId('recaptcha-widget')).toBeNull();
    expect(screen.getByText(/protected by reCAPTCHA/)).toBeInTheDocument();

    await act(async () => {
      screen.getByRole('button', { name: 'submit' }).click();
    });
    await waitFor(() => expect(screen.getByTestId('token')).toHaveTextContent('silent-token'));
  });
});
