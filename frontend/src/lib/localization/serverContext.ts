import { headers } from 'next/headers';
import type { ServerContextPayload } from '@/components/localization/LocalizationProvider';

/**
 * Resolve the visitor's localization context **on the server**, before the
 * first byte of HTML is written.
 *
 * Why this exists: if the storefront rendered its fallback currency and only
 * converted after hydration, a UK shopper would receive cached HTML priced in
 * Naira (and see it flash). Every page therefore renders inside the same
 * server-resolved context the API uses, so the HTML, the React tree and the
 * client cache all agree — and a shared/edge cache can never hand one country's
 * currency to another (the layout is dynamic, not statically cached).
 *
 * Failure is soft: no context means the platform currency is used, never a
 * guessed one, and the client still fetches the authoritative context.
 */

const BACKEND_BASE = process.env.INTERNAL_API_URL ?? 'http://127.0.0.1:5000/api/v1';
const TIMEOUT_MS = 1500;

export async function fetchServerLocalization(): Promise<ServerContextPayload | null> {
  try {
    const incoming = await headers();
    const forwarded: Record<string, string> = {
      // The cookie carries a manual country/currency choice, so the server must
      // see exactly what the browser sent.
      cookie: incoming.get('cookie') ?? '',
      'accept-language': incoming.get('accept-language') ?? '',
    };
    const ip =
      incoming.get('x-forwarded-for') ??
      incoming.get('cf-connecting-ip') ??
      incoming.get('x-real-ip') ??
      '';
    if (ip) forwarded['x-forwarded-for'] = ip;
    for (const header of ['cf-ipcountry', 'x-vercel-ip-country', 'x-geo-country']) {
      const value = incoming.get(header);
      if (value) forwarded[header] = value;
    }

    const response = await fetch(`${BACKEND_BASE}/localization/context`, {
      headers: forwarded,
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) return null;
    const body = (await response.json()) as { data?: ServerContextPayload };
    return body?.data?.currency ? body.data : null;
  } catch {
    // A slow or unavailable API must never block a page render; the client
    // re-resolves the context on mount.
    return null;
  }
}
