'use client';

import Link from 'next/link';
import { ChristmasLights } from './ChristmasAtmosphere';
import type { ChristmasCampaignConfig } from './types';
import { BrandLockup } from '@/components/brand/BrandLogo';
import { scrollFooterToTop } from '@/lib/amazonFooter';

/* §41 + §42 — Seasonal footer aligned with Amazon slate-navy palette & category layout. */

const COLUMNS: Array<{ title: string; links: Array<[string, string]> }> = [
  { title: 'Get to Know Us', links: [['About Us', '/about'], ['Blog & News', '/blog'], ['Community', '/forum'], ['Sustainability & ESG', '/esg'], ['All Pages', '/all-pages']] },
  { title: 'Make Money with Us', links: [['Sell on WMPC', '/sell'], ['Become a Vendor', '/vendor/register'], ['Affiliate Program', '/affiliate'], ['Creator Hub', '/creator'], ['Wholesale & B2B', '/b2b']] },
  { title: 'Shop by Category', links: [['All Categories', '/categories'], ["Today's Deals", '/deals'], ['Seasonal Store', '/search?q=christmas'], ['Gift Cards', '/gift-cards'], ['Live Shopping', '/live']] },
  { title: 'Let Us Help You', links: [['Help Center', '/help'], ['Customer Care', '/customer-care'], ['Track Order', '/track-order'], ['Returns & Refunds', '/returns'], ['Shipping & Delivery', '/shipping']] },
];

export default function ChristmasFooter({ campaign }: { campaign?: ChristmasCampaignConfig }) {
  return (
    <footer className="relative mt-4 overflow-hidden bg-[#232F3E] text-[#DDDDDD]" aria-label="Christmas footer">
      <button
        type="button"
        onClick={scrollFooterToTop}
        className="w-full cursor-pointer bg-[#37475A] py-3.5 text-center text-[13px] font-medium text-white transition-colors hover:bg-[#485769]"
      >
        Back to top
      </button>

      <div className="relative">
        <ChristmasLights className="pointer-events-none inset-x-0 top-0 h-4 px-6 opacity-75" />

        <div className="mx-auto max-w-[1000px] px-4 py-10 sm:px-6 lg:px-8">
          <nav className="grid grid-cols-2 gap-8 md:grid-cols-4" aria-label="Christmas footer links">
            {COLUMNS.map((column) => (
              <div key={column.title}>
                <h3 className="text-[16px] font-bold text-white">{column.title}</h3>
                <ul className="mt-3 space-y-2">
                  {column.links.map(([label, href]) => (
                    <li key={label}>
                      <Link href={href} className="text-[13.5px] text-[#DDDDDD] transition hover:text-white hover:underline">
                        {label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>

          {campaign?.footerMessage && (
            <p className="mt-6 rounded border border-[#848688]/60 bg-[#131A22]/70 px-4 py-2.5 text-center text-[12.5px] font-medium text-[#DDDDDD]">
              {campaign.footerMessage}
            </p>
          )}
        </div>

        <div className="border-t border-[#3a4553]">
          <div className="mx-auto flex max-w-[1000px] flex-wrap items-center justify-center gap-6 px-4 py-6 sm:px-6 lg:px-8">
            <Link href="/" className="flex items-center" aria-label="Windels Marketplace Community home">
              <BrandLockup className="h-9 sm:h-10" />
            </Link>
            <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#CCCCCC]">
              <Link href="/app-store" className="rounded-[3px] border border-[#848688] px-3 py-1.5 hover:border-white hover:text-white">
                App Store &amp; Google Play
              </Link>
              <span className="rounded-[3px] border border-[#848688] px-3 py-1.5">
                Nigeria · Season&apos;s Greetings
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-[#131A22] px-4 py-6 text-center text-[12px] text-[#DDDDDD] sm:px-6 lg:px-8">
        <div className="mx-auto max-w-[1000px] space-y-2">
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1">
            <Link href="/terms" className="hover:underline">Conditions of Use</Link>
            <Link href="/privacy" className="hover:underline">Privacy Notice</Link>
            <Link href="/policies" className="hover:underline">Policies &amp; Compliance</Link>
            <Link href="/all-pages" className="hover:underline">All Pages</Link>
          </div>
          <p className="text-[#CCCCCC]">
            © {new Date().getFullYear()} Windels Marketplace Community (WMPC). Proudly powered by WINDELS GROUP &amp; COMPANY.
          </p>
        </div>
      </div>
    </footer>
  );
}
