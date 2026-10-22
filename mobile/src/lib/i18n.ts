import { useCallback } from "react";
import { useAppSelector } from "../store";
import { FOOTER_COPY, type FooterCopyKey } from "./footerCopy.generated";

/**
 * Mobile display-language layer.
 *
 * WMPC keeps ONE translation catalogue: the storefront copy in
 * `frontend/src/lib/uiCopy`. `scripts/generate-footer-copy.cjs` copies the
 * strings this app renders into `footerCopy.generated.ts`, so the same English
 * string shows the same translation on web and in the app — no second,
 * drifting catalogue.
 *
 * The shopper's language lives in the existing `prefs.locale` preference
 * (persisted by `store/prefsSlice`), so nothing here introduces new storage and
 * an existing choice is never reset.
 */

export interface LanguageOption {
  /** ISO 639-1 (or `pcm`) language code. */
  code: string;
  /** BCP-47 tag stored in `prefs.locale` and used for locale-aware formatting. */
  tag: string;
  /** Endonym — a language is always listed in its own language. */
  label: string;
  /** Right-to-left script (Arabic). */
  rtl?: boolean;
}

/**
 * Languages with a completed catalogue on web (`UI_COPY_LANGUAGES`). Every
 * string the footer renders is translated in all of them — see the coverage
 * table in `footerCopy.generated.ts`.
 */
export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: "en", tag: "en-NG", label: "English" },
  { code: "fr", tag: "fr-FR", label: "Français" },
  { code: "es", tag: "es-ES", label: "Español" },
  { code: "pt", tag: "pt-PT", label: "Português" },
  { code: "de", tag: "de-DE", label: "Deutsch" },
  { code: "ha", tag: "ha-NG", label: "Hausa" },
  { code: "ig", tag: "ig-NG", label: "Igbo" },
  { code: "yo", tag: "yo-NG", label: "Yorùbá" },
  { code: "pcm", tag: "pcm-NG", label: "Naija Pidgin" },
  { code: "sw", tag: "sw-KE", label: "Kiswahili" },
  { code: "ar", tag: "ar-AE", label: "العربية", rtl: true },
  { code: "zh", tag: "zh-CN", label: "中文" },
];

export const DEFAULT_LANGUAGE = SUPPORTED_LANGUAGES[0];

/** `'fr-FR'` → French; an unknown or missing tag → English. */
export function languageFor(locale?: string | null): LanguageOption {
  const code = String(locale ?? "").trim().toLowerCase().split(/[-_]/)[0];
  return (
    SUPPORTED_LANGUAGES.find((language) => language.code === code) ??
    DEFAULT_LANGUAGE
  );
}

/**
 * Translates one footer string. Falls back to the English source when a
 * language has not translated it yet — never to an empty label.
 */
export function translate(key: FooterCopyKey, language: string): string {
  const code = languageFor(language).code;
  if (code === DEFAULT_LANGUAGE.code) return key;
  return FOOTER_COPY[code]?.[key] ?? key;
}

export interface Copy {
  language: LanguageOption;
  /** Locale tag for `Intl` (dates, numbers) — e.g. `fr-FR`. */
  locale: string;
  rtl: boolean;
  t: (key: FooterCopyKey) => string;
}

/** Reads the shopper's language preference and returns a bound translator. */
export function useCopy(): Copy {
  const stored = useAppSelector((state) => state.prefs.locale);
  const language = languageFor(stored);
  const t = useCallback(
    (key: FooterCopyKey) => translate(key, language.code),
    [language.code],
  );
  return { language, locale: language.tag, rtl: Boolean(language.rtl), t };
}

export default useCopy;
