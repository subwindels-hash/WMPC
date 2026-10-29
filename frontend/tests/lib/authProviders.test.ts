import { beforeEach, describe, expect, it, vi } from 'vitest';

const get = vi.fn();
vi.mock('@/lib/api', () => ({ default: { get: (...args: unknown[]) => get(...args) } }));

import { getPublicAuthProviders, resetPublicAuthProvidersCache } from '@/lib/authProviders';

function respondWith(data: unknown) {
  get.mockResolvedValue({ data: { data } });
}

describe('public auth providers', () => {
  beforeEach(() => {
    get.mockReset();
    resetPublicAuthProvidersCache();
  });

  it('keeps the server configuration when it is well formed', async () => {
    respondWith({
      socialLogin: { google: { enabled: true, label: 'Continue with Google' }, apple: { enabled: false, label: 'Apple' } },
      botProtection: { forms: { login: { provider: 'turnstile', siteKey: 'site-key' }, register: null, password_reset: null } },
    });

    const providers = await getPublicAuthProviders();

    expect(providers.socialLogin.google).toEqual({ enabled: true, label: 'Continue with Google' });
    expect(providers.botProtection.forms.login).toEqual({ provider: 'turnstile', siteKey: 'site-key' });
  });

  // Regression: the payload used to be passed straight through, so a body of `[]`
  // (or any object without `socialLogin`) made the sign-in pages throw
  // "Cannot read properties of undefined (reading 'google')" inside the enabled
  // filter and unmount the whole page with a client-side exception.
  it.each([
    ['an array', []],
    ['an empty object', {}],
    ['null', null],
    ['a string', 'unavailable'],
    ['an object with a non-object socialLogin', { socialLogin: 'google', botProtection: {} }],
  ])('degrades to no providers for %s instead of throwing', async (_label, payload) => {
    respondWith(payload);

    const providers = await getPublicAuthProviders();

    expect(providers.socialLogin.google.enabled).toBe(false);
    expect(providers.socialLogin.apple.enabled).toBe(false);
    expect(providers.botProtection.forms).toEqual({ login: null, register: null, password_reset: null });
    expect(() => providers.socialLogin.google.label).not.toThrow();
  });

  it('tolerates a null forms map while keeping the social providers that were configured', async () => {
    respondWith({ socialLogin: { google: { enabled: true, label: 'G' } }, botProtection: { forms: null } });

    const providers = await getPublicAuthProviders();

    expect(providers.socialLogin.google).toEqual({ enabled: true, label: 'G' });
    expect(providers.botProtection.forms).toEqual({ login: null, register: null, password_reset: null });
  });

  it('keeps partial configuration usable', async () => {
    respondWith({ socialLogin: { google: { enabled: true } }, botProtection: { forms: { login: null } } });

    const providers = await getPublicAuthProviders();

    expect(providers.socialLogin.google).toEqual({ enabled: true, label: 'Google Login' });
    expect(providers.socialLogin.apple).toEqual({ enabled: false, label: 'Apple Login' });
  });

  it('falls back to no providers when the request fails', async () => {
    get.mockRejectedValue(new Error('network down'));

    const providers = await getPublicAuthProviders();

    expect(providers.socialLogin.google.enabled).toBe(false);
    expect(providers.botProtection.forms.login).toBeNull();
  });
});
