'use client';

import { formatMoney, loadCurrency, loadLanguage } from '@/components/sourcing-home/preferences';
import {
  FAMILY_FALLBACK,
  normalizeCopyKey,
  resolveUiCopy,
  UI_COPY_BY_LANGUAGE,
  subscribeUiCopyRegistration,
  ensureUiCopyLanguage,
} from './uiCopy';

const RTL_LANGUAGES = new Set(['ar', 'ur', 'fa', 'he']);

export function isRtlLanguage(code: string): boolean {
  return RTL_LANGUAGES.has((code || 'en').toLowerCase());
}

export function applyDocumentLanguage(code: string): void {
  if (typeof document === 'undefined') return;
  const normalized = (code || 'en').toLowerCase();
  document.documentElement.lang = normalized;
  document.documentElement.dir = isRtlLanguage(normalized) ? 'rtl' : 'ltr';
}

type LangMap = Record<string, string>;

/**
 * Translation DATA (sentence table + word vocabulary), registered on demand.
 * The tables live in `platformTranslationData.ts` and arrive as a separate
 * chunk only when a shopper uses a non-English language (see
 * `ensurePlatformTranslations`); English sessions never download or parse
 * them. Tests register the full tables eagerly in `tests/setup.ts`. Until
 * data registers, every lookup simply misses and copy stays in English —
 * the same fallback unknown phrases have always had.
 */
let PHRASE_TRANSLATIONS: Record<string, LangMap> = {};
let VOCABULARY_BY_LANG: Record<string, Record<string, string>> = {};
let phraseDataRegistered = false;

export function registerPlatformTranslationData(data: {
  PHRASE_TRANSLATIONS: Record<string, LangMap>;
  VOCABULARY_BY_LANG: Record<string, Record<string, string>>;
}): void {
  PHRASE_TRANSLATIONS = data.PHRASE_TRANSLATIONS;
  VOCABULARY_BY_LANG = data.VOCABULARY_BY_LANG;
  phraseDataRegistered = true;
  rebuildExactPhrases();
}

let phraseDataPromise: Promise<void> | null = null;

/**
 * Load (once) and register the translation tables, plus the requested
 * language's storefront-copy chunk. Idempotent; a failed load leaves the UI
 * in English and retries on the next call. English resolves immediately —
 * it needs no tables at all.
 */
export function ensurePlatformTranslations(language: string): Promise<void> {
  const code = (language || 'en').toLowerCase();
  if (code === 'en' || typeof window === 'undefined') return Promise.resolve();
  if (!phraseDataRegistered && !phraseDataPromise) {
    phraseDataPromise = import('./platformTranslationData')
      .then((mod) => registerPlatformTranslationData(mod))
      .catch(() => {
        phraseDataPromise = null;
      });
  }
  return Promise.all([
    phraseDataPromise ?? Promise.resolve(),
    ensureUiCopyLanguage(code),
  ]).then(() => undefined);
}

// Map remaining languages to their closest supported language so all 33
// languages translate the whole storefront. Shared with the copy catalogue
// (lib/uiCopy) so there is exactly one fallback table in the app.
const FALLBACK_VOCAB_FAMILY: Record<string, string> = FAMILY_FALLBACK;

/**
 * Exact-phrase catalogue: normalized English → { language: translation }.
 *
 * Three sources are merged here, later entries winning on conflicts:
 *   1. the legacy short vocabulary (`VOCABULARY_BY_LANG`),
 *   2. the legacy sentence table (`PHRASE_TRANSLATIONS`),
 *   3. the storefront copy catalogue (`lib/uiCopy`), which covers every
 *      string the marketplace chrome and homepage render.
 *
 * Lookups fall back to the language's family (e.g. `it` → `es`) when a
 * language has no entry of its own, so a sentence never silently stays in
 * English just because one language file is complete and another is not.
 */
const EXACT_PHRASES: Map<string, LangMap> = new Map();

function registerPhrase(english: string, translations: LangMap): void {
  const key = normalizeCopyKey(english);
  if (!key) return;
  EXACT_PHRASES.set(key, { ...(EXACT_PHRASES.get(key) ?? {}), ...translations });
}

// Populated by `rebuildExactPhrases` whenever translation data or a copy
// language registers — see below, next to the compiled-vocab cache it must
// also invalidate.

/** Translation of a complete phrase, or null when the catalogue has no entry. */
function phraseFor(normalizedEnglish: string, lang: string): string | null {
  const entry = EXACT_PHRASES.get(normalizedEnglish);
  if (!entry) return null;
  return entry[lang] ?? (FALLBACK_VOCAB_FAMILY[lang] ? entry[FALLBACK_VOCAB_FAMILY[lang]] ?? null : null);
}

/**
 * One alternation regex per language plus a lookup table, instead of one regex
 * per vocabulary entry. A busy page has thousands of text nodes and the DOM
 * sync runs on every mutation, so ~500 individual `String.replace` passes per
 * node was measurable jank; a single pass per node is ~10x cheaper.
 */
interface CompiledVocab {
  regex: RegExp;
  /** Cheap pre-check: any phrase's first word present in the text. */
  trigger: RegExp;
  lookup: Map<string, string>;
}

const compiledVocabRegexCache = new Map<string, CompiledVocab>();

/**
 * (Re)build the exact-phrase catalogue from whatever data is registered so
 * far: the sentence table first, then every loaded storefront-copy language
 * (later entries win per language — the curated catalogue keeps the last
 * word, exactly as the old eager registration ordered it). Runs on each new
 * registration and drops compiled vocabularies so they rebuild against the
 * fuller catalogue.
 */
function rebuildExactPhrases(): void {
  EXACT_PHRASES.clear();
  for (const [english, translations] of Object.entries(PHRASE_TRANSLATIONS)) {
    registerPhrase(english, translations);
  }
  for (const [code, map] of Object.entries(UI_COPY_BY_LANGUAGE)) {
    for (const [normalizedKey, translation] of Object.entries(map)) {
      registerPhrase(normalizedKey, { [code]: translation });
    }
  }
  compiledVocabRegexCache.clear();
}

subscribeUiCopyRegistration(() => {
  rebuildExactPhrases();
});

/** Longest phrase the substring pass will substitute (in words). */
const MAX_SUBSTRING_PHRASE_WORDS = 4;

function isShortPhrase(english: string): boolean {
  const words = english.trim().split(/\s+/).filter(Boolean);
  return words.length > 0 && words.length <= MAX_SUBSTRING_PHRASE_WORDS;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getCompiledVocab(lang: string): CompiledVocab {
  const cached = compiledVocabRegexCache.get(lang);
  if (cached) return cached;

  const baseLang = VOCABULARY_BY_LANG[lang] ? lang : (FALLBACK_VOCAB_FAMILY[lang] || 'fr');
  const vocab: Record<string, string> = { ...(VOCABULARY_BY_LANG[baseLang] ?? {}) };

  // Single/short phrases from PHRASE_TRANSLATIONS, using the family fallback so
  // a language without its own sentence still translates it.
  for (const [eng, map] of Object.entries(PHRASE_TRANSLATIONS)) {
    if (eng.includes('\n') || !isShortPhrase(eng)) continue;
    const target = map[lang] ?? (FALLBACK_VOCAB_FAMILY[lang] ? map[FALLBACK_VOCAB_FAMILY[lang]] : undefined);
    if (target) vocab[eng] = target;
  }

  // The curated storefront catalogue wins over the legacy vocabulary. Only
  // short entries join the substring pass: whole sentences are matched exactly
  // (or sentence by sentence) by `translateText`, and substituting their words
  // inside an unknown string is what used to produce half-English copy. It also
  // keeps the per-node regex walk short enough to stay cheap on big pages.
  for (const [eng, target] of Object.entries(resolveUiCopy(lang))) {
    if (isShortPhrase(eng)) vocab[eng] = target;
  }

  const entries = Object.entries(vocab)
    .filter(([eng, target]) => eng && target && eng.toLowerCase() !== target.toLowerCase())
    .sort((a, b) => b[0].length - a[0].length);

  const lookup = new Map<string, string>();
  const alternatives: string[] = [];
  for (const [eng, replacement] of entries) {
    // Longest-first ordering means the alternation prefers the longer phrase,
    // so `first`-wins on the lookup table keeps that preference.
    if (!lookup.has(eng.toLowerCase())) lookup.set(eng.toLowerCase(), replacement);
    alternatives.push(/^[a-zA-Z0-9\s']+$/i.test(eng) ? `\\b${escapeRegExp(eng)}\\b` : escapeRegExp(eng));
  }

  // A text node that contains none of these words cannot match any phrase, so
  // the expensive alternation is skipped entirely for most of the page.
  const firstWords = [...new Set(
    entries.map(([eng]) => eng.split(/\s+/)[0].toLowerCase()).filter((word) => word.length > 1),
  )].sort((a, b) => b.length - a.length).map(escapeRegExp);

  const compiled: CompiledVocab = {
    // Alternation is ordered longest-first; `gi` keeps the previous
    // case-insensitive behaviour of the per-entry regexes.
    regex: alternatives.length > 0 ? new RegExp(alternatives.join('|'), 'gi') : /$^/,
    trigger: firstWords.length > 0 ? new RegExp(`(?:${firstWords.join('|')})`, 'i') : /$^/,
    lookup,
  };

  compiledVocabRegexCache.set(lang, compiled);
  return compiled;
}

/**
 * Split a text node into sentences so a paragraph made of several known
 * sentences still translates even when the paragraph as a whole is not in the
 * catalogue. Deliberately avoids a lookbehind regex: an unsupported regex
 * literal would break the entire bundle in older Safari.
 */
function splitIntoSentences(text: string): string[] {
  const parts: string[] = [];
  let start = 0;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (char !== '.' && char !== '!' && char !== '?' && char !== '…') continue;
    const next = text[i + 1];
    if (next === undefined || /\s/.test(next)) {
      parts.push(text.slice(start, i + 1));
      start = i + 1;
    }
  }
  if (start < text.length) parts.push(text.slice(start));
  return parts;
}

function applyVocab(text: string, { regex, trigger, lookup }: CompiledVocab): string {
  if (!trigger.test(text)) return text;
  return text.replace(regex, (matched) => {
    const replacement = lookup.get(matched.toLowerCase());
    if (replacement === undefined) return matched;
    const first = matched.charAt(0);
    if (first && first === first.toLowerCase() && first !== first.toUpperCase()) {
      return replacement.charAt(0).toLowerCase() + replacement.slice(1);
    }
    return replacement;
  });
}

export function translateText(text: string, lang: string = loadLanguage()): string {
  const code = (lang || 'en').toLowerCase();
  if (code === 'en' || !text) return text;
  const trimmed = text.trim();
  if (!trimmed) return text;

  // 1. Exact full-phrase match (case- and whitespace-insensitive)
  const direct = phraseFor(normalizeCopyKey(trimmed), code);
  if (direct) {
    return text.replace(trimmed, direct);
  }

  const rules = getCompiledVocab(code);

  // 2. Sentence-by-sentence match. Only used when every sentence resolves, so
  //    a partially-known paragraph is never reflowed or half-translated.
  const sentences = splitIntoSentences(text);
  if (sentences.length > 1) {
    const translated = sentences.map((sentence) => {
      const leading = sentence.match(/^\s*/)?.[0] ?? '';
      const core = sentence.trim();
      if (!core) return sentence;
      const hit = phraseFor(normalizeCopyKey(core), code);
      return hit ? `${leading}${hit}${sentence.slice(leading.length + core.length)}` : null;
    });
    if (translated.every((part) => part !== null)) {
      return translated.join('');
    }
  }

  // 3. Compositional multi-phrase & word-boundary replacement across the string
  return applyVocab(text, rules);
}

const textNodeState = new WeakMap<Text, { original: string; lastTranslated: string }>();
const originalNgnAmounts = new WeakMap<Text, { prefix: string; amount: number; suffix: string }>();
const originalPlaceholders = new WeakMap<Element, string>();
const originalAttributes = new WeakMap<Element, Record<string, string>>();

const NGN_PRICE_REGEX = /^(.*?)₦\s*([0-9][0-9,]*(?:\.[0-9]+)?)(.*)$/;
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'SELECT', 'OPTION', 'TEXTAREA', 'CODE', 'PRE', 'NOSCRIPT']);

/** Elements marked with any of these opt out of DOM translation entirely. */
const NO_TRANSLATE_SELECTOR = '[data-no-translate], .notranslate, [translate="no"]';

/** Visible attributes that carry copy (tooltips, accessible labels, alt text). */
const TRANSLATABLE_ATTRIBUTES = ['title', 'aria-label', 'alt'] as const;

function isTranslationExcluded(element: Element | null): boolean {
  return Boolean(element?.closest?.(NO_TRANSLATE_SELECTOR));
}

/**
 * Synchronize the rendered DOM with the active language and currency preferences.
 * Preserves original English text and original NGN amounts in WeakMaps so
 * switching between any number of languages/currencies is reversible and exact,
 * while also detecting when React writes new English text into an existing node.
 */
export function syncPlatformDomPreferences(root?: ParentNode | null): void {
  if (typeof document === 'undefined') return;
  const lang = loadLanguage();
  const currency = loadCurrency();
  applyDocumentLanguage(lang);

  const scope = root ?? document.body;
  if (!scope) return;

  const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
  let current = walker.nextNode() as Text | null;

  while (current) {
    const parent = current.parentElement;
    if (parent && !SKIP_TAGS.has(parent.tagName) && !isTranslationExcluded(parent)) {
      const val = current.nodeValue ?? '';

      // 1. Track & convert NGN price nodes across any page when currency changes
      if (!originalNgnAmounts.has(current)) {
        const match = val.match(NGN_PRICE_REGEX);
        if (match) {
          const numeric = Number(match[2].replace(/,/g, ''));
          if (Number.isFinite(numeric)) {
            originalNgnAmounts.set(current, { prefix: match[1], amount: numeric, suffix: match[3] });
          }
        }
      }
      const ngnEntry = originalNgnAmounts.get(current);
      if (ngnEntry) {
        const formatted =
          currency === 'NGN'
            ? `₦${ngnEntry.amount.toLocaleString('en-NG', { maximumFractionDigits: 2 })}`
            : formatMoney(ngnEntry.amount, currency);
        const nextPriceText = `${ngnEntry.prefix}${formatted}${ngnEntry.suffix}`;
        if (current.nodeValue !== nextPriceText) {
          current.nodeValue = nextPriceText;
        }
      } else if (val.trim().length > 0) {
        // 2. Track & translate UI text nodes when language changes
        const existing = textNodeState.get(current);
        let original = val;
        if (!existing) {
          textNodeState.set(current, { original: val, lastTranslated: val });
        } else if (val !== existing.lastTranslated && val !== existing.original) {
          // React updated this text node with new source text
          original = val;
          existing.original = val;
        } else {
          original = existing.original;
        }

        const nextText = lang === 'en' ? original : translateText(original, lang);
        const stateEntry = textNodeState.get(current)!;
        stateEntry.lastTranslated = nextText;
        if (current.nodeValue !== nextText) {
          current.nodeValue = nextText;
        }
      }
    }
    current = walker.nextNode() as Text | null;
  }

  if ('querySelectorAll' in scope) {
    // Incremental syncs are scoped to mutated subtrees; when the scope is an
    // element itself, its own placeholder/attributes are copy too (a bare
    // querySelectorAll only reaches descendants).
    const selfElement = scope instanceof Element ? scope : null;
    const inputs: Element[] = [...scope.querySelectorAll('input[placeholder], textarea[placeholder]')];
    if (selfElement?.matches('input[placeholder], textarea[placeholder]')) inputs.unshift(selfElement);
    inputs.forEach((el) => {
      if (isTranslationExcluded(el)) return;
      if (!originalPlaceholders.has(el)) {
        originalPlaceholders.set(el, el.getAttribute('placeholder') || '');
      }
      const orig = originalPlaceholders.get(el) || '';
      const next = lang === 'en' ? orig : translateText(orig, lang);
      if (el.getAttribute('placeholder') !== next) {
        el.setAttribute('placeholder', next);
      }
    });

    // Tooltips, accessible names and image alt text are copy too — they used
    // to stay English while the visible label next to them translated.
    const attributeSelector = TRANSLATABLE_ATTRIBUTES.map((attr) => `[${attr}]`).join(',');
    const attributeCarriers: Element[] = [...scope.querySelectorAll(attributeSelector)];
    if (selfElement?.matches(attributeSelector)) attributeCarriers.unshift(selfElement);
    attributeCarriers.forEach((el) => {
      if (isTranslationExcluded(el)) return;
      let originals = originalAttributes.get(el);
      if (!originals) {
        originals = {};
        originalAttributes.set(el, originals);
      }
      for (const attr of TRANSLATABLE_ATTRIBUTES) {
        if (!el.hasAttribute(attr)) continue;
        if (originals[attr] === undefined) originals[attr] = el.getAttribute(attr) || '';
        const orig = originals[attr];
        if (!orig) continue;
        const next = lang === 'en' ? orig : translateText(orig, lang);
        if (el.getAttribute(attr) !== next) el.setAttribute(attr, next);
      }
    });
  }
}

const PREFERENCE_OBSERVER_OPTIONS: MutationObserverInit = {
  childList: true,
  subtree: true,
  characterData: true,
};

/**
 * Incrementally keep a subtree's copy translated as the app renders.
 *
 * The previous implementation re-walked the ENTIRE document body on every
 * mutation batch (and two independent observers did so concurrently). On a
 * busy page — infinite scroll, live prices, typing — that was thousands of
 * text-node visits per interaction for non-English shoppers. This observer
 * instead:
 *   • collects only the subtrees that actually mutated (added elements, or
 *     the parent element of changed/added text),
 *   • coalesces a frame's worth of mutation batches into one sync,
 *   • de-duplicates nested roots (an ancestor's walk covers descendants),
 *   • disconnects while syncing, so the sync's own writes cannot schedule
 *     a redundant follow-up pass.
 * Full-document syncs still happen on preference changes (an explicit,
 * rare, user-initiated action) via `syncPlatformDomPreferences`. The
 * English/NGN fast path is unchanged: no translation work at all.
 *
 * Returns a cleanup function that stops observing.
 */
export function observePreferenceMutations(root: Node): () => void {
  if (typeof MutationObserver === 'undefined' || typeof document === 'undefined' || !root) {
    return () => undefined;
  }

  const pendingRoots = new Set<ParentNode>();
  let frameHandle: number | ReturnType<typeof setTimeout> | 0 = 0;
  let stopped = false;

  const addRoot = (node: ParentNode) => {
    for (const existing of pendingRoots) {
      if (existing === node || existing.contains(node)) return;
      if (node.contains(existing)) pendingRoots.delete(existing);
    }
    pendingRoots.add(node);
  };

  const flush = () => {
    frameHandle = 0;
    if (stopped) return;
    const roots = [...pendingRoots];
    pendingRoots.clear();
    if (!roots.length) return;
    observer.disconnect();
    try {
      for (const scopeRoot of roots) {
        if ((scopeRoot as Node).isConnected) syncPlatformDomPreferences(scopeRoot);
      }
    } finally {
      if (!stopped) observer.observe(root, PREFERENCE_OBSERVER_OPTIONS);
    }
  };

  const schedule = () => {
    if (frameHandle) return;
    frameHandle =
      typeof requestAnimationFrame === 'function'
        ? requestAnimationFrame(flush)
        : setTimeout(flush, 16);
  };

  const observer = new MutationObserver((records) => {
    if (loadLanguage() === 'en' && loadCurrency() === 'NGN') return;
    for (const record of records) {
      if (record.type === 'characterData') {
        const parent = (record.target as CharacterData).parentElement;
        if (parent) addRoot(parent);
      } else if (record.type === 'childList') {
        record.addedNodes.forEach((node) => {
          if (node.nodeType === Node.ELEMENT_NODE) {
            addRoot(node as Element);
          } else if (node.nodeType === Node.TEXT_NODE) {
            const parent = (node as Text).parentElement;
            if (parent) addRoot(parent);
          }
        });
      }
    }
    if (pendingRoots.size) schedule();
  });

  observer.observe(root, PREFERENCE_OBSERVER_OPTIONS);
  return () => {
    stopped = true;
    if (frameHandle) {
      if (typeof cancelAnimationFrame === 'function' && typeof requestAnimationFrame === 'function') {
        cancelAnimationFrame(frameHandle as number);
      } else {
        clearTimeout(frameHandle as ReturnType<typeof setTimeout>);
      }
      frameHandle = 0;
    }
    observer.disconnect();
  };
}
