/**
 * Money engine — server-safe surface.
 *
 * `@/lib/money` exports the pure formatting/store API and is safe to import from
 * server components. React hooks live in `@/lib/money/client` ('use client').
 */
export * from './core';
