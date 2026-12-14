import { installationUse } from './licensing.js';

export interface InstallationConfig {
  origin: string;
  tenantId: number;
  productId: number;
  installationId: string;
  publicKey: string; // raw Ed25519, unpadded base64url
  host?: string; // canonical ASCII hostname; omit for devices
  environment: 'PRODUCTION' | 'STAGING' | 'DEVELOPMENT' | 'LOCALHOST';
}
export interface Binding {
  activationId: string;
  licenseId: string;
}
export type InstallationDecision =
  | { use: 'allow' | 'deny'; support: boolean; updates: boolean }
  | { use: 'unavailable' };

const utf8 = new TextEncoder();
const invalid = (): never => {
  throw new Error('Licensing operation unavailable');
};
function requireValid(condition: unknown): asserts condition {
  if (!condition) invalid();
}
function record(value: unknown): Record<string, unknown> {
  requireValid(value && typeof value === 'object' && !Array.isArray(value));
  return value as Record<string, unknown>;
}
function uuid(v: unknown): v is string {
  return typeof v === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
}
function version(v: unknown): v is string {
  return typeof v === 'string' && /^(?:0|[1-9]\d{0,8})(?:\.(?:0|[1-9]\d{0,8})){2}$/.test(v);
}
function compareVersions(a: string, b: string) {
  const right = b.split('.').map(Number);
  return (
    a
      .split('.')
      .map((v, i) => Number(v) - right[i])
      .find((d) => d !== 0) ?? 0
  );
}
function b64(bytes: ArrayBuffer) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)));
}
function raw(encoded: unknown, url = false) {
  requireValid(typeof encoded === 'string' && (url ? /^[\w-]{43}$/ : /^[A-Za-z0-9+/]{86}==$/).test(encoded));
  const standard = url ? encoded.replace(/-/g, '+').replace(/_/g, '/') + '=' : encoded;
  const bytes = Uint8Array.from(atob(standard), (c) => c.charCodeAt(0));
  requireValid(b64(bytes.buffer) === standard);
  return bytes;
}
async function readBounded(response: Response, limit: number) {
  const reader = response.body?.getReader();
  requireValid(reader);
  const buffer = new Uint8Array(limit);
  let offset = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return buffer.subarray(0, offset);
      requireValid(offset + value.length <= limit);
      buffer.set(value, offset);
      offset += value.length;
    }
  } finally {
    await reader.cancel();
  }
}

/** Server-side only. The host supplies a signing handle, not a private key or user token. */
export class InstallationClient {
  readonly #config: Readonly<InstallationConfig>;
  readonly #sign: (message: Uint8Array) => Promise<ArrayBuffer>;
  readonly #send: typeof fetch;
  constructor(
    config: InstallationConfig,
    sign: (message: Uint8Array) => Promise<ArrayBuffer>,
    send: typeof fetch = fetch,
  ) {
    requireValid(
      /^https:\/\/[a-z0-9.-]+(:\d+)?$/.test(config.origin) &&
        [config.productId, config.tenantId].every((n) => Number.isSafeInteger(n) && n > 0) &&
        uuid(config.installationId) &&
        ['PRODUCTION', 'STAGING', 'DEVELOPMENT', 'LOCALHOST'].includes(config.environment) &&
        (config.host === undefined || /^[a-z0-9.-]{1,253}$/.test(config.host)),
    );
    raw(config.publicKey, true);
    this.#config = Object.freeze({ ...config });
    this.#sign = sign;
    this.#send = send;
  }
  descriptor() {
    const { productId, installationId, publicKey, environment, host } = this.#config;
    return { productId, installationId, publicKey, environment, ...(host ? { host } : {}) };
  }
  async #post(path: string, id: string, body: object, token: string, size?: number) {
    requireValid(uuid(id) && uuid(token));
    const { origin, tenantId } = this.#config;
    const url = origin + '/api/v1/licensing' + path;
    const text = JSON.stringify(body);
    const digest = `sha-256=:${b64(await crypto.subtle.digest('SHA-256', utf8.encode(text)))}:`;
    const now = Math.floor(Date.now() / 1000);
    const nonce = crypto.randomUUID();
    const params = `("@method" "@target-uri" "content-digest" "x-tenant-id" "idempotency-key");created=${now};expires=${now + 60};nonce="${nonce}";keyid="${id}";alg="ed25519"`;
    const base = [
      '"@method": POST',
      `"@target-uri": ${url}`,
      `"content-digest": ${digest}`,
      `"x-tenant-id": ${tenantId}`,
      `"idempotency-key": ${token}`,
      `"@signature-params": ${params}`,
    ].join('\n');
    const signature = await this.#sign(utf8.encode(base));
    requireValid(signature.byteLength === 64);
    const headers = {
      'Content-Type': 'application/json',
      'X-Tenant-ID': String(tenantId),
      'Idempotency-Key': token,
      'Content-Digest': digest,
      'Signature-Input': 'sig1=' + params,
      Signature: `sig1=:${b64(signature)}:`,
    };
    const response = await this.#send(url, {
      method: 'POST',
      headers,
      body: text,
      redirect: 'error',
      credentials: 'omit',
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    });
    if (response.status !== (path === '/activations' ? 201 : 200)) {
      await response.body?.cancel();
      invalid();
    }
    const bytes = await readBounded(response, size ?? 131072);
    if (size !== undefined) {
      requireValid(bytes.length === size);
      return bytes;
    }
    const envelope = record(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)));
    requireValid(envelope.success === true);
    return record(envelope.data);
  }
  async activate(pairing: unknown, token: string): Promise<Binding> {
    try {
      const p = record(pairing);
      const { tenantId, installationId, productId, host } = this.#config;
      requireValid(
        p.tenantId === tenantId &&
          p.installationId === installationId &&
          p.productId === productId &&
          p.canonicalTarget === (host || `device:${installationId}`) &&
          uuid(p.pairingId) &&
          typeof p.challenge === 'string' &&
          /^[a-f0-9]{64}$/.test(p.challenge),
      );
      const replacement = 'replacement' in p ? record(p.replacement) : undefined;
      if (replacement)
        requireValid(
          Object.keys(replacement).length === 2 &&
            uuid(replacement.activationId) &&
            replacement.environment === this.#config.environment,
        );
      const data = record(
        await this.#post(
          '/activations',
          p.pairingId,
          {
            pairingId: p.pairingId,
            installationId,
            productId,
            challenge: p.challenge,
            replacement,
          },
          token,
        ),
      );
      const d = record(data.decision);
      requireValid(uuid(data.activationId) && uuid(d.licenseId) && d.productId === productId);
      return { activationId: data.activationId, licenseId: d.licenseId };
    } catch {
      return invalid();
    }
  }
  async check({ activationId, licenseId }: Binding, installedVersion: string): Promise<InstallationDecision> {
    try {
      requireValid(
        uuid(licenseId) &&
          typeof installedVersion === 'string' &&
          installedVersion.length > 0 &&
          installedVersion.length <= 80,
      );
      const { productId } = this.#config;
      const data = record(
        await this.#post(
          '/installations/check',
          activationId,
          { activationId, productId, installedVersion },
          crypto.randomUUID(),
        ),
      );
      const use = installationUse(200, { success: true, data }, { productId, licenseId });
      const support = record(data.support).allowed;
      const updates = record(data.updates).allowed;
      requireValid(use !== 'unavailable' && typeof support === 'boolean' && typeof updates === 'boolean');
      return { use, support, updates };
    } catch {
      return { use: 'unavailable' };
    }
  }
  async release({ activationId }: Binding, reason: string, token: string): Promise<void> {
    try {
      requireValid(reason.trim().length >= 3 && reason.trim().length <= 500);
      const data = record(
        await this.#post(`/activations/${activationId}/deactivate`, activationId, { reason }, token),
      );
      requireValid(typeof data.closedAt === 'string' && Number.isFinite(Date.parse(data.closedAt)));
    } catch {
      invalid();
    }
  }
  /** Returns null only when the server reports no applicable update. Never executes the bytes. */
  async downloadUpdate(
    { activationId, licenseId }: Binding,
    installedVersion: string,
    pinnedKey: string,
    channel: 'stable' | 'beta' = 'stable',
  ) {
    try {
      const { productId, tenantId } = this.#config;
      requireValid(uuid(licenseId) && version(installedVersion) && ['stable', 'beta'].includes(channel));
      const key = await crypto.subtle.importKey('raw', raw(pinnedKey, true), 'Ed25519', false, ['verify']);
      const d = record(
        await this.#post(
          '/updates/check',
          activationId,
          { activationId, productId, installedVersion, channel },
          crypto.randomUUID(),
        ),
      );
      const flags = [d.available, d.compatible, d.eligible];
      requireValid(flags.every((v) => typeof v === 'boolean') && record(d.updates).allowed === d.eligible);
      if (flags.includes(false)) return null;
      requireValid(
        typeof d.manifest === 'string' &&
          (await crypto.subtle.verify('Ed25519', key, raw(d.signature), utf8.encode(d.manifest))),
      );
      const m = record(JSON.parse(d.manifest)),
        latest = record(d.latest);
      requireValid(
        m.keyId === 'windels-v1' &&
          m.productId === productId &&
          m.tenantId === tenantId &&
          m.channel === channel &&
          uuid(m.versionId) &&
          version(m.version) &&
          compareVersions(m.version, installedVersion) > 0 &&
          (m.minimumVersion === null ||
            (version(m.minimumVersion) && compareVersions(m.minimumVersion, installedVersion) <= 0)) &&
          typeof m.size === 'number' &&
          Number.isInteger(m.size) &&
          m.size > 0 &&
          m.size <= 16777216 &&
          typeof m.sha256 === 'string' &&
          /^[a-f0-9]{64}$/.test(m.sha256) &&
          typeof m.sequence === 'number' &&
          Number.isSafeInteger(m.sequence) &&
          m.sequence > 0 &&
          latest.withdrawn === false &&
          ['sequence', 'versionId', 'channel', 'version', 'minimumVersion'].every((k) => m[k] === latest[k]),
      );
      const grant = record(
        await this.#post(
          '/downloads',
          activationId,
          { licenseId, versionId: m.versionId, activationId },
          crypto.randomUUID(),
        ),
      );
      requireValid(
        grant.size === m.size &&
          grant.sha256 === m.sha256 &&
          grant.version === m.version &&
          typeof grant.grant === 'string' &&
          /^[a-f0-9]{64}$/.test(grant.grant),
      );
      const bytes = await this.#post(
        '/downloads/consume',
        activationId,
        { grant: grant.grant, activationId },
        crypto.randomUUID(),
        m.size,
      );
      requireValid(bytes instanceof Uint8Array);
      const hash = await crypto.subtle.digest('SHA-256', bytes);
      requireValid(
        Array.from(new Uint8Array(hash), (v) => v.toString(16).padStart(2, '0')).join('') === m.sha256,
      );
      return { version: m.version, bytes };
    } catch {
      return invalid();
    }
  }
}
