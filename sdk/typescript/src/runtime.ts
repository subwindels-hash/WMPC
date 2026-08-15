/**
 * WMPC SDK runtime — hand-written (only src/operations.ts is generated).
 *
 * Minimal fetch-based client: bearer auth, X-Tenant-ID tenant scoping, JSON
 * body serialization, structured API errors. Node.js >= 18 (global fetch).
 */

export interface WmpcClientOptions {
  /** API base URL (the OpenAPI document's default server). */
  baseUrl?: string;
  /** Bearer JWT for authenticated operations. */
  token?: string;
  /** Tenant ID sent as the X-Tenant-ID header (RLS scoping). */
  tenantId?: string;
}

export class WmpcApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'WmpcApiError';
    this.status = status;
    this.code = code;
  }
}

export class WmpcClient {
  readonly baseUrl: string;
  private token?: string;
  private tenantId?: string;

  constructor(opts: WmpcClientOptions = {}) {
    this.baseUrl = (opts.baseUrl ?? 'http://localhost:5000').replace(/\/+$/, '');
    this.token = opts.token;
    this.tenantId = opts.tenantId;
  }

  setToken(token?: string): void {
    this.token = token;
  }

  setTenantId(tenantId?: string): void {
    this.tenantId = tenantId;
  }

  /**
   * Perform an HTTP request. `pathParams` are URL-encoded into `{name}`
   * placeholders; `query` entries that are undefined/null are skipped;
   * a non-undefined `body` is JSON-serialized.
   */
  async request(
    path: string,
    opts: {
      method: string;
      pathParams?: Record<string, unknown>;
      query?: Record<string, unknown>;
      body?: unknown;
    } = { method: 'GET' },
  ): Promise<unknown> {
    let p = path;
    for (const [key, value] of Object.entries(opts.pathParams ?? {})) {
      p = p.replaceAll(`{${key}}`, encodeURIComponent(String(value)));
    }
    const qs = new URLSearchParams();
    for (const [key, value] of Object.entries(opts.query ?? {})) {
      if (value !== undefined && value !== null) qs.set(key, String(value));
    }
    const q = qs.toString();
    const url = `${this.baseUrl}${p}${q ? `?${q}` : ''}`;

    const headers: Record<string, string> = {};
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    if (this.tenantId) headers['X-Tenant-ID'] = this.tenantId;
    let body: string | undefined;
    if (opts.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(opts.body);
    }

    const res = await fetch(url, { method: opts.method, headers, body });
    const text = await res.text();
    let json: unknown = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = text;
    }
    if (!res.ok) {
      const err = (json ?? {}) as { code?: string; message?: string };
      throw new WmpcApiError(
        res.status,
        err.code ?? 'HTTP_ERROR',
        err.message ?? (text || res.statusText),
      );
    }
    return json;
  }
}
