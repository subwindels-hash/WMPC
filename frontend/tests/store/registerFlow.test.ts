import { beforeEach, describe, expect, it, vi } from 'vitest';
import { configureStore } from '@reduxjs/toolkit';
import api from '@/lib/api';
import authReducer, { register } from '@/store/authSlice';
import { getPublicAuthProviders, resetPublicAuthProvidersCache, type BotChallenge } from '@/lib/authProviders';
import { executeSilentChallenge } from '@/lib/botProtectionClient';

// ---------------------------------------------------------------------------
// Registration with server-enforced bot protection.
//
// Registering and signing in are two requests. The account is created by the
// first; nothing about the second may be reported as "registration failed".
// A v3 challenge can be re-minted silently, a v2/Turnstile widget cannot — in
// that case the visitor is sent to /login?registered=1 with a success notice.
// ---------------------------------------------------------------------------

vi.mock('@/lib/authProviders', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/authProviders')>();
  return { ...actual, getPublicAuthProviders: vi.fn() };
});

vi.mock('@/lib/botProtectionClient', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/botProtectionClient')>();
  return { ...actual, executeSilentChallenge: vi.fn() };
});

const LOGIN_CHALLENGE: BotChallenge = { provider: 'turnstile', siteKey: 'turnstile-key' };

function providers(login: BotChallenge | null) {
  return {
    socialLogin: {
      google: { enabled: false, label: 'Google Login' },
      apple: { enabled: false, label: 'Apple Login' },
    },
    botProtection: { forms: { login, register: null, password_reset: null } },
  };
}

function makeStore() {
  return configureStore({ reducer: { auth: authReducer } });
}

/** Dispatch the thunk and unwrap it, with the store's generic dispatch narrowed. */
async function runRegister(): Promise<RegisterOutcome> {
  const pending = makeStore().dispatch(register(INPUT) as never) as unknown as {
    unwrap: () => Promise<RegisterOutcome>;
  };
  return pending.unwrap();
}

type RegisterOutcome = { user: { id: number; roleName?: string } | null; redirectTo: string };

const INPUT = {
  email: 'new.customer@example.com',
  password: 'Str0ngPassw0rd!',
  firstName: 'Ada',
  lastName: 'Okafor',
  phone: '+2348012345678',
  roleName: 'CUSTOMER' as const,
};

beforeEach(() => {
  vi.restoreAllMocks();
  resetPublicAuthProvidersCache();
  localStorage.clear();
  // Module mocks keep their last implementation across tests unless reset
  // explicitly; a silent challenge is the default (no login challenge at all).
  vi.mocked(executeSilentChallenge).mockResolvedValue(null);
});

describe('register thunk', () => {
  it('sends the challenge token it was given for the registration itself', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue({ data: { data: { id: 1 } } } as never);
    vi.mocked(getPublicAuthProviders).mockResolvedValue(providers(null) as never);

    await makeStore().dispatch(register({ ...INPUT, captchaToken: 'register-token' }) as never);

    const [url, body] = post.mock.calls[0];
    expect(url).toBe('/auth/register');
    expect((body as { captchaToken: string }).captchaToken).toBe('register-token');
  });

  it('signs in silently with a v3 token and stores the session', async () => {
    const post = vi
      .spyOn(api, 'post')
      .mockResolvedValueOnce({ data: { data: { id: 1 } } } as never)
      .mockResolvedValueOnce({
        data: {
          data: {
            accessToken: 'access',
            refreshToken: 'refresh',
            user: { id: 7, roleName: 'VENDOR', email: INPUT.email },
          },
        },
      } as never);
    vi.mocked(getPublicAuthProviders).mockResolvedValue(
      providers({ provider: 'recaptcha', siteKey: 'k', version: 'v3', action: 'wmpc_auth_login' }) as never,
    );
    vi.mocked(executeSilentChallenge).mockResolvedValue('v3-token');

    const result = await runRegister();

    expect(post).toHaveBeenCalledTimes(2);
    expect(post.mock.calls[1][0]).toBe('/auth/login');
    expect((post.mock.calls[1][1] as { captchaToken: string }).captchaToken).toBe('v3-token');
    expect(result).toMatchObject({ user: { id: 7 }, redirectTo: '/vendor/onboarding' });
    expect(localStorage.getItem('wmpc_access_token')).toBe('access');
  });

  it('does not report a failure when an interactive login challenge blocks auto sign-in', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue({ data: { data: { id: 1 } } } as never);
    vi.mocked(getPublicAuthProviders).mockResolvedValue(providers(LOGIN_CHALLENGE) as never);

    const result = await runRegister();

    expect(result).toEqual({ user: null, redirectTo: '/login?registered=1' });
    // Only the registration request was made: the account exists.
    expect(post).toHaveBeenCalledTimes(1);
  });

  it('sends the visitor to sign in when the automatic login fails, without losing the account', async () => {
    vi.spyOn(api, 'post')
      .mockResolvedValueOnce({ data: { data: { id: 1 } } } as never)
      .mockRejectedValueOnce({ response: { data: { error: { message: 'CAPTCHA_REQUIRED' } } } } as never);
    vi.mocked(getPublicAuthProviders).mockResolvedValue(providers(null) as never);

    const result = await runRegister();
    expect(result).toEqual({ user: null, redirectTo: '/login?registered=1' });
  });

  it('still fails loudly when the registration request itself is rejected', async () => {
    vi.spyOn(api, 'post').mockRejectedValue({ response: { data: { error: { message: 'Email already registered' } } } } as never);
    vi.mocked(getPublicAuthProviders).mockResolvedValue(providers(null) as never);

    await expect(runRegister()).rejects.toBe('Email already registered');
  });
});
