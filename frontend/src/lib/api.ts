import axios, { AxiosInstance, AxiosError, InternalAxiosRequestConfig } from 'axios';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || '/api/v1';

// ---- Token storage ----

const TOKEN_KEY = 'wmpc_access_token';
const REFRESH_TOKEN_KEY = 'wmpc_refresh_token';
export const AUTH_SESSION_CLEARED_EVENT = 'wmpc:session-cleared';
let sessionVersion = 0;

export function getAccessToken(): string | null {
  if (typeof window === 'undefined') return null;
  try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
}

export function getRefreshToken(): string | null {
  if (typeof window === 'undefined') return null;
  try { return localStorage.getItem(REFRESH_TOKEN_KEY); } catch { return null; }
}

export function setTokens(accessToken: string, refreshToken: string): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(TOKEN_KEY, accessToken);
  localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
  sessionVersion += 1;
}

export function clearTokens(): void {
  if (typeof window === 'undefined') return;
  sessionVersion += 1;
  try {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
  } catch { /* Storage can be unavailable in privacy mode; still hide private UI. */ }
  // Redux listeners hide private surfaces immediately, including when a
  // failed refresh clears tokens outside an explicit sign-out action.
  window.dispatchEvent(new Event(AUTH_SESSION_CLEARED_EVENT));
}

// ---- Axios instance ----

const api: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor — attach access token + tenant header
api.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = getAccessToken();
    // A referral landing persists only the opaque link code. Attach it at checkout;
    // the server revalidates the code and product eligibility before recording any commission.
    if (typeof window !== 'undefined' && config.method?.toLowerCase() === 'post' && /\/orders(?:\?|$)/.test(config.url ?? '')) {
      try {
        const affiliateCode = window.localStorage.getItem('wmpc_affiliate_code');
        if (affiliateCode && config.data && typeof config.data === 'object' && !('affiliateCode' in config.data)) {
          config.data.affiliateCode = affiliateCode;
        }
      } catch { /* storage can be unavailable in privacy mode */ }
    }
    if (token && config.headers && !config.headers.Authorization) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    if (config.headers) {
      try {
        const tenantId = typeof window !== 'undefined' ? window.localStorage.getItem('wmpc_tenant_id') : null;
        if (tenantId && tenantId.trim() && !config.headers.has('X-Tenant-ID')) {
          (config.headers as Record<string, string>)['X-Tenant-ID'] = tenantId.trim();
        }
      } catch {
        // privacy mode
      }
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor — handle 401 with token refresh
let isRefreshing = false;
let failedQueue: Array<{
  resolve: (value: unknown) => void;
  reject: (reason?: unknown) => void;
}> = [];

function processQueue(error: unknown, token: string | null = null) {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
}

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & { _retry?: boolean };
    const apiError = error.response?.data as { error?: { code?: string } } | undefined;
    const unverifiedAllowedPaths = ['/email-verification-required', '/contact'];
    if (error.response?.status === 403 && apiError?.error?.code === 'EMAIL_VERIFICATION_REQUIRED' && typeof window !== 'undefined' && !unverifiedAllowedPaths.includes(window.location.pathname)) {
      window.location.assign('/email-verification-required');
      return Promise.reject(error);
    }

    // Auth failures belong to the sign-in form, not the refresh queue. In
    // particular a logout must never renew the session it is revoking.
    const authRequest = /\/auth\/(login|register|logout|refresh-token)(?:\?|$)/.test(originalRequest?.url ?? '');
    if (!originalRequest || authRequest) return Promise.reject(error);

    // Do not let a late 401 from the previous account invalidate a new one.
    const sentAuthorization = originalRequest.headers?.Authorization;
    if (error.response?.status === 401 && sentAuthorization && sentAuthorization !== `Bearer ${getAccessToken()}`) {
      return Promise.reject(error);
    }
    if (error.response?.status === 401 && originalRequest._retry) {
      clearTokens();
      if (typeof window !== 'undefined') window.location.href = '/login';
      return Promise.reject(error);
    }

    // Only attempt refresh once per request.
    if (error.response?.status === 401 && !originalRequest._retry) {
      const refreshToken = getRefreshToken();

      if (!refreshToken) {
        clearTokens();
        if (typeof window !== 'undefined') {
          window.location.href = '/login';
        }
        return Promise.reject(error);
      }

      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        }).then((token) => {
          if (!token || token !== getAccessToken()) throw new Error('Session changed during refresh');
          if (originalRequest.headers) {
            originalRequest.headers.Authorization = `Bearer ${token}`;
          }
          originalRequest._retry = true;
          return api(originalRequest);
        });
      }

      originalRequest._retry = true;
      isRefreshing = true;
      const refreshSessionVersion = sessionVersion;

      try {
        const response = await axios.post(`${API_BASE_URL}/auth/refresh-token`, {
          refreshToken,
        });

        // A response started before sign-out/account-switch must not restore
        // revoked credentials or overwrite a newer user's session.
        if (sessionVersion !== refreshSessionVersion || getRefreshToken() !== refreshToken) {
          throw new Error('Session changed during refresh');
        }
        const { accessToken: newAccess, refreshToken: newRefresh } = response.data.data;
        setTokens(newAccess, newRefresh);

        if (originalRequest.headers) {
          originalRequest.headers.Authorization = `Bearer ${newAccess}`;
        }

        processQueue(null, newAccess);
        return api(originalRequest);
      } catch (refreshError) {
        processQueue(refreshError, null);
        if (sessionVersion === refreshSessionVersion) {
          clearTokens();
          if (typeof window !== 'undefined') window.location.href = '/login';
        }
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

export default api;
