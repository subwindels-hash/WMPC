/**
 * Base URL for API calls made on the SERVER (Server Components, route
 * handlers, sitemap, metadata).
 *
 * `NEXT_PUBLIC_API_URL` is `/api/v1` in production because the browser goes
 * through the Next.js rewrite proxy. Node's `fetch` cannot resolve a relative
 * URL, so running a Server Component with that value throws, the error is
 * caught as "API unreachable", and the page silently renders empty. That is a
 * data bug that looks like an outage.
 *
 * Resolution order:
 *   1. `API_INTERNAL_URL` — explicit server-to-server origin (set this when
 *      the API is not on localhost, e.g. in Docker or staging).
 *   2. `NEXT_PUBLIC_API_URL` when it is already absolute.
 *   3. `http://127.0.0.1:5000/api/v1` — the development proxy target used by
 *      `next.config.mjs`.
 */
const DEV_API_ORIGIN = 'http://127.0.0.1:5000/api/v1';

export function serverApiBase(): string {
  const explicit = process.env.API_INTERNAL_URL?.trim();
  if (explicit) return explicit.replace(/\/$/, '');

  const publicUrl = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (publicUrl && /^https?:\/\//.test(publicUrl)) return publicUrl.replace(/\/$/, '');

  return DEV_API_ORIGIN;
}

/** Absolute URL for a server-side API path (`/blog/posts` → `http://…/api/v1/blog/posts`). */
export function serverApiUrl(path: string): string {
  const base = serverApiBase();
  return `${base}${path.startsWith('/') ? '' : '/'}${path}`;
}
