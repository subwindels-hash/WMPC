/**
 * WMPC Mobile API client — same contract as frontend/src/lib/api.ts.
 * Talks ONLY to the existing WMPC backend. No parallel commerce APIs.
 */
import axios, { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from 'axios';
import { API_URL } from '../constants/config';
import {
  clearTokens,
  getAccessToken,
  getRefreshToken,
  getTenantId,
  setTokens,
} from './storage';

const api: AxiosInstance = axios.create({
  baseURL: API_URL,
  timeout: 30_000,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use(async (config: InternalAxiosRequestConfig) => {
  const token = await getAccessToken();
  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  try {
    const tenantId = await getTenantId();
    if (tenantId && config.headers) {
      (config.headers as Record<string, string>)['X-Tenant-ID'] = tenantId.trim();
    }
  } catch {
    /* privacy / storage unavailable */
  }
  // Channel tag for analytics / feature control
  if (config.headers) {
    (config.headers as Record<string, string>)['X-WMPC-Client'] = 'mobile';
  }
  return config;
});

let isRefreshing = false;
let failedQueue: Array<{ resolve: (v: unknown) => void; reject: (r?: unknown) => void }> = [];

function processQueue(error: unknown, token: string | null = null) {
  failedQueue.forEach((p) => (error ? p.reject(error) : p.resolve(token)));
  failedQueue = [];
}

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & { _retry?: boolean };
    if (error.response?.status === 401 && originalRequest && !originalRequest._retry) {
      const refreshToken = await getRefreshToken();
      if (!refreshToken) {
        await clearTokens();
        return Promise.reject(error);
      }
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        }).then((token) => {
          if (originalRequest.headers) {
            originalRequest.headers.Authorization = `Bearer ${token}`;
          }
          return api(originalRequest);
        });
      }
      originalRequest._retry = true;
      isRefreshing = true;
      try {
        const response = await axios.post(`${API_URL}/auth/refresh-token`, { refreshToken });
        const { accessToken: newAccess, refreshToken: newRefresh } = response.data.data;
        await setTokens(newAccess, newRefresh);
        processQueue(null, newAccess);
        if (originalRequest.headers) {
          originalRequest.headers.Authorization = `Bearer ${newAccess}`;
        }
        return api(originalRequest);
      } catch (refreshError) {
        processQueue(refreshError, null);
        await clearTokens();
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }
    return Promise.reject(error);
  }
);

export default api;

/** Unwrap the standard WMPC `{ success, data }` envelope. */
export function unwrap<T>(response: { data: { data?: T; success?: boolean } }): T {
  return response.data.data as T;
}

/** Safe error message from WMPC error envelope. */
export function apiErrorMessage(error: unknown, fallback = 'Something went wrong'): string {
  const e = error as any;
  return e?.response?.data?.error?.message || e?.message || fallback;
}
