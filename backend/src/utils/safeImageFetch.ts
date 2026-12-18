import dns from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import { isIP } from 'node:net';
import ipaddr from 'ipaddr.js';

export interface ImageAddress {
  address: string;
  family: number;
}

export type ImageHostResolver = (hostname: string) => Promise<ImageAddress[]>;

export interface PinnedImageResponse {
  status: number;
  location?: string | null;
  body: Buffer;
}

export type PinnedImageRequester = (
  url: URL,
  address: ImageAddress,
  limits: { maxBytes: number; timeoutMs: number },
) => Promise<PinnedImageResponse>;

export interface SafeImageFetchOptions {
  maxBytes: number;
  timeoutMs?: number;
  maxRedirects?: number;
  /**
   * A configured WMPC origin may be loopback/private in local development.
   * This exception applies to the first request only and only when the caller
   * derived the URL from an allowlisted root-relative platform image path.
   */
  trustedInitialOrigin?: string;
  /** Non-production integration tests may use a local ephemeral image server. */
  allowPrivateInitialUrl?: boolean;
  resolveHost?: ImageHostResolver;
  requester?: PinnedImageRequester;
}

const defaultResolveHost: ImageHostResolver = async (hostname) => {
  const family = isIP(hostname);
  if (family) return [{ address: hostname, family }];
  return dns.lookup(hostname, { all: true, verbatim: true });
};

function normalizedHostname(hostname: string): string {
  return hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '').toLowerCase();
}

/** True only for globally routable unicast addresses (not RFC1918, loopback, link-local, CGNAT, multicast, or reserved). */
export function isPublicImageAddress(address: string): boolean {
  const normalized = normalizedHostname(address);
  if (!isIP(normalized)) return false;
  try {
    return ipaddr.process(normalized).range() === 'unicast';
  } catch {
    return false;
  }
}

async function resolveImageHost(hostname: string, resolver: ImageHostResolver, allowPrivateHostname = false): Promise<ImageAddress[]> {
  const host = normalizedHostname(hostname);
  const family = isIP(host);
  if (!host || (!allowPrivateHostname && (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal') || (!family && !host.includes('.'))))) {
    throw new Error('Image host is not publicly routable');
  }
  const addresses = family ? [{ address: host, family }] : await resolver(host);
  if (!addresses.length) throw new Error('Image host did not resolve');
  return addresses;
}

/** Resolve every DNS answer and fail closed if any address is non-public. */
export async function resolvePublicImageHost(
  hostname: string,
  resolver: ImageHostResolver = defaultResolveHost,
): Promise<ImageAddress[]> {
  const addresses = await resolveImageHost(hostname, resolver);
  if (addresses.some(({ address }) => !isPublicImageAddress(address))) {
    throw new Error('Image host did not resolve exclusively to public addresses');
  }
  return addresses;
}

function parseHttpImageUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error('Image destination is not an absolute URL');
  }
  if ((url.protocol !== 'https:' && url.protocol !== 'http:') || !url.hostname || url.username || url.password) {
    throw new Error('Image destination must be an unauthenticated HTTP(S) URL');
  }
  return url;
}

/** Validate a remote image URL before opening a connection. */
export async function validatePublicImageUrl(
  raw: string,
  resolver: ImageHostResolver = defaultResolveHost,
): Promise<URL> {
  const url = parseHttpImageUrl(raw);
  if (url.port) throw new Error('Remote image destinations must use the standard HTTP(S) port');
  await resolvePublicImageHost(url.hostname, resolver);
  return url;
}

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

/**
 * Issue an HTTP request using the already-validated IP address. The original
 * hostname remains the Host header and TLS server name, preventing a second
 * DNS lookup (and DNS rebinding between validation and connection).
 */
const requestPinned: PinnedImageRequester = (url, address, limits) => new Promise((resolve, reject) => {
  const hostname = normalizedHostname(url.hostname);
  const transport = url.protocol === 'https:' ? https : http;
  let settled = false;
  const timer: { current?: NodeJS.Timeout } = {};
  const finish = (error?: Error, response?: PinnedImageResponse) => {
    if (settled) return;
    settled = true;
    if (timer.current) clearTimeout(timer.current);
    if (error) reject(error);
    else resolve(response!);
  };

  const request = transport.request({
    protocol: url.protocol,
    hostname,
    port: url.port || undefined,
    path: `${url.pathname}${url.search}`,
    method: 'GET',
    headers: { accept: 'image/*', host: url.host },
    agent: false,
    maxHeaderSize: 16 * 1024,
    ...(url.protocol === 'https:' && !isIP(hostname) ? { servername: hostname } : {}),
    lookup: (_requestedHost, options, callback) => {
      if (options.all) callback(null, [address]);
      else callback(null, address.address, address.family);
    },
  }, (response) => {
    const status = response.statusCode ?? 0;
    const locationHeader = response.headers.location;
    const location = Array.isArray(locationHeader) ? locationHeader[0] : locationHeader;
    if (REDIRECT_STATUSES.has(status) || status < 200 || status >= 300) {
      response.destroy();
      finish(undefined, { status, location, body: Buffer.alloc(0) });
      return;
    }

    const contentLength = response.headers['content-length'];
    const declaredBytes = typeof contentLength === 'string' ? Number(contentLength) : NaN;
    if (Number.isFinite(declaredBytes) && declaredBytes > limits.maxBytes) {
      response.destroy();
      finish(new Error('Image response exceeds the configured size limit'));
      return;
    }

    const chunks: Buffer[] = [];
    let size = 0;
    response.on('data', (value: Buffer | string) => {
      const chunk = Buffer.isBuffer(value) ? value : Buffer.from(value);
      size += chunk.length;
      if (size > limits.maxBytes) {
        response.destroy();
        finish(new Error('Image response exceeds the configured size limit'));
        return;
      }
      chunks.push(chunk);
    });
    response.on('end', () => finish(undefined, { status, location, body: Buffer.concat(chunks, size) }));
    response.on('error', (error) => finish(error));
    response.on('aborted', () => finish(new Error('Image response was interrupted')));
  });

  request.on('error', (error) => finish(error));
  timer.current = setTimeout(() => request.destroy(new Error('Image request timed out')), limits.timeoutMs);
  request.end();
});

/**
 * Fetch an image without unchecked redirects, private network destinations, DNS
 * rebinding, or unbounded response buffering. Every redirect is resolved and
 * validated independently before a socket is opened to its pinned IP.
 */
export async function fetchImageBufferSafely(rawUrl: string, options: SafeImageFetchOptions): Promise<Buffer> {
  if (!Number.isSafeInteger(options.maxBytes) || options.maxBytes <= 0) {
    throw new Error('A positive maximum image size is required');
  }
  const timeoutMs = options.timeoutMs ?? 10_000;
  const maxRedirects = options.maxRedirects ?? 3;
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || !Number.isSafeInteger(maxRedirects) || maxRedirects < 0) {
    throw new Error('Invalid safe image fetch limits');
  }

  let current = parseHttpImageUrl(rawUrl);
  const resolver = options.resolveHost ?? defaultResolveHost;
  const requester = options.requester ?? requestPinned;
  for (let redirectCount = 0; ; redirectCount += 1) {
    const trustedFirstPartyRequest = redirectCount === 0 && options.trustedInitialOrigin === current.origin;
    const allowPrivateInitial = redirectCount === 0 && options.allowPrivateInitialUrl === true;
    let addresses: ImageAddress[];
    if (trustedFirstPartyRequest || allowPrivateInitial) {
      // Private hosts are allowed only for a first-party path from operator
      // configuration or an explicitly non-production integration test. DNS
      // is still resolved and each attempt is pinned to a validated address;
      // redirects do not inherit this exception.
      addresses = await resolveImageHost(current.hostname, resolver, true);
    } else {
      if (current.port) throw new Error('Remote image destinations must use the standard HTTP(S) port');
      addresses = await resolvePublicImageHost(current.hostname, resolver);
    }

    // Try the validated answers in order. Dual-stack hosts routinely list
    // IPv6 first while the target service listens on IPv4 only (or vice
    // versa), and a single pinned attempt to the wrong family fails with
    // ECONNREFUSED even though the host is healthy. Every attempt is pinned
    // to an address that already passed validation — no re-resolution happens
    // between validation and connection, so the DNS-rebinding guarantee holds.
    let response: PinnedImageResponse | undefined;
    let lastAddressError: unknown;
    for (const address of addresses) {
      try {
        response = await requester(current, address, { maxBytes: options.maxBytes, timeoutMs });
        break;
      } catch (error) {
        lastAddressError = error;
      }
    }
    if (!response) {
      throw lastAddressError instanceof Error ? lastAddressError : new Error('Image request failed');
    }
    if (REDIRECT_STATUSES.has(response.status)) {
      if (!response.location || redirectCount >= maxRedirects) throw new Error('Image redirect limit exceeded');
      try {
        current = parseHttpImageUrl(new URL(response.location, current).toString());
      } catch {
        throw new Error('Image redirect destination is invalid');
      }
      continue;
    }
    if (response.status < 200 || response.status >= 300) throw new Error('Image server returned a non-success response');
    if (response.body.length > options.maxBytes) throw new Error('Image response exceeds the configured size limit');
    return response.body;
  }
}
