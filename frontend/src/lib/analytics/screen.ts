'use client';

// ============================================================
// WMPC — Google Analytics: which products must never be named.
//
// On this platform a medicine is an ordinary product with a pharmacy record
// attached, so it turns up in the general catalogue, in search results and in
// carts, and nothing in a product payload marks it. Before any product is
// named in an event, the server is asked which of the ids are pharmacy
// products (GET /analytics/google-analytics/products/screen). Those are left
// out.
//
// Fails closed. An id is reported only after the server has said it is not a
// pharmacy product; when the server cannot be asked, or answers anything
// unexpected, every id asked about is treated as one.
//
// Like the rest of this folder it uses its own `fetch`, so a failed request
// can never trigger a token refresh or a redirect to /login.
// ============================================================

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || '/api/v1';
const SCREEN_PATH = '/analytics/google-analytics/products/screen';
/** The server answers for at most this many ids per request. */
const MAX_IDS_PER_REQUEST = 100;
const REQUEST_TIMEOUT_MS = 8_000;
/** How long an answer is trusted. A listing can become a pharmacy listing later. */
const ANSWER_TTL_MS = 10 * 60_000;
/** After a failure, do not ask about the same ids again for this long. */
const FAILURE_TTL_MS = 30_000;
const MAX_REMEMBERED_IDS = 2_000;

interface Answer {
  restricted: boolean;
  expires: number;
}

const answers = new Map<number, Answer>();
const inFlight = new Map<number, Promise<void>>();

function validId(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 && value < 1e12;
}

function remember(id: number, restricted: boolean, ttl: number): void {
  if (answers.size >= MAX_REMEMBERED_IDS && !answers.has(id)) {
    // Forget the oldest answers; they are asked for again if needed.
    let drop = Math.ceil(MAX_REMEMBERED_IDS / 4);
    for (const key of answers.keys()) {
      answers.delete(key);
      drop -= 1;
      if (drop <= 0) break;
    }
  }
  answers.set(id, { restricted, expires: Date.now() + ttl });
}

function known(id: number): Answer | null {
  const answer = answers.get(id);
  if (!answer) return null;
  if (answer.expires <= Date.now()) {
    answers.delete(id);
    return null;
  }
  return answer;
}

async function ask(ids: number[]): Promise<void> {
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS) : null;
  let restricted: Set<number> | null = null;
  try {
    const response = await fetch(`${API_BASE_URL}${SCREEN_PATH}?ids=${ids.join(',')}`, {
      method: 'GET',
      credentials: 'omit',
      signal: controller?.signal,
    });
    if (response.ok) {
      const payload: unknown = await response.json();
      const data = payload && typeof payload === 'object' ? (payload as { data?: unknown }).data : null;
      const list = data && typeof data === 'object' ? (data as { restricted?: unknown }).restricted : null;
      // Only a well-formed answer counts: a list of ids, each one of those asked about.
      if (Array.isArray(list) && list.every((id) => validId(id) && ids.includes(id))) restricted = new Set(list as number[]);
    }
  } catch {
    restricted = null;
  } finally {
    if (timer) clearTimeout(timer);
  }
  for (const id of ids) {
    if (restricted) remember(id, restricted.has(id), ANSWER_TTL_MS);
    else remember(id, true, FAILURE_TTL_MS);
  }
}

/**
 * The ids, out of the ones given, that must not be named — if every one of
 * them has already been answered for. Null when the server has to be asked.
 */
export function restrictedProductsIfKnown(ids: readonly unknown[]): Set<number> | null {
  const restricted = new Set<number>();
  for (const id of ids) {
    if (!validId(id)) continue;
    const answer = known(id);
    if (!answer) return null;
    if (answer.restricted) restricted.add(id);
  }
  return restricted;
}

/**
 * The ids, out of the ones given, that must not be named. Asks the server
 * about the ones not yet known. Never rejects; when in doubt an id is in the
 * answer.
 */
export async function restrictedProducts(ids: readonly unknown[]): Promise<Set<number>> {
  const wanted = [...new Set(ids.filter(validId))];
  try {
    if (typeof window === 'undefined') return new Set(wanted);
    const unknown = wanted.filter((id) => !known(id) && !inFlight.has(id));
    for (let start = 0; start < unknown.length; start += MAX_IDS_PER_REQUEST) {
      const batch = unknown.slice(start, start + MAX_IDS_PER_REQUEST);
      const request = ask(batch).finally(() => { for (const id of batch) inFlight.delete(id); });
      for (const id of batch) inFlight.set(id, request);
    }
    await Promise.all(wanted.map((id) => inFlight.get(id)).filter(Boolean));
    const restricted = new Set<number>();
    for (const id of wanted) {
      const answer = known(id);
      if (!answer || answer.restricted) restricted.add(id);
    }
    return restricted;
  } catch {
    return new Set(wanted);
  }
}

/** Test hook: forget every answer. */
export function resetProductScreeningForTests(): void {
  answers.clear();
  inFlight.clear();
}
