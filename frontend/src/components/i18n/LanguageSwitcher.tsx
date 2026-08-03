'use client';

import { useEffect, useState } from 'react';
import { DISPLAY_LANGUAGES, getDisplayLanguage, setDisplayLanguage } from '@/lib/i18n';

/**
 * Session 5 — Language switcher (Step 45).
 * Stores the user's preferred display language client-side. The full i18n/l10n
 * system (RTL, locale-aware formatting, translations) is Step 143/264.
 */
export default function LanguageSwitcher() {
  const [lang, setLang] = useState(getDisplayLanguage());
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  if (!mounted) return null;

  return (
    <label className="inline-flex items-center gap-2 text-xs text-gray-500">
      <span>🌐</span>
      <select
        value={lang}
        onChange={(e) => {
          setDisplayLanguage(e.target.value);
          setLang(e.target.value);
        }}
        className="rounded-md border border-gray-200 bg-white px-2 py-1 text-xs"
        title="Display language"
      >
        {DISPLAY_LANGUAGES.map((l) => (
          <option key={l.code} value={l.code}>
            {l.label}
          </option>
        ))}
      </select>
    </label>
  );
}
