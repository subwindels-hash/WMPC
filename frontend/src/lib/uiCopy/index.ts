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
 */
import { EN_UI_COPY } from './en';
import { FR_UI_COPY } from './fr';
import { ES_UI_COPY } from './es';
import { PT_UI_COPY } from './pt';
import { DE_UI_COPY } from './de';
import { AR_UI_COPY } from './ar';
import { ZH_UI_COPY } from './zh';
import { HA_UI_COPY } from './ha';
import { YO_UI_COPY } from './yo';
import { IG_UI_COPY } from './ig';
import { PCM_UI_COPY } from './pcm';
import { SW_UI_COPY } from './sw';

/** Normalized key: single-spaced, trimmed, lowercased (matching is case-insensitive). */
export function normalizeCopyKey(text: string): string {
  return text.replace(/\s+/g, ' ').trim().toLowerCase();
}

/** Language code → raw `English<TAB>translation` block. */
const RAW_COPY: Record<string, string> = {
  fr: FR_UI_COPY,
  es: ES_UI_COPY,
  pt: PT_UI_COPY,
  de: DE_UI_COPY,
  ar: AR_UI_COPY,
  zh: ZH_UI_COPY,
  ha: HA_UI_COPY,
  yo: YO_UI_COPY,
  ig: IG_UI_COPY,
  pcm: PCM_UI_COPY,
  sw: SW_UI_COPY,
};

function parseCopyBlock(block: string): Record<string, string> {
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

/** Parsed source copy for the languages that have their own file. */
export const UI_COPY_BY_LANGUAGE: Record<string, Record<string, string>> = Object.fromEntries(
  Object.entries(RAW_COPY).map(([code, block]) => [code, parseCopyBlock(block)]),
);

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

const resolvedCache = new Map<string, Record<string, string>>();

/**
 * Resolved copy map for a language: its own translations, or its family's.
 * `en` resolves to an empty map (English needs no translation).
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

/** English source strings, in catalogue order. */
export const UI_COPY_EN: readonly string[] = EN_UI_COPY;
export { EN_UI_COPY };

/**
 * English → language maps, used by the translator to register exact phrases.
 */
export const UI_COPY_TRANSLATIONS: Record<string, Record<string, string>> = (() => {
  const out: Record<string, Record<string, string>> = {};
  for (const english of EN_UI_COPY) {
    const key = normalizeCopyKey(english);
    const perLanguage: Record<string, string> = {};
    for (const [code, map] of Object.entries(UI_COPY_BY_LANGUAGE)) {
      if (map[key]) perLanguage[code] = map[key];
    }
    if (Object.keys(perLanguage).length > 0) out[english] = perLanguage;
  }
  return out;
})();

/** Languages that ship their own copy file. */
export const UI_COPY_LANGUAGES = Object.keys(RAW_COPY);
