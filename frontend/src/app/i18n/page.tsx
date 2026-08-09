'use client';
import I18nPlatform from '@/components/i18nPlatform/I18nPlatform';

export default function Page() {
  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">i18n & l10n</h1>
      <p className="text-xs text-gray-500">Step 264 (extends Step 153) — unlimited languages + RTL, locale-aware date/time, currency/tax/address/phone localization, regional holiday calendars, time zones, multi-language search, AI translation assistance, translation workflow, localized CMS content, regional compliance rules. Pure translationMatch, rtlSupported, aiTranslate, localeCompleteness.</p>
      <I18nPlatform />
    </div>
  );
}
