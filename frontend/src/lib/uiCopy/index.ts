/**
 * Storefront copy catalogue.
 *
 * The English source list in `en.ts` is the single source of truth. Each
 * language file translates the same strings, one `English<TAB>translation`
 * pair per line. Everything is compiled into plain lookup maps here.
 *
 * Coverage contract (enforced by `tests/lib/uiCopy.test.ts`):
 *   • every English key is translated in every language file, and
 *   • no translation is left identical to its English source (except for
 *     genuine loanwords such as "SMS", "eSIM", "OTP", "WMPC").
 *
 * Languages without a dedicated file reuse their closest supported language
 * (see `FAMILY_FALLBACK`) so the storefront never falls back to English mid
 * sentence. That is the same compromise the word-level vocabulary already
 * makes; add a file here to give a language its own wording.
 *
 * BUNDLE SHAPE: this module is the lightweight registry only — it does NOT
 * statically import the per-language tables (~590 KB of strings). In the
 * browser each language arrives as its own chunk the first time a shopper
 * actually selects it (`ensureUiCopyLanguage`); English sessions download
 * none of them. Tests and any consumer that needs the full catalogue
 * synchronously import `./full`, which registers every language up front.
 */

export { EN_UI_COPY } from './en';
export { EN_UI_COPY as UI_COPY_EN } from './en';

/** Normalized key: single-spaced, trimmed, lowercased (matching is case-insensitive). */
export function normalizeCopyKey(text: string): string {
  return text.replace(/\s+/g, ' ').trim().toLowerCase();
}

/** Parse a raw `English<TAB>translation` block into a normalized lookup map. */
export function parseCopyBlock(block: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const rawLine of block.split('\n')) {
    const line = rawLine.replace(/\r$/, '');
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const tab = line.indexOf('\t');
    if (tab === -1) continue;
    const key = normalizeCopyKey(line.slice(0, tab));
    const value = line.slice(tab + 1).trim();
    if (key && value) out[key] = value;
  }
  return out;
}

/** Languages that ship their own copy file. */
export const UI_COPY_LANGUAGES: readonly string[] = [
  'fr', 'es', 'pt', 'de', 'ar', 'zh', 'ha', 'yo', 'ig', 'pcm', 'sw',
];

/**
 * Languages without a dedicated translation file report as their closest
 * supported language instead of English — a translated sentence in a related
 * language is more useful to a shopper than an untranslated English one.
 */
export const FAMILY_FALLBACK: Record<string, string> = {
  it: 'es',
  nl: 'de',
  ru: 'fr',
  tr: 'de',
  ur: 'ar',
  fa: 'ar',
  he: 'ar',
  hi: 'fr',
  bn: 'fr',
  ja: 'zh',
  ko: 'zh',
  id: 'es',
  vi: 'fr',
  am: 'sw',
  zu: 'sw',
  xh: 'sw',
  af: 'de',
  so: 'sw',
  rw: 'sw',
  tw: 'ha',
  wo: 'fr',
};

/**
 * Parsed source copy for the languages registered so far. Starts empty in
 * the browser and fills in per selected language; `./full` registers all of
 * them synchronously for tests.
 */
export const UI_COPY_BY_LANGUAGE: Record<string, Record<string, string>> = {};

const resolvedCache = new Map<string, Record<string, string>>();

/**
 * Resolved copy map for a language: its own translations, or its family's.
 * `en` resolves to an empty map (English needs no translation). A language
 * whose chunk has not loaded yet also resolves to an empty map — the DOM
 * sync re-runs once `ensureUiCopyLanguage` registers it.
 */
export function resolveUiCopy(language: string): Record<string, string> {
  const code = (language || 'en').toLowerCase();
  if (code === 'en') return {};
  const cached = resolvedCache.get(code);
  if (cached) return cached;
  const map = UI_COPY_BY_LANGUAGE[code] ?? UI_COPY_BY_LANGUAGE[FAMILY_FALLBACK[code] ?? ''] ?? {};
  resolvedCache.set(code, map);
  return map;
}

type RegistrationListener = (language: string) => void;
const registrationListeners = new Set<RegistrationListener>();

/** Observe copy registrations (the translator rebuilds its phrase index). */
export function subscribeUiCopyRegistration(listener: RegistrationListener): () => void {
  registrationListeners.add(listener);
  return () => {
    registrationListeners.delete(listener);
  };
}

/** Register an already-parsed copy map for a language. */
export function registerUiCopyMap(language: string, map: Record<string, string>): void {
  const code = language.toLowerCase();
  UI_COPY_BY_LANGUAGE[code] = map;
  resolvedCache.clear();
  for (const listener of registrationListeners) {
    try {
      listener(code);
    } catch {
      /* a listener must never break registration */
    }
  }
}

/** Register a raw copy block (one language file's contents). */
export function registerUiCopyBlock(language: string, rawBlock: string): void {
  registerUiCopyMap(language, parseCopyBlock(rawBlock));
}

/**
 * Per-language chunk loaders. Each entry is a static dynamic import so the
 * bundler emits exactly one chunk per language file; the map itself is a few
 * hundred bytes in the shared bundle.
 */
const LOADERS: Record<string, () => Promise<string>> = {
  fr: async () => (await import(/* webpackChunkName: "uicopy-fr" */ './fr')).FR_UI_COPY,
  es: async () => (await import(/* webpackChunkName: "uicopy-es" */ './es')).ES_UI_COPY,
  pt: async () => (await import(/* webpackChunkName: "uicopy-pt" */ './pt')).PT_UI_COPY,
  de: async () => (await import(/* webpackChunkName: "uicopy-de" */ './de')).DE_UI_COPY,
  ar: async () => (await import(/* webpackChunkName: "uicopy-ar" */ './ar')).AR_UI_COPY,
  zh: async () => (await import(/* webpackChunkName: "uicopy-zh" */ './zh')).ZH_UI_COPY,
  ha: async () => (await import(/* webpackChunkName: "uicopy-ha" */ './ha')).HA_UI_COPY,
  yo: async () => (await import(/* webpackChunkName: "uicopy-yo" */ './yo')).YO_UI_COPY,
  ig: async () => (await import(/* webpackChunkName: "uicopy-ig" */ './ig')).IG_UI_COPY,
  pcm: async () => (await import(/* webpackChunkName: "uicopy-pcm" */ './pcm')).PCM_UI_COPY,
  sw: async () => (await import(/* webpackChunkName: "uicopy-sw" */ './sw')).SW_UI_COPY,
};

const inflightLoads = new Map<string, Promise<void>>();

/**
 * Load and register the copy chunk for a language (or its family fallback).
 * Idempotent and single-flight: concurrent callers share one download, and a
 * failed load is retried on the next call. English and already-registered
 * languages resolve immediately.
 */
export function ensureUiCopyLanguage(language: string): Promise<void> {
  const code = (language || 'en').toLowerCase();
  if (code === 'en') return Promise.resolve();
  const target = LOADERS[code] ? code : FAMILY_FALLBACK[code];
  if (!target || UI_COPY_BY_LANGUAGE[target]) return Promise.resolve();
  const existing = inflightLoads.get(target);
  if (existing) return existing;
  const load = LOADERS[target]()
    .then((block) => registerUiCopyBlock(target, block))
    .catch(() => {
      /* stay in English; a later ensure call retries */
    })
    .finally(() => {
      inflightLoads.delete(target);
    });
  inflightLoads.set(target, load);
  return load;
}
