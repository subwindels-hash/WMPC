/**
 * Accept a site-relative route only when URL parsing keeps it on the current
 * origin. API endpoints are not navigation targets. Re-checking paths here is
 * defense in depth because assistant/search payloads are still server data.
 */
export function safeInternalPath(value: unknown): string | null {
  if (typeof value !== 'string' || value.length === 0 || value.length > 2048 || !value.startsWith('/') || value.startsWith('//')) {
    return null;
  }
  if (Array.from(value).some((character) => {
    const code = character.charCodeAt(0);
    return character === '\\' || code <= 0x20 || code === 0x7f || ['"', "'", '`', '<', '>'].includes(character);
  }) || /%(?:2f|5c|2e|25|0[0-9a-f]|1[0-9a-f]|7f)/i.test(value)) return null;

  try {
    const base = 'https://wmpc.invalid';
    const parsed = new URL(value, base);
    if (parsed.origin !== base || parsed.pathname === '/api' || parsed.pathname.startsWith('/api/')) return null;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return null;
  }
}

/** Prefer a server-provided store route only after same-origin validation. */
export function safeStorePath(value: unknown, vendorId: unknown): string | null {
  const supplied = safeInternalPath(value);
  if (supplied) {
    const pathname = new URL(supplied, 'https://wmpc.invalid').pathname;
    if (/^\/(?:stores|s)\/[^/]+(?:\/|$)/i.test(pathname)) return supplied;
  }
  return typeof vendorId === 'number' && Number.isSafeInteger(vendorId) && vendorId > 0
    ? `/stores/${vendorId}`
    : null;
}
