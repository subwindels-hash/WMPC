import { vi } from 'vitest';
import {
  analyticsConsentSubject,
  getAnalyticsConsentSubject,
  resetAnalyticsConsentForTests,
  setAnalyticsConsent,
  setAnalyticsConsentSubject,
  type AnalyticsConsentSubject,
} from '@/lib/analytics/consent';
import type { GoogleAnalyticsConfig } from '@/lib/analytics/config';
import { resetAnalyticsEventsForTests } from '@/lib/analytics/events';
import { GOOGLE_TAG_SCRIPT_ID, resetGoogleTagForTests } from '@/lib/analytics/gtag';
import { resetProductScreeningForTests } from '@/lib/analytics/screen';
import { resetGoogleAnalyticsSyncForTests } from '@/lib/analytics/sync';
import { resetAnalyticsTrackerForTests, setAnalyticsState } from '@/lib/analytics/tracker';

// ---------------------------------------------------------------------------
// Shared helpers for the Google Analytics suites.
//
// Google's script is never fetched here: jsdom does not load external scripts.
// What the suites check is everything that is handed to Google's tag — the
// queue (`window.dataLayer`) records exactly what would have been sent.
// ---------------------------------------------------------------------------

export const MEASUREMENT_ID = 'G-TEST123456';
export const CONTAINER_ID = 'GTM-TEST123';
export const CONFIG: GoogleAnalyticsConfig = { enabled: true, measurementId: MEASUREMENT_ID, gtmContainerId: null };
export const GTM_CONFIG: GoogleAnalyticsConfig = { enabled: true, measurementId: MEASUREMENT_ID, gtmContainerId: CONTAINER_ID };
export const ORIGIN = window.location.origin;
export const USER_ID = 7;
export const ACCOUNT = analyticsConsentSubject(USER_ID);

/** Everything handed to Google's tag, in order. gtag pushes `arguments` objects; Tag Manager mode pushes plain objects. */
export function tagCalls(): unknown[][] {
  return ((window.dataLayer ?? []) as unknown[]).map((entry) => (
    Object.prototype.toString.call(entry) === '[object Arguments]' ? Array.from(entry as ArrayLike<unknown>) : [entry]
  ));
}

export interface SentEvent {
  name: string;
  params: Record<string, unknown>;
}

/** The events handed to Google's tag through gtag, in order. */
export function sentEvents(): SentEvent[] {
  return tagCalls()
    .filter((call) => call[0] === 'event')
    .map((call) => ({ name: String(call[1]), params: (call[2] ?? {}) as Record<string, unknown> }));
}

export function sentNames(): string[] {
  return sentEvents().map((event) => event.name);
}

export function sentNamed(name: string): SentEvent[] {
  return sentEvents().filter((event) => event.name === name);
}

/** The consent commands handed to Google's tag, in order: `['default' | 'update', settings]`. */
export function consentCalls(): Array<[string, Record<string, string>]> {
  return tagCalls().filter((call) => call[0] === 'consent').map((call) => [String(call[1]), call[2] as Record<string, string>]);
}

export function tagScripts(): HTMLScriptElement[] {
  return Array.from(document.querySelectorAll<HTMLScriptElement>(`script#${GOOGLE_TAG_SCRIPT_ID}`));
}

/** Every script element pointing at a Google host, however it got there. */
export function googleScripts(): HTMLScriptElement[] {
  return Array.from(document.querySelectorAll<HTMLScriptElement>('script[src]')).filter((script) => /google/i.test(script.src));
}

export function disableFlag(measurementId: string = MEASUREMENT_ID): unknown {
  return (window as unknown as Record<string, unknown>)[`ga-disable-${measurementId}`];
}

/** Pretend Google's script finished loading (or was blocked). */
export function finishScriptLoad(ok = true): void {
  for (const script of tagScripts()) script.dispatchEvent(new Event(ok ? 'load' : 'error'));
}

export function as(subject: AnalyticsConsentSubject | null): void {
  setAnalyticsConsentSubject(subject);
}

/** The current person says yes. With nobody signed in, that is the anonymous visitor. */
export function grant(): void {
  if (getAnalyticsConsentSubject() === null) as('anon');
  setAnalyticsConsent('granted');
}

export function deny(): void {
  if (getAnalyticsConsentSubject() === null) as('anon');
  setAnalyticsConsent('denied');
}

/** Google Analytics is on, the current person said yes and — for an account — the server confirmed it. */
export function allow(config: GoogleAnalyticsConfig = CONFIG): void {
  grant();
  setAnalyticsState({ config, permitted: true });
}

export function clearCookies(): void {
  for (const part of document.cookie.split(';')) {
    const name = part.trim().split('=')[0];
    if (name) document.cookie = `${name}=; Max-Age=0; path=/`;
  }
}

export function cookieNames(): string[] {
  return document.cookie.split(';').map((part) => part.trim().split('=')[0]).filter(Boolean).sort();
}

/** Forget everything: module state, the tag queue, injected scripts, cookies. Storage is cleared by tests/setup.ts. */
export function resetGoogleAnalytics(): void {
  resetAnalyticsTrackerForTests();
  resetGoogleAnalyticsSyncForTests();
  resetProductScreeningForTests();
  resetAnalyticsEventsForTests();
  resetGoogleTagForTests();
  resetAnalyticsConsentForTests();
  for (const script of Array.from(document.querySelectorAll('script'))) script.remove();
  delete window.dataLayer;
  delete window.gtag;
  for (const key of Object.keys(window)) {
    if (key.startsWith('ga-disable-')) delete (window as unknown as Record<string, unknown>)[key];
  }
  clearCookies();
}

export interface ScreenCall {
  url: string;
  ids: number[];
  init: RequestInit | undefined;
}

export interface ApiStub {
  calls: Array<{ url: string; method: string; body: unknown; init: RequestInit | undefined }>;
  screenCalls: ScreenCall[];
  /** Product ids the server answers "pharmacy product" for. */
  restricted: Set<number>;
  /** 'ok' answers normally; the others simulate a failure of the screening request. */
  screening: 'ok' | 'http-error' | 'network-error' | 'malformed';
  handlers: Array<(url: string, method: string, body: unknown) => { ok?: boolean; data?: unknown } | undefined>;
}

/**
 * Stub `fetch` for this folder's own requests. The screening endpoint answers
 * from `restricted`; other paths are answered by `handlers` (first match wins)
 * and otherwise fail with 404.
 */
export function stubApi(options: { restricted?: number[] } = {}): ApiStub {
  const stub: ApiStub = { calls: [], screenCalls: [], restricted: new Set(options.restricted ?? []), screening: 'ok', handlers: [] };
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    stub.calls.push({ url, method, body, init });
    if (url.includes('/analytics/google-analytics/products/screen')) {
      const ids = (new URL(url, ORIGIN).searchParams.get('ids') ?? '').split(',').filter(Boolean).map(Number);
      stub.screenCalls.push({ url, ids, init });
      if (stub.screening === 'network-error') throw new TypeError('Failed to fetch');
      // A refused request whose body happens to look like "nothing restricted": it is still a failure.
      if (stub.screening === 'http-error') return { ok: false, status: 503, json: async () => ({ success: false, data: { restricted: [] } }) } as Response;
      if (stub.screening === 'malformed') return { ok: true, status: 200, json: async () => ({ success: true, data: { restricted: 'none' } }) } as Response;
      return { ok: true, status: 200, json: async () => ({ success: true, data: { restricted: ids.filter((id) => stub.restricted.has(id)) } }) } as Response;
    }
    for (const handler of stub.handlers) {
      const answer = handler(url, method, body);
      if (answer) return { ok: answer.ok !== false, status: answer.ok === false ? 400 : 200, json: async () => ({ success: answer.ok !== false, data: answer.data ?? null }) } as Response;
    }
    return { ok: false, status: 404, json: async () => ({ success: false }) } as Response;
  }));
  return stub;
}

/** Let pending promise callbacks run. */
export async function settle(rounds = 8): Promise<void> {
  for (let round = 0; round < rounds; round += 1) await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, 0));
  for (let round = 0; round < rounds; round += 1) await Promise.resolve();
}
