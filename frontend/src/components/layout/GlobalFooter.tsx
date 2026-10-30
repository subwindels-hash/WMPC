'use client';

import { homepageCategoryLabel } from '@/lib/homepageCategoryLabel';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';
import { ALL_PAGES_ENTRY } from '@/lib/navigation';
import {
  buildFooterDirectoryItems,
  buildPrimaryFooterColumns,
  resolveFooterDepartments,
  scrollFooterToTop,
} from '@/lib/siteFooter';
import {
  CURRENCIES,
  LANGUAGES,
  loadCurrency,
  loadLanguage,
  saveCurrency,
  saveLanguage,
} from '@/components/sourcing-home/preferences';
import { setDisplayCurrency, setDisplayLanguage } from '@/lib/i18n';
import { countryName } from '@/lib/countryDetection';
import CountryFlag from '@/components/ui/CountryFlag';
import useDetectedCountry from '@/hooks/useDetectedCountry';
import { syncPlatformDomPreferences } from '@/lib/platformTranslations';
import { BrandLockup } from '@/components/brand/BrandLogo';
import type { HomeCategory } from '@/components/marketplace-home/types';

interface GlobalFooterProps {
  categories?: HomeCategory[];
  shortLabels?: boolean;
}

const LEGAL_LINKS = [
  { label: 'Accessibility', href: '/accessibility' },
  { label: 'Consent center', href: '/consent-center' },
  { label: 'Security', href: '/security' },
  ALL_PAGES_ENTRY,
] as const;

/**
 * Global Amazon-inspired multi-band footer rendered across the storefront:
 *   Band 1 (#37475A): Full-width "Back to top" bar
 *   Band 2 (#232F3E): 4 balanced primary category columns + divider + Brand,
 *                     Language/Currency controls & live product departments
 *   Band 3 (#131A22): Multi-column × multi-row ecosystem directory of every
 *                     remaining page in `SITE_PAGES` + bottom legal/credits bar
 */
export function GlobalFooter({ categories = [], shortLabels = false }: GlobalFooterProps) {
  const isAuthenticated = useIsAuthenticated();
  const country = useDetectedCountry(); // visitor's country drives the flag pill
  const [language, setLanguage] = useState('en');
  const [currency, setCurrency] = useState('NGN');

  useEffect(() => {
    setLanguage(loadLanguage());
    setCurrency(loadCurrency());
    function onPrefs() {
      setLanguage(loadLanguage());
      setCurrency(loadCurrency());
    }
    window.addEventListener('wmpc:prefs-changed', onPrefs);
    return () => window.removeEventListener('wmpc:prefs-changed', onPrefs);
  }, []);

  const primaryColumns = buildPrimaryFooterColumns(isAuthenticated);
  const excludedHrefs = [
    ...primaryColumns.flatMap((col) => col.links.map((link) => link.href)),
    ...LEGAL_LINKS.map((link) => link.href),
  ];
  const directoryItems = buildFooterDirectoryItems(isAuthenticated, excludedHrefs);
  const departments = resolveFooterDepartments(categories);
  const year = new Date().getFullYear();

  return (
    <footer className="bg-[#232F3E] text-[#DDDDDD]" aria-label="WMPC footer">
      {/* Band 1: Amazon #37475A "Back to top" bar */}
      <button
        type="button"
        onClick={scrollFooterToTop}
        className="block w-full bg-[#37475A] px-4 py-3.5 text-center text-[13px] font-medium leading-[19px] text-white transition-colors hover:bg-[#485769] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white"
      >
        Back to top
      </button>

      {/* Band 2A: Amazon #232F3E 4-column category navigation */}
      <div className="bg-[#232F3E]" data-testid="footer-primary-band">
        <div className="mx-auto max-w-[1120px] px-4 py-10 sm:px-8 sm:py-12">
          <nav
            className="grid grid-cols-2 gap-x-8 gap-y-8 md:grid-cols-4 lg:gap-x-14"
            aria-label="Footer"
          >
            {primaryColumns.map((column) => (
              <div key={column.title}>
                <h2 className="text-[16px] font-bold leading-5 text-white">{column.title}</h2>
                <ul className="mt-3.5 space-y-2.5">
                  {column.links.map((link) => (
                    <li key={link.href + link.label}>
                      <Link
                        href={link.href}
                        className="text-[13.5px] leading-[1.4] text-[#DDDDDD] transition-colors hover:text-white hover:underline"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        {/* Band 2B: Divider (#3a4553) + Brand Lockup + Locale Selectors + Departments */}
        <div className="border-t border-[#3a4553]" data-testid="footer-brand-divider">
          <div className="mx-auto max-w-[1120px] px-4 py-7 sm:px-8">
            <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-10">
              <Link
                href="/"
                className="flex shrink-0 items-center"
                aria-label="Windels Marketplace Community home"
              >
                <BrandLockup className="h-9 sm:h-10" />
              </Link>

              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <div className="inline-flex items-center rounded-[3px] border border-[#848688] bg-[#232F3E] px-2.5 py-1.5 text-[12px] text-[#CCCCCC] hover:border-white">
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 16 16"
                    className="mr-1.5 h-3.5 w-3.5 shrink-0 text-[#CCCCCC]"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.25"
                  >
                    <circle cx="8" cy="8" r="6.25" />
                    <ellipse cx="8" cy="8" rx="2.75" ry="6.25" />
                    <path d="M1.9 6h12.2M1.9 10h12.2" />
                  </svg>
                  <select
                    aria-label="Footer language"
                    value={language}
                    onChange={(event) => {
                      const next = event.target.value;
                      setLanguage(next);
                      saveLanguage(next);
                      setDisplayLanguage(next);
                      syncPlatformDomPreferences();
                    }}
                    className="cursor-pointer bg-[#232F3E] text-[12px] text-[#CCCCCC] outline-none hover:text-white"
                  >
                    {LANGUAGES.map((item) => (
                      <option key={item.code} value={item.code} className="bg-[#232F3E] text-white">
                        {item.label} ({item.code.toUpperCase()})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="inline-flex items-center rounded-[3px] border border-[#848688] bg-[#232F3E] px-2.5 py-1.5 text-[12px] text-[#CCCCCC] hover:border-white">
                  <select
                    aria-label="Footer currency"
                    value={currency}
                    onChange={(event) => {
                      const next = event.target.value;
                      setCurrency(next);
                      saveCurrency(next);
                      setDisplayCurrency(next);
                      syncPlatformDomPreferences();
                    }}
                    className="cursor-pointer bg-[#232F3E] text-[12px] text-[#CCCCCC] outline-none hover:text-white"
                  >
                    {CURRENCIES.map((item) => (
                      <option key={item.code} value={item.code} className="bg-[#232F3E] text-white">
                        {item.symbol} {item.code}
                      </option>
                    ))}
                  </select>
                </div>

                <span className="inline-flex items-center gap-2 rounded-[3px] border border-[#848688] bg-[#232F3E] px-3 py-1.5 text-[12px] text-[#CCCCCC]">
                  <CountryFlag code={country} className="h-3 w-4 rounded-[1px] ring-1 ring-white/20" />
                  <span>{`${countryName(country)} · Global`}</span>
                </span>
              </div>
            </div>

            <nav
              aria-label="Footer departments"
              className="mt-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[12px] text-[#DDDDDD]"
            >
              {departments.map((department) => (
                <Link
                  key={department.href}
                  href={department.href}
                  title={department.label}
                  className="transition-colors hover:text-white hover:underline"
                >
                  {shortLabels ? homepageCategoryLabel(department.label) : department.label}
                </Link>
              ))}
            </nav>
          </div>
        </div>
      </div>

      {/* Band 3 & Band 4: Amazon #131A22 Ecosystem Directory Grid + Legal & Credits */}
      <div className="bg-[#131A22] text-[#DDDDDD]" data-testid="footer-directory-band">
        <div className="mx-auto max-w-[1160px] px-4 pb-28 pt-9 sm:px-8 sm:pb-24 xl:pb-24">
          <nav
            className="grid grid-cols-2 gap-x-7 gap-y-4 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-7"
            aria-label="More on WMPC"
          >
            {directoryItems.map((item) => (
              <Link key={item.href} href={item.href} className="group block text-left">
                <span className="block text-[12px] font-semibold leading-[1.2] text-[#DDDDDD] group-hover:text-white group-hover:underline">
                  {item.label}
                </span>
                <span className="mt-0.5 block text-[11px] leading-[1.25] text-[#999999] group-hover:text-[#CCCCCC] group-hover:underline">
                  {item.subtitle}
                </span>
              </Link>
            ))}
          </nav>

          <div className="mt-9 pt-4 text-center">
            <nav
              className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-[12px] text-[#DDDDDD]"
              aria-label="Legal"
            >
              {LEGAL_LINKS.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="transition-colors hover:text-white hover:underline"
                >
                  {link.label}
                </Link>
              ))}
            </nav>
            <div className="mt-2.5 space-y-0.5 text-[12px] text-[#DDDDDD]">
              <p>© {year} Windels Marketplace Community (WMPC)</p>
              <p className="text-[11px] text-[#999999]">
                Proudly Powered by <span className="font-semibold text-[#DDDDDD]">WINDELS GROUP &amp; COMPANY.</span>®
              </p>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}

export default GlobalFooter;
