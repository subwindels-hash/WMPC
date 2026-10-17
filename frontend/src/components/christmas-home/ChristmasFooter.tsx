import Link from 'next/link';
import { ChristmasLights } from './ChristmasAtmosphere';
import type { ChristmasCampaignConfig } from './types';

/* §41 + §42 — Christmas footer with WMPC branding. */

const COLUMNS: Array<{ title: string; links: Array<[string, string]> }> = [
  { title: 'Shop', links: [['All Categories', '/products'], ["Today's Deals", '/products?deals=1'], ['Christmas Store', '/search?q=christmas'], ['Gift Cards', '/gift-cards'], ['Live Shopping', '/live']] },
  { title: 'Customer Service', links: [['Help Center', '/customer-care'], ['Contact Us', '/customer-care'], ['Returns & Refunds', '/returns'], ['Delivery Information', '/delivery'], ['Buyer Protection', '/trust-reputation']] },
  { title: 'About WMPC', links: [['About Us', '/'], ['Careers', '/'], ['Press', '/blog'], ['Community', '/community'], ['Sustainability', '/esg']] },
  { title: 'Make Money', links: [['Sell on WMPC', '/vendor'], ['Become a Vendor', '/vendor'], ['Affiliate Program', '/affiliate'], ['Advertise', '/vendor'], ['Become a Creator', '/creator']] },
];

const SOCIALS: Array<[string, string, string]> = [
  ['Facebook', 'f', 'https://facebook.com'],
  ['X', '𝕏', 'https://x.com'],
  ['Instagram', '◎', 'https://instagram.com'],
  ['YouTube', '▶', 'https://youtube.com'],
  ['TikTok', '♪', 'https://tiktok.com'],
];

export default function ChristmasFooter({ campaign }: { campaign?: ChristmasCampaignConfig }) {
  return (
    <footer className="relative mt-4 overflow-hidden bg-gradient-to-b from-[#9b0f1c] via-[#7f1020] to-[#3d0810] text-red-50" aria-label="Christmas footer">
      <ChristmasLights className="absolute inset-x-0 top-0 h-4 px-6 opacity-70" />
      <span className="pointer-events-none absolute -left-8 top-16 text-[10rem] leading-none text-white/[0.04]" aria-hidden="true">🎄</span>
      <span className="pointer-events-none absolute -right-6 bottom-8 text-[9rem] leading-none text-white/[0.04]" aria-hidden="true">🎁</span>

      <div className="relative mx-auto max-w-[1600px] px-4 pb-8 pt-10 sm:px-6 lg:px-8">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,2.2fr)]">
          <div>
            <Link href="/" className="flex items-center gap-3" aria-label="Windels Marketplace Community home">
              <span className="relative flex h-12 w-14 items-center justify-center rounded-xl bg-white/12 text-base font-black text-white ring-1 ring-amber-300/40 backdrop-blur">
                WMPC
                <span className="absolute -right-1 -top-2 text-xs" aria-hidden="true">🎅</span>
              </span>
              <span>
                <strong className="block text-xl font-black leading-none tracking-tight text-white">WMPC</strong>
                <span className="block text-[9px] font-bold uppercase tracking-[0.14em] text-amber-200">Windels Marketplace Community</span>
              </span>
            </Link>
            <p className="mt-4 max-w-sm text-[11px] leading-5 text-red-100/85">Your one-stop marketplace for everything you need.</p>
            {campaign?.footerMessage && (
              <p className="mt-3 rounded-2xl bg-white/10 px-3.5 py-2.5 text-[11px] font-bold text-amber-200 ring-1 ring-amber-300/25">
                🎄 {campaign.footerMessage}
              </p>
            )}
            <div className="mt-4">
              <p className="text-[9px] font-black uppercase tracking-widest text-amber-300">Download App</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Link href="/app-store" className="flex items-center gap-2 rounded-xl bg-white/10 px-3.5 py-2.5 ring-1 ring-white/15 transition hover:bg-white/18">
                  <span className="text-base" aria-hidden="true">▶</span>
                  <span className="text-left leading-tight"><span className="block text-[7px] uppercase tracking-widest text-red-100/70">Get it on</span><strong className="block text-[10px] text-white">Google Play</strong></span>
                </Link>
                <Link href="/app-store" className="flex items-center gap-2 rounded-xl bg-white/10 px-3.5 py-2.5 ring-1 ring-white/15 transition hover:bg-white/18">
                  <span className="text-base" aria-hidden="true">◉</span>
                  <span className="text-left leading-tight"><span className="block text-[7px] uppercase tracking-widest text-red-100/70">Download on the</span><strong className="block text-[10px] text-white">App Store</strong></span>
                </Link>
              </div>
            </div>
            <div className="mt-4 flex items-center gap-2">
              {SOCIALS.map(([label, glyph, href]) => (
                <a key={label} href={href} target="_blank" rel="noopener noreferrer" aria-label={`WMPC on ${label}`} className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-sm font-black text-white ring-1 ring-white/15 transition hover:bg-amber-300 hover:text-[#5c0a13]">
                  <span aria-hidden="true">{glyph}</span>
                </a>
              ))}
            </div>
          </div>

          <nav className="grid grid-cols-2 gap-6 sm:grid-cols-4" aria-label="Christmas footer links">
            {COLUMNS.map(column => (
              <div key={column.title}>
                <h3 className="text-[10px] font-black uppercase tracking-widest text-amber-300">{column.title}</h3>
                <ul className="mt-3 space-y-2">
                  {column.links.map(([label, href]) => (
                    <li key={label}>
                      <Link href={href} className="text-[11px] text-red-100/80 transition hover:text-amber-200">{label}</Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        <div className="mt-9 flex flex-col items-center justify-between gap-3 border-t border-white/12 pt-5 sm:flex-row">
          <p className="text-[10px] text-red-100/65">© {new Date().getFullYear()} Windels Marketplace Community. All rights reserved.</p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {['💳 Cards', '🏦 Bank Transfer', '₦ Mobile Money', '🎁 Gift Cards'].map(item => (
              <span key={item} className="rounded-lg bg-white/10 px-2.5 py-1 text-[8px] font-black text-red-100/80 ring-1 ring-white/12">{item}</span>
            ))}
            <span className="ml-1 text-[10px] text-red-100/60">Nigeria · Season&apos;s Greetings 🎄</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
