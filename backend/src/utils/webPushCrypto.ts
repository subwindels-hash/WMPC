import {
  createCipheriv,
  createECDH,
  createHmac,
  createPrivateKey,
  createSign,
  generateKeyPairSync,
  randomBytes,
  type JsonWebKey,
} from 'node:crypto';

export interface VapidKeyPair {
  publicKey: string;
  privateKeyJwk: JsonWebKey;
  subject: string;
  ephemeral: boolean;
}

function toBase64Url(buf: Buffer): string {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(str: string): Buffer {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

function hkdfExtract(salt: Buffer, ikm: Buffer): Buffer {
  const effectiveSalt = salt.length ? salt : Buffer.alloc(32, 0);
  return createHmac('sha256', effectiveSalt).update(ikm).digest();
}

function hkdfExpand(prk: Buffer, info: Buffer, length: number): Buffer {
  const prev = createHmac('sha256', prk).update(Buffer.concat([info, Buffer.from([1])])).digest();
  return prev.subarray(0, length);
}

let cachedVapid: VapidKeyPair | null = null;

/**
 * Resolves configured VAPID keys (`VAPID_PUBLIC_KEY` + `VAPID_PRIVATE_KEY` base64url)
 * or generates a process-stable P-256 keypair in non-production environments so
 * browser `pushManager.subscribe()` works seamlessly out of the box.
 */
export function resolveVapidKeys(): VapidKeyPair {
  if (cachedVapid) return cachedVapid;

  const subject = process.env.VAPID_SUBJECT || 'mailto:notifications@windels.com';
  const envPub = process.env.VAPID_PUBLIC_KEY?.trim();
  const envPriv = process.env.VAPID_PRIVATE_KEY?.trim();

  if (envPub && envPriv) {
    const pubBytes = fromBase64Url(envPub);
    const privBytes = fromBase64Url(envPriv);
    if (pubBytes.length === 65 && pubBytes[0] === 0x04 && privBytes.length === 32) {
      cachedVapid = {
        publicKey: envPub,
        privateKeyJwk: {
          kty: 'EC',
          crv: 'P-256',
          x: toBase64Url(pubBytes.subarray(1, 33)),
          y: toBase64Url(pubBytes.subarray(33, 65)),
          d: toBase64Url(privBytes),
        },
        subject,
        ephemeral: false,
      };
      return cachedVapid;
    }
  }

  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const jwk = privateKey.export({ format: 'jwk' }) as JsonWebKey;
  const uncompressedPub = Buffer.concat([
    Buffer.from([0x04]),
    fromBase64Url(String(jwk.x)),
    fromBase64Url(String(jwk.y)),
  ]);
  cachedVapid = {
    publicKey: toBase64Url(uncompressedPub),
    privateKeyJwk: jwk,
    subject,
    ephemeral: true,
  };
  return cachedVapid;
}

/**
 * Builds an RFC 8292 `vapid t=<jwt>, k=<publicKey>` Authorization header (ES256).
 */
export function buildVapidAuthHeader(endpoint: string, vapid = resolveVapidKeys()): string {
  const url = new URL(endpoint);
  const audience = `${url.protocol}//${url.host}`;
  const exp = Math.floor(Date.now() / 1000) + 12 * 60 * 60;
  const header = toBase64Url(Buffer.from(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = toBase64Url(Buffer.from(JSON.stringify({ aud: audience, exp, sub: vapid.subject })));
  const unsigned = `${header}.${claims}`;

  const privKey = createPrivateKey({ key: vapid.privateKeyJwk as never, format: 'jwk' });
  const sign = createSign('SHA256');
  sign.update(unsigned);
  sign.end();
  const sig = sign.sign({ key: privKey, dsaEncoding: 'ieee-p1363' });
  const jwt = `${unsigned}.${toBase64Url(sig)}`;
  return `vapid t=${jwt}, k=${vapid.publicKey}`;
}

/**
 * Encrypts a UTF-8 JSON payload per RFC 8291 (`aes128gcm` content-coding).
 */
export function encryptWebPushPayload(
  payloadText: string,
  clientP256dhBase64: string,
  clientAuthBase64: string,
): Buffer {
  const clientPublicKey = fromBase64Url(clientP256dhBase64);
  const authSecret = fromBase64Url(clientAuthBase64);
  if (clientPublicKey.length !== 65 || clientPublicKey[0] !== 0x04) {
    throw new Error('Invalid Web Push client p256dh key');
  }
  if (authSecret.length < 16) {
    throw new Error('Invalid Web Push client auth secret');
  }

  const serverEcdh = createECDH('prime256v1');
  const serverPublicKey = serverEcdh.generateKeys();
  const sharedSecret = serverEcdh.computeSecret(clientPublicKey);
  const salt = randomBytes(16);

  const keyInfo = Buffer.concat([
    Buffer.from('WebPush: info\0', 'utf8'),
    clientPublicKey,
    serverPublicKey,
  ]);
  const prkKey = hkdfExtract(authSecret, sharedSecret);
  const ikm = hkdfExpand(prkKey, keyInfo, 32);

  const prk = hkdfExtract(salt, ikm);
  const cek = hkdfExpand(prk, Buffer.from('Content-Encoding: aes128gcm\0', 'utf8'), 16);
  const nonce = hkdfExpand(prk, Buffer.from('Content-Encoding: nonce\0', 'utf8'), 12);

  const plaintext = Buffer.concat([Buffer.from(payloadText, 'utf8'), Buffer.from([0x02])]);
  const cipher = createCipheriv('aes-128-gcm', cek, nonce);
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final(), cipher.getAuthTag()]);

  const recordSize = Buffer.alloc(4);
  recordSize.writeUInt32BE(4096, 0);
  const idLen = Buffer.from([serverPublicKey.length]);

  return Buffer.concat([salt, recordSize, idLen, serverPublicKey, encrypted]);
}

export async function sendWebPushMessage(
  subscription: { endpoint: string; p256dhKey: string; authKey: string },
  payload: Record<string, unknown>,
): Promise<{ delivered: boolean; gone: boolean; statusCode: number }> {
  const body = encryptWebPushPayload(
    JSON.stringify(payload),
    subscription.p256dhKey,
    subscription.authKey,
  );
  const authorization = buildVapidAuthHeader(subscription.endpoint);
  const res = await fetch(subscription.endpoint, {
    method: 'POST',
    headers: {
      Authorization: authorization,
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      'Content-Length': String(body.length),
      TTL: '86400',
    },
    body: new Uint8Array(body),
  });
  const gone = res.status === 404 || res.status === 410;
  return { delivered: res.status >= 200 && res.status < 300, gone, statusCode: res.status };
}

export async function sendExpoPushMessage(
  expoPushToken: string,
  payload: { title: string; body?: string; data?: Record<string, unknown> },
): Promise<{ delivered: boolean; gone: boolean }> {
  const res = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      to: expoPushToken,
      sound: 'default',
      title: payload.title,
      body: payload.body ?? '',
      data: payload.data ?? {},
    }),
  });
  if (!res.ok) return { delivered: false, gone: false };
  const json = (await res.json().catch(() => ({}))) as {
    data?: { status?: string; details?: { error?: string } };
  };
  const gone = json?.data?.details?.error === 'DeviceNotRegistered';
  return { delivered: json?.data?.status === 'ok' || res.ok, gone };
}
