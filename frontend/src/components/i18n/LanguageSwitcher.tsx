'use client';

import { useEffect, useState } from 'react';
import MarketplaceIcon from '@/components/marketplace-home/MarketplaceIcon';
import { DISPLAY_LANGUAGES, getDisplayLanguage, setDisplayLanguage } from '@/lib/i18n';

/**
 * Session 5 — Language switcher (Step 45).
 * Stores the user's preferred display language client-side. The full i18n/l10n
 * system (RTL, locale-aware formatting, translations) is Step 143/264.
 */
export default function LanguageSwitcher() {
  const [lang, setLang] = useState(getDisplayLanguage());
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const sync = () => setLang(getDisplayLanguage());
    window.addEventListener('wmpc:prefs-changed', sync);
    return () => window.removeEventListener('wmpc:prefs-changed', sync);
  }, []);

  if (!mounted) return null;

  return (
    <div className="relative inline-flex h-9 shrink-0 items-center">
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="pointer-events-none absolute left-2.5 h-4 w-4 shrink-0 text-slate-500"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="M3.6 9h16.8M3.6 15h16.8" />
        <path d="M12 3a14.5 14.5 0 0 0 0 18 14.5 14.5 0 0 0 0-18Z" />
      </svg>
      <select
        aria-label="Display language"
        value={lang}
        onChange={(e) => {
          setDisplayLanguage(e.target.value);
          setLang(e.target.value);
        }}
        className="h-9 max-w-[8.5rem] cursor-pointer appearance-none truncate rounded-lg border border-slate-200 bg-white pl-8 pr-7 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-100 xl:max-w-[9.5rem]"
        title="Display language"
      >
        {DISPLAY_LANGUAGES.map((l) => (
          <option key={l.code} value={l.code}>
            {l.label}
          </option>
        ))}
      </select>
      <MarketplaceIcon
        name="chevronDown"
        className="pointer-events-none absolute right-2 h-3.5 w-3.5 shrink-0 text-slate-400"
      />
    </div>
  );
}
