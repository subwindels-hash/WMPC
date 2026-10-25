/**
 * Unified search — mode 3 (image) text extraction.
 *
 * OPTIONAL and OFF by default. WMPC ships no third-party OCR provider: an
 * operator must configure `SEARCH_OCR_API_URL` + `SEARCH_OCR_API_KEY` (a
 * private or approved provider) before any pixel leaves the API. When it is not
 * configured the image mode still works — visual matching only — and the
 * capabilities endpoint says so plainly.
 *
 * Contract (deliberately provider-agnostic, JSON in/out):
 *   POST {SEARCH_OCR_API_URL}
 *   Authorization: Bearer {SEARCH_OCR_API_KEY}
 *   Content-Type: application/json  { "image": "<base64>", "mimeType": "image/jpeg" }
 *   200 → { "text": "..." } | { "data": { "text": "..." } } | { "words": ["..."] }
 * Any non-2xx, timeout or unparseable body yields `null` — OCR never fails a
 * search, and an OCR outage is reported to the shopper as "text extraction
 * unavailable", never as a fake result.
 */
import { env } from '../config/env.js';

export interface OcrResult {
  text: string;
  provider: 'configured';
  terms: string[];
  durationMs: number;
}

export function ocrEnabled(): boolean {
  return Boolean(env.SEARCH_OCR_API_URL && env.SEARCH_OCR_API_KEY);
}

/** Turn OCR text into catalogue search terms (stopword-free, length-bounded). */
export function ocrSearchTerms(text: string, limit = 6): string[] {
  const stopwords = new Set(['the', 'and', 'for', 'with', 'from', 'www', 'http', 'https', 'com', 'ng', 'price', 'item', 'code']);
  return [...new Set(
    text
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .map((token) => token.trim())
      .filter((token) => token.length >= 3 && token.length <= 24 && !stopwords.has(token)),
  )].slice(0, limit);
}

export async function extractImageText(image: Buffer, mimeType = 'image/jpeg'): Promise<OcrResult | null> {
  if (!ocrEnabled() || !image?.length) return null;
  const startedAt = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), env.SEARCH_OCR_TIMEOUT_MS);
  try {
    const response = await fetch(env.SEARCH_OCR_API_URL as string, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.SEARCH_OCR_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ image: image.toString('base64'), mimeType }),
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const body = (await response.json()) as { text?: unknown; data?: { text?: unknown }; words?: unknown };
    const raw = typeof body?.text === 'string'
      ? body.text
      : typeof body?.data?.text === 'string'
        ? body.data.text
        : Array.isArray(body?.words)
          ? body.words.filter((word): word is string => typeof word === 'string').join(' ')
          : '';
    const text = raw.trim().slice(0, 2000);
    if (!text) return null;
    return { text, provider: 'configured', terms: ocrSearchTerms(text), durationMs: Date.now() - startedAt };
  } catch {
    return null; // timeout / network / parse — degrade to visual-only matching
  } finally {
    clearTimeout(timer);
  }
}
