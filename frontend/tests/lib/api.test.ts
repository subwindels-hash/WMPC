import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import axios, { type InternalAxiosRequestConfig } from 'axios';
import api, { getAccessToken, getRefreshToken, setTokens, clearTokens } from '@/lib/api';
import { TENANT_STORAGE_KEY } from '@/lib/tenantStorage';

// ============================================================
// API client interceptors.
//
// Every outbound request carries the bearer token and the X-Tenant-ID header
// that the backend's tenantMiddleware resolves the tenant from. A dropped
// tenant header does not fail loudly — it silently changes which tenant's rows
// the request is scoped to — so the header contract is asserted directly.
// ============================================================

/** Capture the fully-interceptored config without performing real I/O. */
function captureRequest() {
  const seen: InternalAxiosRequestConfig[] = [];
  api.defaults.adapter = async (config) => {
    seen.push(config as InternalAxiosRequestConfig);
    return { data: { ok: true }, status: 200, statusText: 'OK', headers: {}, config };
  };
  return seen;
}

type HeaderBag = {
  get?: (n: string) => unknown;
  has?: (n: string) => boolean;
  [k: string]: unknown;
};

const headerOf = (config: InternalAxiosRequestConfig, name: string) => {
  const headers = config.headers as unknown as HeaderBag;
  const viaGet = typeof headers.get === 'function' ? headers.get(name) : undefined;
  return (viaGet ?? headers[name]) as string | undefined;
};

/**
 * Whether the header was set at all. Distinct from `headerOf(...)` being
 * falsy: sending `X-Tenant-ID: ''` is a real bug that an emptiness check
 * would wave through.
 */
const hasHeader = (config: InternalAxiosRequestConfig, name: string) => {
  const headers = config.headers as unknown as HeaderBag;
  if (typeof headers.has === 'function') return headers.has(name);
  return Object.prototype.hasOwnProperty.call(headers, name);
};

const originalAdapter = api.defaults.adapter;

afterEach(() => {
  api.defaults.adapter = originalAdapter;
});

describe('token storage', () => {
  it('round-trips the access and refresh tokens', () => {
    setTokens('access-abc', 'refresh-xyz');
    expect(getAccessToken()).toBe('access-abc');
    expect(getRefreshToken()).toBe('refresh-xyz');
  });

  it('clearTokens removes both', () => {
    setTokens('access-abc', 'refresh-xyz');
    clearTokens();
    expect(getAccessToken()).toBeNull();
    expect(getRefreshToken()).toBeNull();
  });

  it('reports no token before sign-in', () => {
    expect(getAccessToken()).toBeNull();
  });
});

describe('request interceptor', () => {
  let seen: InternalAxiosRequestConfig[];

  beforeEach(() => {
    seen = captureRequest();
  });

  it('omits Authorization when signed out', async () => {
    await api.get('/products');
    expect(hasHeader(seen[0], 'Authorization')).toBe(false);
  });

  it('attaches the bearer token once signed in', async () => {
    setTokens('access-abc', 'refresh-xyz');
    await api.get('/products');
    expect(headerOf(seen[0], 'Authorization')).toBe('Bearer access-abc');
  });

  it('keeps an old logout tied to its saved credential rather than revoking a newer login', async () => {
    setTokens('new-account-access', 'new-account-refresh');
    await api.post('/auth/logout', { refreshToken: 'old-account-refresh' }, {
      headers: { Authorization: 'Bearer old-account-access' },
    });
    expect(headerOf(seen[0], 'Authorization')).toBe('Bearer old-account-access');
    expect(getAccessToken()).toBe('new-account-access');
  });

  it('attaches X-Tenant-ID from the selected tenant', async () => {
    window.localStorage.setItem(TENANT_STORAGE_KEY, '42');
    await api.get('/products');
    expect(headerOf(seen[0], 'X-Tenant-ID')).toBe('42');
  });

  it('trims whitespace around the stored tenant id', async () => {
    // Asserts the value on the wire. AxiosHeaders.set() also normalises
    // surrounding whitespace, so this passes with or without the explicit
    // trim in api.ts; the load-bearing part is the guard below, which decides
    // whether the header is sent at all.
    window.localStorage.setItem(TENANT_STORAGE_KEY, '  42\n');
    await api.get('/products');
    expect(headerOf(seen[0], 'X-Tenant-ID')).toBe('42');
  });

  it('omits X-Tenant-ID when no tenant is selected', async () => {
    await api.get('/products');
    expect(hasHeader(seen[0], 'X-Tenant-ID')).toBe(false);
  });

  it('omits X-Tenant-ID for a whitespace-only stored value', async () => {
    // Would otherwise send an empty header and let the backend fall back to a
    // different tenant-resolution path than the user intended.
    window.localStorage.setItem(TENANT_STORAGE_KEY, '   ');
    await api.get('/products');
    expect(hasHeader(seen[0], 'X-Tenant-ID')).toBe(false);
  });

  it('sends both headers together', async () => {
    setTokens('access-abc', 'refresh-xyz');
    window.localStorage.setItem(TENANT_STORAGE_KEY, '7');
    await api.post('/orders', { total: 100 });
    expect(headerOf(seen[0], 'Authorization')).toBe('Bearer access-abc');
    expect(headerOf(seen[0], 'X-Tenant-ID')).toBe('7');
  });

  it('reads the token per request rather than caching it at module load', async () => {
    await api.get('/products');
    setTokens('fresh-token', 'refresh-xyz');
    await api.get('/products');
    expect(hasHeader(seen[0], 'Authorization')).toBe(false);
    expect(headerOf(seen[1], 'Authorization')).toBe('Bearer fresh-token');
  });
});

describe('401 handling', () => {
  const unauthorized = (config: InternalAxiosRequestConfig) =>
    Promise.reject(
      Object.assign(new axios.AxiosError('Unauthorized', 'ERR_BAD_REQUEST', config), {
        response: { status: 401, data: {}, statusText: 'Unauthorized', headers: {}, config },
      }),
    );

  beforeEach(() => {
    // jsdom refuses real navigation; the interceptor redirects to /login.
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...window.location, href: '' },
    });
  });

  it('clears the session when there is no refresh token to use', async () => {
    window.localStorage.setItem('wmpc_access_token', 'expired');
    api.defaults.adapter = unauthorized;

    await expect(api.get('/me')).rejects.toBeTruthy();

    expect(getAccessToken()).toBeNull();
    expect(window.location.href).toBe('/login');
  });

  it('refreshes once and replays the original request with the new token', async () => {
    setTokens('expired', 'refresh-xyz');

    const refresh = vi.spyOn(axios, 'post').mockResolvedValue({
      data: { data: { accessToken: 'new-access', refreshToken: 'new-refresh' } },
    } as never);

    const seen: InternalAxiosRequestConfig[] = [];
    let firstCall = true;
    api.defaults.adapter = async (config) => {
      seen.push(config as InternalAxiosRequestConfig);
      if (firstCall) {
        firstCall = false;
        return unauthorized(config as InternalAxiosRequestConfig);
      }
      return { data: { ok: true }, status: 200, statusText: 'OK', headers: {}, config };
    };

    const res = await api.get('/me');

    expect(res.data).toEqual({ ok: true });
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(getAccessToken()).toBe('new-access');
    expect(getRefreshToken()).toBe('new-refresh');
    // The replay must carry the refreshed credential, not the expired one.
    expect(headerOf(seen[1], 'Authorization')).toBe('Bearer new-access');
  });

  it('refreshes only once when several requests get a 401 at the same time', async () => {
    // Without the shared in-flight guard every concurrent request would post
    // its own refresh, and each rotation would invalidate the previous
    // refresh token — logging the user out mid-session.
    setTokens('expired', 'refresh-xyz');

    const refresh = vi.spyOn(axios, 'post').mockImplementation(
      () =>
        new Promise((resolve) =>
          setTimeout(
            () =>
              resolve({
                data: { data: { accessToken: 'new-access', refreshToken: 'new-refresh' } },
              }),
            10,
          ),
        ) as never,
    );

    const rejectedOnce = new Set<string>();
    api.defaults.adapter = async (config) => {
      const url = config.url as string;
      if (!rejectedOnce.has(url)) {
        rejectedOnce.add(url);
        return unauthorized(config as InternalAxiosRequestConfig);
      }
      return { data: { url }, status: 200, statusText: 'OK', headers: {}, config };
    };

    const results = await Promise.all([
      api.get('/me'),
      api.get('/orders'),
      api.get('/wallet'),
    ]);

    expect(refresh).toHaveBeenCalledTimes(1);
    expect(results.map((r) => r.data.url)).toEqual(['/me', '/orders', '/wallet']);
    expect(getAccessToken()).toBe('new-access');
  });

  it('posts the stored refresh token to the refresh endpoint', async () => {
    setTokens('expired', 'refresh-xyz');
    const refresh = vi.spyOn(axios, 'post').mockResolvedValue({
      data: { data: { accessToken: 'new-access', refreshToken: 'new-refresh' } },
    } as never);

    let firstCall = true;
    api.defaults.adapter = async (config) => {
      if (firstCall) {
        firstCall = false;
        return unauthorized(config as InternalAxiosRequestConfig);
      }
      return { data: { ok: true }, status: 200, statusText: 'OK', headers: {}, config };
    };

    await api.get('/me');

    expect(refresh).toHaveBeenCalledWith(
      expect.stringContaining('/auth/refresh-token'),
      { refreshToken: 'refresh-xyz' },
    );
  });

  it('signs the user out when the refresh token is itself rejected', async () => {
    setTokens('expired', 'stale-refresh');
    vi.spyOn(axios, 'post').mockRejectedValue(new Error('refresh rejected'));
    api.defaults.adapter = unauthorized;

    await expect(api.get('/me')).rejects.toBeTruthy();

    expect(getAccessToken()).toBeNull();
    expect(getRefreshToken()).toBeNull();
    expect(window.location.href).toBe('/login');
  });

  it('never restores credentials if a refresh finishes after sign-out', async () => {
    setTokens('expired', 'old-refresh');
    let complete!: (value: unknown) => void;
    const refresh = vi.spyOn(axios, 'post').mockImplementation(() => new Promise((resolve) => { complete = resolve; }) as never);
    api.defaults.adapter = unauthorized;
    const request = api.get('/wallet');
    const rejected = expect(request).rejects.toThrow('Session changed');
    await vi.waitFor(() => expect(refresh).toHaveBeenCalledOnce());
    clearTokens();
    complete({ data: { data: { accessToken: 'late-access', refreshToken: 'late-refresh' } } });
    await rejected;
    expect(getAccessToken()).toBeNull();
    expect(getRefreshToken()).toBeNull();
  });

  it('does not overwrite a newer login when an old refresh finishes', async () => {
    setTokens('expired', 'old-refresh');
    let complete!: (value: unknown) => void;
    const refresh = vi.spyOn(axios, 'post').mockImplementation(() => new Promise((resolve) => { complete = resolve; }) as never);
    api.defaults.adapter = unauthorized;
    const request = api.get('/wallet');
    const rejected = expect(request).rejects.toThrow('Session changed');
    await vi.waitFor(() => expect(refresh).toHaveBeenCalledOnce());
    setTokens('different-account', 'different-refresh');
    complete({ data: { data: { accessToken: 'late-access', refreshToken: 'late-refresh' } } });
    await rejected;
    expect(getAccessToken()).toBe('different-account');
    expect(getRefreshToken()).toBe('different-refresh');
  });

  it('never refreshes failed sign-in or sign-out requests', async () => {
    setTokens('access', 'refresh');
    const refresh = vi.spyOn(axios, 'post');
    api.defaults.adapter = unauthorized;
    await expect(api.post('/auth/login', {})).rejects.toBeTruthy();
    await expect(api.post('/auth/logout', {})).rejects.toBeTruthy();
    expect(refresh).not.toHaveBeenCalled();
  });

  it('clears a session if the renewed credential is also rejected', async () => {
    setTokens('expired', 'refresh');
    vi.spyOn(axios, 'post').mockResolvedValue({ data: { data: { accessToken: 'still-invalid', refreshToken: 'new-refresh' } } } as never);
    api.defaults.adapter = unauthorized;
    await expect(api.get('/wallet')).rejects.toBeTruthy();
    expect(getAccessToken()).toBeNull();
    expect(getRefreshToken()).toBeNull();
  });

});
