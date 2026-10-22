/**
 * WMPC Mobile API client.
 *
 * Same contract as `frontend/src/lib/api.ts`:
 *   • Every request goes to the ONE authoritative WMPC backend
 *     (`EXPO_PUBLIC_API_URL` → `/api/v1`). No mobile-only commerce service.
 *   • Bearer access token + X-Tenant-ID + X-WMPC-Client headers.
 *   • 401 → single-flight refresh against `/auth/refresh-token`; a failed
 *     refresh clears the session exactly once and notifies the app so the UI
 *     can leave private screens (never keeps a dead token around).
 *   • Auth endpoints themselves are never retried through the refresh queue
 *     (a failed sign-in must not renew a session).
 */
import axios, {
  AxiosError,
  AxiosInstance,
  AxiosRequestConfig,
  InternalAxiosRequestConfig,
} from "axios";
import { API_URL } from "../constants/config";
import {
  clearTokens,
  getAccessToken,
  getRefreshToken,
  getTenantId,
  setTokens,
} from "./storage";

const api: AxiosInstance = axios.create({
  baseURL: API_URL,
  timeout: 25_000,
  headers: { "Content-Type": "application/json" },
});

/** Fired when the session cannot be renewed; the app signs the user out. */
type SessionExpiredHandler = () => void;
let onSessionExpired: SessionExpiredHandler | null = null;
export function setSessionExpiredHandler(
  handler: SessionExpiredHandler | null,
) {
  onSessionExpired = handler;
}

api.interceptors.request.use(async (config: InternalAxiosRequestConfig) => {
  const token = await getAccessToken();
  if (token && config.headers && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  try {
    const tenantId = await getTenantId();
    if (tenantId && config.headers) {
      (config.headers as Record<string, string>)["X-Tenant-ID"] =
        tenantId.trim();
    }
  } catch {
    /* tenant storage unavailable — platform scope */
  }
  if (config.headers) {
    (config.headers as Record<string, string>)["X-WMPC-Client"] = "mobile";
  }
  // Let axios set the multipart boundary for FormData bodies.
  if (
    typeof FormData !== "undefined" &&
    config.data instanceof FormData &&
    config.headers
  ) {
    delete (config.headers as Record<string, unknown>)["Content-Type"];
  }
  return config;
});

let isRefreshing = false;
let failedQueue: {
  resolve: (value: unknown) => void;
  reject: (reason?: unknown) => void;
}[] = [];

function processQueue(error: unknown, token: string | null = null) {
  failedQueue.forEach((p) => (error ? p.reject(error) : p.resolve(token)));
  failedQueue = [];
}

const AUTH_PATH =
  /\/auth\/(login|register|logout|refresh-token|2fa\/verify)(?:\?|$)/;

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as
      (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;
    if (!originalRequest) return Promise.reject(error);
    if (
      error.response?.status === 401 &&
      AUTH_PATH.test(originalRequest.url ?? "")
    ) {
      return Promise.reject(error);
    }
    // A stale 401 from a previous account must not sign out the current one.
    const sent = originalRequest.headers?.Authorization;
    if (error.response?.status === 401 && sent) {
      const current = await getAccessToken();
      if (String(sent) !== `Bearer ${current ?? ""}`)
        return Promise.reject(error);
    }
    if (error.response?.status !== 401 || originalRequest._retry) {
      return Promise.reject(error);
    }
    const refreshToken = await getRefreshToken();
    if (!refreshToken) {
      // A guest hitting a sign-in-only endpoint is not an expired session:
      // reject quietly so the login screen does not announce a sign-out the
      // visitor never had.
      const accessToken = await getAccessToken();
      if (!accessToken) return Promise.reject(error);
      await clearTokens();
      onSessionExpired?.();
      return Promise.reject(error);
    }
    if (isRefreshing) {
      return new Promise((resolve, reject) => {
        failedQueue.push({ resolve, reject });
      }).then((token) => {
        if (originalRequest.headers) {
          originalRequest.headers.Authorization = `Bearer ${token}`;
        }
        originalRequest._retry = true;
        return api(originalRequest);
      });
    }
    originalRequest._retry = true;
    isRefreshing = true;
    try {
      const response = await axios.post(`${API_URL}/auth/refresh-token`, {
        refreshToken,
      });
      const { accessToken: newAccess, refreshToken: newRefresh } =
        response.data.data;
      await setTokens(newAccess, newRefresh);
      processQueue(null, newAccess);
      if (originalRequest.headers) {
        originalRequest.headers.Authorization = `Bearer ${newAccess}`;
      }
      return api(originalRequest);
    } catch (refreshError) {
      processQueue(refreshError, null);
      await clearTokens();
      onSessionExpired?.();
      return Promise.reject(refreshError);
    } finally {
      isRefreshing = false;
    }
  },
);

export default api;

/** Unwrap the standard WMPC `{ success, data, meta }` envelope. */
export function unwrap<T>(response: {
  data: { data?: T; success?: boolean };
}): T {
  return response.data.data as T;
}

/** Full response data (data + meta) for paginated endpoints. */
export function unwrapWithMeta<T, M = Record<string, unknown>>(response: {
  data: { data?: T; meta?: M };
}): { data: T; meta?: M } {
  return { data: response.data.data as T, meta: response.data.meta };
}

export function apiErrorMessage(
  error: unknown,
  fallback = "Something went wrong",
): string {
  const e = error as {
    response?: {
      data?: { error?: { message?: string } | string; message?: string };
    };
    message?: string;
  };
  const envelope = e?.response?.data;
  if (envelope) {
    const err = envelope.error;
    if (typeof err === "string") return err;
    if (err?.message) return err.message;
    if (envelope.message) return envelope.message;
  }
  if (e?.message === "Network Error") {
    return "You appear to be offline. Check your connection and try again.";
  }
  return e?.message || fallback;
}

/** True when the failure was a transport/offline error (not a 4xx/5xx). */
export function isNetworkError(error: unknown): boolean {
  const e = error as { response?: unknown; code?: string; message?: string };
  return (
    !e?.response &&
    (e?.code === "ERR_NETWORK" || e?.message === "Network Error")
  );
}

export function errorStatus(error: unknown): number | undefined {
  return (error as { response?: { status?: number } })?.response?.status;
}

/** Small helper for GET requests that returns unwrapped data. */
export async function getData<T>(
  url: string,
  config?: AxiosRequestConfig,
): Promise<T> {
  const res = await api.get(url, config);
  return unwrap<T>(res);
}

export async function postData<T>(
  url: string,
  body?: unknown,
  config?: AxiosRequestConfig,
): Promise<T> {
  const res = await api.post(url, body, config);
  return unwrap<T>(res);
}

export async function putData<T>(url: string, body?: unknown): Promise<T> {
  const res = await api.put(url, body);
  return unwrap<T>(res);
}

export async function patchData<T>(url: string, body?: unknown): Promise<T> {
  const res = await api.patch(url, body);
  return unwrap<T>(res);
}

export async function deleteData<T>(url: string): Promise<T> {
  const res = await api.delete(url);
  return unwrap<T>(res);
}
