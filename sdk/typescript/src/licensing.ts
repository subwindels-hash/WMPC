// Use only with the fresh response to your signed installation check.
// This is a decision reader, not a signature verifier or an offline lease.
export function installationUse(
  status: number,
  body: unknown,
  expected: { productId: number; licenseId: string },
): 'allow' | 'deny' | 'unavailable' {
  const object = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);
  if (status !== 200 || !object(body) || body.success !== true || !object(body.data)) {
    return 'unavailable';
  }
  const d = body.data;
  if (
    !Number.isSafeInteger(expected.productId) ||
    expected.productId < 1 ||
    !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(expected.licenseId) ||
    d.productId !== expected.productId ||
    d.licenseId !== expected.licenseId ||
    !object(d.use) ||
    !object(d.activation) ||
    typeof d.activation.bindingValid !== 'boolean' ||
    typeof d.use.allowed !== 'boolean'
  )
    return 'unavailable';
  if (d.use.allowed === false || d.activation.bindingValid === false) return 'deny';
  return d.status === 'ACTIVE' && d.use.allowed === true && d.activation.bindingValid === true
    ? 'allow'
    : 'unavailable';
}
