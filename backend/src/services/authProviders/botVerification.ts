// ============================================================
// WMPC — Bot challenge verification (server-side only)
//
// reCAPTCHA and Turnstile tokens are verified against the provider's own
// Siteverify endpoint. Nothing here trusts the browser: a widget rendering
// successfully proves nothing, and the secret never leaves the server.
//
// Both providers share one response shape (`success`, `error-codes`,
// `hostname`, optional `score`/`action`). The checks are deliberately stricter
// than "success === true":
//   · tokens must be present and non-empty;
//   · the reported hostname must be one we configured (a token minted on
//     someone else's site is not evidence a WMPC form was solved);
//   · reCAPTCHA v3 must meet the configured score AND carry the exact action
//     for the form;
//   · challenge timestamps must be recent;
//   · re-use is rejected by the caller's single-use store.
// ============================================================

import type { BotProviderId } from './authProvider.constants.js';

export type FetchLike = (
  url: string,
  init?: { method?: string; headers?: Record<string, string>; body?: string },
) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;

export interface BotVerifyOptions {
  secret: string;
  token: string;
  remoteIp?: string;
  expectedHostnames?: string[];
  expectedAction?: string;
  minScore?: number;
  clock?: () => number;
  fetchImpl?: FetchLike;
  /** Point at a stub in tests; defaults to the real endpoint. */
  endpoint?: string;
}

export interface BotVerifyResult {
  success: boolean;
  provider: BotProviderId;
  errorCodes: string[];
  hostname?: string;
  action?: string;
  score?: number;
  /** Safe, non-secret explanation for logs/admins. */
  reason?: string;
}

/** 15 minutes — far longer than a challenge token lives, short enough to stop replay of old proofs. */
const MAX_CHALLENGE_AGE_SECONDS = 15 * 60;

const RECAPTCHA_ENDPOINT = 'https://www.google.com/recaptcha/api/siteverify';
const TURNSTILE_ENDPOINT = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

function parseErrorCodes(body: Record<string, unknown>): string[] {
  const codes = body['error-codes'] ?? body.error_codes;
  return Array.isArray(codes) ? codes.map(String) : [];
}

function asRecord(body: unknown): Record<string, unknown> {
  return body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
}

function hostnameAllowed(hostname: string | undefined, expected: string[] | undefined): boolean {
  if (!expected || expected.length === 0) return false;
  if (!hostname) return false;
  const normalised = hostname.toLowerCase();
  return expected.some((entry) => String(entry).toLowerCase() === normalised);
}

function challengeFresh(body: Record<string, unknown>, nowSeconds: number): boolean {
  const raw = body.challenge_ts;
  if (typeof raw !== 'string') return true; // Turnstile omits it for some modes.
  const parsed = Date.parse(raw);
  if (!Number.isFinite(parsed)) return false;
  const ageSeconds = nowSeconds - Math.floor(parsed / 1000);
  // A provider response with a timestamp materially in the future is not a
  // fresh proof. Allow only a small clock-skew window, then cap token age.
  return ageSeconds >= -60 && ageSeconds <= MAX_CHALLENGE_AGE_SECONDS;
}

async function siteverify(
  url: string,
  params: Record<string, string>,
  fetchImpl?: FetchLike,
): Promise<Record<string, unknown>> {
  const impl = fetchImpl ?? (globalThis.fetch as unknown as FetchLike);
  if (!impl) throw new Error('No fetch implementation available for bot verification');
  const body = new URLSearchParams(params).toString();
  const response = await impl(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  if (!response.ok) throw new Error(`Siteverify request failed with HTTP ${response.status}`);
  return asRecord(await response.json());
}

export async function verifyRecaptchaToken(options: BotVerifyOptions): Promise<BotVerifyResult> {
  const provider: BotProviderId = 'recaptcha';
  const now = Math.floor((options.clock?.() ?? Date.now()) / 1000);
  if (!options.secret) return { success: false, provider, errorCodes: ['missing-input-secret'], reason: 'reCAPTCHA secret is not configured' };
  if (!options.token || !options.token.trim()) {
    return { success: false, provider, errorCodes: ['missing-input-response'], reason: 'No challenge token was supplied' };
  }

  let body: Record<string, unknown>;
  try {
    body = await siteverify(
      options.endpoint ?? RECAPTCHA_ENDPOINT,
      {
        secret: options.secret,
        response: options.token,
        ...(options.remoteIp ? { remoteip: options.remoteIp } : {}),
      },
      options.fetchImpl,
    );
  } catch (error) {
    return { success: false, provider, errorCodes: ['verification-unavailable'], reason: (error as Error).message };
  }

  const errorCodes = parseErrorCodes(body);
  const hostname = typeof body.hostname === 'string' ? body.hostname : undefined;
  const action = typeof body.action === 'string' ? body.action : undefined;
  const score = typeof body.score === 'number' ? body.score : undefined;

  if (body.success !== true) {
    return { success: false, provider, errorCodes, hostname, action, score, reason: `Provider rejected the token (${errorCodes.join(', ') || 'no reason given'})` };
  }
  if (!hostnameAllowed(hostname, options.expectedHostnames)) {
    return { success: false, provider, errorCodes: ['invalid-hostname'], hostname, action, score, reason: 'Token was not issued for an allowed hostname' };
  }
  if (!challengeFresh(body, now)) {
    return { success: false, provider, errorCodes: ['stale-challenge'], hostname, action, score, reason: 'Challenge is too old' };
  }
  if (typeof options.minScore === 'number' || typeof options.expectedAction === 'string') {
    if (typeof score !== 'number') {
      return { success: false, provider, errorCodes: ['missing-score'], hostname, action, reason: 'reCAPTCHA v3 response carried no score' };
    }
    if (typeof options.minScore === 'number' && score < options.minScore) {
      return { success: false, provider, errorCodes: ['score-below-threshold'], hostname, action, score, reason: `Score ${score} is below the configured minimum ${options.minScore}` };
    }
    if (typeof options.expectedAction === 'string' && action !== options.expectedAction) {
      return { success: false, provider, errorCodes: ['action-mismatch'], hostname, action, score, reason: 'Token action does not match the protected form' };
    }
  }

  return { success: true, provider, errorCodes, hostname, action, score };
}

export async function verifyTurnstileToken(options: BotVerifyOptions): Promise<BotVerifyResult> {
  const provider: BotProviderId = 'turnstile';
  const now = Math.floor((options.clock?.() ?? Date.now()) / 1000);
  if (!options.secret) return { success: false, provider, errorCodes: ['missing-input-secret'], reason: 'Turnstile secret is not configured' };
  if (!options.token || !options.token.trim()) {
    return { success: false, provider, errorCodes: ['missing-input-response'], reason: 'No challenge token was supplied' };
  }

  let body: Record<string, unknown>;
  try {
    body = await siteverify(
      options.endpoint ?? TURNSTILE_ENDPOINT,
      {
        secret: options.secret,
        response: options.token,
        ...(options.remoteIp ? { remoteip: options.remoteIp } : {}),
      },
      options.fetchImpl,
    );
  } catch (error) {
    return { success: false, provider, errorCodes: ['verification-unavailable'], reason: (error as Error).message };
  }

  const errorCodes = parseErrorCodes(body);
  const hostname = typeof body.hostname === 'string' ? body.hostname : undefined;

  if (body.success !== true) {
    return { success: false, provider, errorCodes, hostname, reason: `Provider rejected the token (${errorCodes.join(', ') || 'no reason given'})` };
  }
  if (!hostnameAllowed(hostname, options.expectedHostnames)) {
    return { success: false, provider, errorCodes: ['invalid-hostname'], hostname, reason: 'Token was not issued for an allowed hostname' };
  }
  if (!challengeFresh(body, now)) {
    return { success: false, provider, errorCodes: ['stale-challenge'], hostname, reason: 'Challenge is too old' };
  }

  return { success: true, provider, errorCodes, hostname };
}

/** Verification entry point keyed by provider id. */
export function verifyBotToken(provider: BotProviderId, options: BotVerifyOptions): Promise<BotVerifyResult> {
  return provider === 'recaptcha' ? verifyRecaptchaToken(options) : verifyTurnstileToken(options);
}

// ---------------------------------------------------------------------------
// Credential probes (used by the Super Admin "Validate" action)
// ---------------------------------------------------------------------------

const SECRET_REJECT_CODES = new Set([
  'invalid-input-secret',
  'missing-input-secret',
  'invalid-keys',
  'bad-request',
]);

export interface SecretProbeResult {
  /** Whether the provider recognised the secret. `null` = inconclusive. */
  recognised: boolean | null;
  detail: string;
  errorCodes: string[];
}

/**
 * A Siteverify call with an obviously invalid token distinguishes "this secret
 * is wrong" (`invalid-input-secret`) from "this token is wrong"
 * (`invalid-input-response`). That gives the administrator a real credential
 * check without inventing a credential or waiting for a user to solve a
 * challenge.
 */
export async function probeBotSecret(
  provider: BotProviderId,
  secret: string,
  fetchImpl?: FetchLike,
  endpoint?: string,
): Promise<SecretProbeResult> {
  const url = endpoint ?? (provider === 'recaptcha' ? RECAPTCHA_ENDPOINT : TURNSTILE_ENDPOINT);
  try {
    const body = await siteverify(url, { secret, response: 'wmpc-configuration-probe' }, fetchImpl);
    const codes = parseErrorCodes(body);
    if (body.success === true) {
      return { recognised: true, detail: 'The provider accepted the probe request.', errorCodes: codes };
    }
    if (codes.some((code) => SECRET_REJECT_CODES.has(code))) {
      return { recognised: false, detail: `The provider rejected the secret (${codes.join(', ')}).`, errorCodes: codes };
    }
    return {
      recognised: true,
      detail: 'The provider recognised the secret and rejected the dummy token, which is the expected result.',
      errorCodes: codes,
    };
  } catch (error) {
    return { recognised: null, detail: `The provider could not be reached: ${(error as Error).message}`, errorCodes: [] };
  }
}
