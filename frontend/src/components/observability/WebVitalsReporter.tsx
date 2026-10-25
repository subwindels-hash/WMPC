'use client';

import { useEffect, useRef } from 'react';
import { useReportWebVitals } from 'next/web-vitals';

// Structural subset of the web-vitals Metric next/web-vitals hands back
// (its type isn't re-exported from the package entry).
type WebVitalMetric = {
  name: string;
  id: string;
  rating: string;
  value: number;
  delta: number;
  navigationType?: string;
};

/**
 * Privacy-safe Core Web Vitals beacon.
 *
 * - Production only; 10% of page loads are sampled, decided once per tab
 *   session so a sampled load reports all its metrics or none.
 * - Posts a fixed, flat shape (name/rating/value/delta/navigationType/path)
 *   to `/api/internal/web-vitals`. No user id, no query string, no hash,
 *   no headers beyond the default same-origin request.
 * - Batches and flushes with `sendBeacon` on page hide, plus a 10 s timer,
 *   so delayed metrics (INP, final CLS) are not lost and beacon volume
 *   stays one request per batch rather than one per metric.
 * - Every failure is swallowed: telemetry must never affect the storefront.
 */

const ENDPOINT = '/api/internal/web-vitals';
const SAMPLE_RATE = 0.1;
const FLUSH_INTERVAL_MS = 10_000;
const SESSION_KEY = 'wmpc:vitals-sampled';

type VitalsSample = {
  name: string;
  id: string;
  rating: string;
  value: number;
  delta: number;
  navigationType: string;
  path: string;
};

function isSampled(): boolean {
  if (process.env.NODE_ENV !== 'production') return false;
  try {
    const existing = window.sessionStorage.getItem(SESSION_KEY);
    if (existing !== null) return existing === '1';
    const chosen = Math.random() < SAMPLE_RATE;
    window.sessionStorage.setItem(SESSION_KEY, chosen ? '1' : '0');
    return chosen;
  } catch {
    // sessionStorage unavailable (private mode restrictions): fail closed,
    // never block rendering or navigation on instrumentation.
    return false;
  }
}

export default function WebVitalsReporter() {
  const queue = useRef<VitalsSample[]>([]);
  const sampled = useRef(false);

  useEffect(() => {
    sampled.current = isSampled();
    if (!sampled.current) return;

    const flush = () => {
      const batch = queue.current;
      if (!batch.length) return;
      queue.current = [];
      try {
        const body = JSON.stringify(batch);
        if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
          const ok = navigator.sendBeacon(ENDPOINT, new Blob([body], { type: 'application/json' }));
          if (ok) return;
        }
        // Fallback when sendBeacon is unavailable or rejects the payload.
        void fetch(ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body,
          keepalive: true,
          credentials: 'same-origin',
        }).catch(() => undefined);
      } catch {
        // Re-queue would risk unbounded growth on persistent failure; drop.
      }
    };

    const timer = window.setInterval(flush, FLUSH_INTERVAL_MS);
    const onHide = () => flush();
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onHide);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onHide);
      flush();
    };
  }, []);

  useReportWebVitals((metric: WebVitalMetric) => {
    if (!sampled.current) return;
    try {
      queue.current.push({
        name: metric.name,
        id: metric.id,
        rating: metric.rating,
        value: Math.round(metric.value * 100) / 100,
        delta: Math.round(metric.delta * 100) / 100,
        navigationType: metric.navigationType ?? 'unknown',
        // Pathname only — query strings and hashes can carry search terms
        // or tokens and must never leave the device.
        path: window.location.pathname || '/',
      });
    } catch {
      /* instrumentation must never throw into the app */
    }
  });

  return null;
}
