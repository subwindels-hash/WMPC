// Use on a server, before processing the delivery. Never take the pin from the request.
export async function verifyLicenseWebhook(
  rawBody: string,
  headers: Headers,
  expected: {
    publicKey: string;
    keyVersion: number;
    subscriptionId: string;
    tenantId: number;
    productId: number;
    topics: readonly string[];
  },
): Promise<boolean> {
  try {
    const timestamp = headers.get('X-WMPC-Timestamp') ?? '';
    const version = headers.get('X-WMPC-Key-Version');
    const signature = headers.get('X-WMPC-Signature') ?? '';
    const time = Date.parse(timestamp);
    if (
      !Number.isFinite(time) ||
      Math.abs(Date.now() - time) > 300_000 ||
      version !== String(expected.keyVersion) ||
      !/^ed25519=[A-Za-z0-9+/]{86}==$/.test(signature) ||
      !/^[A-Za-z0-9_-]{43}$/.test(expected.publicKey)
    )
      return false;
    const bytes = (value: string) => Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
    const key = await crypto.subtle.importKey(
      'raw',
      bytes(expected.publicKey.replace(/-/g, '+').replace(/_/g, '/') + '='),
      'Ed25519',
      false,
      ['verify'],
    );
    const message = new TextEncoder().encode(`${timestamp}.${version}.${rawBody}`);
    if (!(await crypto.subtle.verify('Ed25519', key, bytes(signature.slice(8)), message))) return false;
    const event = JSON.parse(rawBody);
    return (
      event.version === 1 &&
      event.subscriptionId === expected.subscriptionId &&
      event.tenantId === expected.tenantId &&
      event.productId === expected.productId &&
      typeof event.deliveryId === 'string' &&
      event.deliveryId.length === 36 &&
      (event.topic === 'VERIFY'
        ? typeof event.challenge === 'string' && event.challenge.length === 36
        : expected.topics.includes(event.topic) &&
          typeof event.licenseId === 'string' &&
          Number.isSafeInteger(event.sequence) &&
          event.sequence > 0)
    );
  } catch {
    return false;
  }
}
