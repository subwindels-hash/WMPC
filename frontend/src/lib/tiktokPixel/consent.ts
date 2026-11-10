'use client';

// ============================================================
// WMPC — TikTok Pixel: marketing-measurement consent on this device
//
// Nothing is assumed: the default is "unknown", and only an explicit
// "granted" lets a third-party script load.
//
// WHO a choice belongs to. A choice is kept per subject on this device: the
// anonymous visitor (`anon`) or one signed-in account (`u:<id>`). Each record
// carries when it was made and which version of the consent notice was shown.
//
//   • A YES is personal. It applies to the subject that gave it and to nobody
//     else: a different account on the same browser is asked for itself, and
//     an account is asked for itself even if the browser said yes before
//     anyone signed in. A signed-in customer's yes is also recorded in the
//     Consent Center, where the server enforces it before releasing anything.
//   • A NO sticks to the device. It also becomes the device default, so the
//     same person is not asked again after signing in or out.
//   • A record made under an older notice version is ignored: the question is
//     asked again.
//   • Until the session is known (page load with a stored token), there is no
//     subject and therefore no consent: nothing loads and nothing is asked.
// ============================================================

import { TIKTOK_MEASUREMENT_CONSENT_NOTICE_VERSION } from './noticeVersion';

const CONSENT_KEY = 'wmpc:tiktok-measurement-consent:v1';
export const TIKTOK_MEASUREMENT_CONSENT_CHANGED_EVENT = 'wmpc:tiktok-measurement-consent-changed';

/** Bound on how many subjects one browser remembers (shared devices). */
const MAX_REMEMBERED_SUBJECTS = 25;

export type TikTokMeasurementConsent = 'unknown' | 'granted' | 'denied';
export type TikTokMeasurementConsentSubject = 'anon' | `u:${number}`;

/** One explicit choice: what, when, and under which notice version. */
export interface TikTokMeasurementConsentRecord {
  status: Exclude<TikTokMeasurementConsent, 'unknown'>;
  /** ISO 8601 time of the click, by this device's clock. */
  at: string;
  /** Version of the consent notice shown when the choice was made. */
  policyVersion: number;
}

type SubjectRecords = Record<string, TikTokMeasurementConsentRecord>;

/**
 * Choices made on this page, kept in memory as well, so that they are honoured
 * when storage cannot be written or read (privacy mode).
 */
let memoryRecords: SubjectRecords = {};
/** The subject using this browser right now; null until the session is known. */
let activeSubject: TikTokMeasurementConsentSubject | null = null;

function storage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try { return window.localStorage; } catch { return null; }
}

function isSubject(value: string): value is TikTokMeasurementConsentSubject {
  return value === 'anon' || /^u:[1-9]\d{0,15}$/.test(value);
}

function parseRecord(value: unknown): TikTokMeasurementConsentRecord | null {
  if (!value || typeof value !== 'object') return null;
  const { status, at, policyVersion } = value as Record<string, unknown>;
  if (status !== 'granted' && status !== 'denied') return null;
  if (typeof at !== 'string' || !Number.isFinite(Date.parse(at))) return null;
  if (typeof policyVersion !== 'number' || !Number.isInteger(policyVersion) || policyVersion < 1) return null;
  return { status, at: new Date(Date.parse(at)).toISOString(), policyVersion };
}

/** Everything stored that is well-formed. Anything else is dropped, never trusted. */
function readRecords(): SubjectRecords {
  let stored: SubjectRecords | null = null;
  try {
    const raw = storage()?.getItem(CONSENT_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      const subjects = parsed && typeof parsed === 'object' ? (parsed as { subjects?: unknown }).subjects : null;
      if (subjects && typeof subjects === 'object' && !Array.isArray(subjects)) {
        stored = {};
        for (const [subject, value] of Object.entries(subjects as Record<string, unknown>)) {
          const record = isSubject(subject) ? parseRecord(value) : null;
          if (record) stored[subject] = record;
        }
      }
    }
  } catch { /* unreadable or malformed: fall through to the in-memory choices */ }
  // Per person, the most recent choice wins — so a withdrawal made in another
  // tab (newer, in storage) overrides what this page remembers, and a choice
  // made here is honoured when storage is unavailable. On a tie, "no" wins.
  const merged: SubjectRecords = { ...(stored ?? {}) };
  for (const [subject, remembered] of Object.entries(memoryRecords)) {
    const saved = merged[subject];
    const newer = !saved
      || Date.parse(remembered.at) > Date.parse(saved.at)
      || (Date.parse(remembered.at) === Date.parse(saved.at) && remembered.status === 'denied');
    if (newer) merged[subject] = remembered;
  }
  return merged;
}

function writeRecords(records: SubjectRecords): boolean {
  try {
    const store = storage();
    if (!store) return false;
    store.setItem(CONSENT_KEY, JSON.stringify({ v: 1, subjects: records }));
    return true;
  } catch {
    return false;
  }
}

/** A record counts only if it was made under the notice this build shows. */
function current(record: TikTokMeasurementConsentRecord | undefined): TikTokMeasurementConsentRecord | null {
  return record && record.policyVersion >= TIKTOK_MEASUREMENT_CONSENT_NOTICE_VERSION ? record : null;
}

function announce(): void {
  if (typeof window === 'undefined') return;
  try { window.dispatchEvent(new Event(TIKTOK_MEASUREMENT_CONSENT_CHANGED_EVENT)); } catch { /* never break the caller */ }
}

/** The subject for an account id, or the anonymous visitor. */
export function tiktokMeasurementConsentSubject(userId: number | null | undefined): TikTokMeasurementConsentSubject {
  return typeof userId === 'number' && Number.isInteger(userId) && userId > 0 ? `u:${userId}` : 'anon';
}

/**
 * Who is using the browser, from the app's session state. `null` while that is
 * not known: before the stored session has been checked, and while a sign-in
 * or session restore is in flight with no account established yet.
 */
export function tikTokMeasurementConsentSubjectForSession(session: {
  hasInitialized: boolean;
  isLoading: boolean;
  isAuthenticated: boolean;
  user: { id: number } | null;
}): TikTokMeasurementConsentSubject | null {
  if (!session.hasInitialized) return null;
  if (session.isAuthenticated && session.user) return tiktokMeasurementConsentSubject(session.user.id);
  if (session.isLoading) return null;
  return 'anon';
}

/**
 * Say who is using this browser now. `null` means "not known yet" (the session
 * is still being restored): no consent applies until it is.
 */
export function setTikTokMeasurementConsentSubject(subject: TikTokMeasurementConsentSubject | null): void {
  if (activeSubject === subject) return;
  activeSubject = subject;
  announce();
}

export function getTikTokMeasurementConsentSubject(): TikTokMeasurementConsentSubject | null {
  return activeSubject;
}

/**
 * The current subject's OWN, current record — never an inherited one. This is
 * what the server is shown as this device's opt-in.
 */
export function getTikTokMeasurementConsentRecord(): TikTokMeasurementConsentRecord | null {
  if (activeSubject === null) return null;
  return current(readRecords()[activeSubject]);
}

/** The choice that applies to the current subject on this device. */
export function getTikTokMeasurementConsent(): TikTokMeasurementConsent {
  if (activeSubject === null) return 'unknown';
  const records = readRecords();
  const own = current(records[activeSubject]);
  if (own) return own.status;
  // An account with no answer of its own inherits a "no" from the device,
  // never a "yes".
  if (activeSubject !== 'anon' && current(records.anon)?.status === 'denied') return 'denied';
  return 'unknown';
}

/** Record the current subject's explicit choice, with its time and notice version. */
export function setTikTokMeasurementConsent(consent: Exclude<TikTokMeasurementConsent, 'unknown'>): void {
  if (activeSubject === null) return;
  const record: TikTokMeasurementConsentRecord = {
    status: consent,
    at: new Date().toISOString(),
    policyVersion: TIKTOK_MEASUREMENT_CONSENT_NOTICE_VERSION,
  };
  const records = readRecords();
  records[activeSubject] = record;
  // A "no" also becomes the device default.
  if (consent === 'denied') records.anon = record;

  // Keep the newest subjects only; never drop the device default or the
  // subject that is choosing right now.
  const keep = Object.keys(records)
    .filter((subject) => subject !== 'anon' && subject !== activeSubject)
    .sort((a, b) => Date.parse(records[b].at) - Date.parse(records[a].at))
    .slice(0, MAX_REMEMBERED_SUBJECTS - 2);
  const next: SubjectRecords = {};
  for (const subject of ['anon', activeSubject, ...keep]) {
    if (records[subject]) next[subject] = records[subject];
  }

  writeRecords(next);
  // Kept in memory too: if storage could not be written (privacy mode) or
  // cannot be read later, the choice still applies to this page.
  memoryRecords = next;
  announce();
}

/** Test hook: forget in-memory choices and the current subject. */
export function resetTikTokMeasurementConsentForTests(): void {
  memoryRecords = {};
  activeSubject = null;
}
