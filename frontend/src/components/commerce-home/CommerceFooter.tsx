import Link from 'next/link';
import GlobalMarketLabel from '@/components/ui/GlobalMarketLabel';
import { BrandLockup } from '@/components/brand/BrandLogo';

const COLUMNS: Array<{ title: string; links: Array<[string, string]> }> = [
  { title: 'Get to Know WMPC', links: [['About WMPC', '/'], ['Careers', '/'], ['Press', '/blog'], ['Community', '/community'], ['Contact', '/customer-care']] },
  { title: 'Make Money With WMPC', links: [['Sell on WMPC', '/vendor'], ['Become a Vendor', '/vendor'], ['Become a Creator', '/creator'], ['Affiliate Program', '/affiliate'], ['Advertise', '/vendor'], ['Livestream Selling', '/live']] },
  { title: 'Customer Service', links: [['Help Center', '/customer-care'], ['Contact Support', '/customer-care'], ['Returns', '/returns'], ['Refunds', '/returns'], ['Delivery', '/delivery'], ['Buyer Protection', '/trust-reputation']] },
  { title: 'Account', links: [['Your Account', '/profile'], ['Orders', '/orders'], ['Wishlist', '/wishlist'], ['Gift Cards', '/gift-cards'], ['Notifications', '/notification-center']] },
  { title: 'Legal', links: [['Privacy', '/legal'], ['Terms', '/legal'], ['Seller Terms', '/legal'], ['Community Guidelines', '/community'], ['Cookie Policy', '/legal'], ['Marketplace Policies', '/trust-reputation']] },
];

export default function CommerceFooter() {
  return (
    <footer className="mt-4 bg-[#232F3E] text-[#DDDDDD]" aria-label="Footer">
      <div className="bg-[#37475A] px-4 py-3 text-center text-xs font-medium text-white">Back to top</div>
      <div className="mx-auto max-w-[1600px] px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,2fr)]">
          <div>
            <Link href="/" className="flex items-center" aria-label="Windels Marketplace Community home">
              <BrandLockup className="h-10 sm:h-11" />
            </Link>
            <p className="mt-4 max-w-sm text-xs leading-5 text-[#CCCCCC]">Your marketplace for products, services, creators, vendors and more — one unified Windels ecosystem.</p>
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <span className="rounded bg-white/8 px-3 py-2 text-[9px] font-bold text-[#DDDDDD] ring-1 ring-[#848688]">Download for Android</span>
              <span className="rounded bg-white/8 px-3 py-2 text-[9px] font-bold text-[#DDDDDD] ring-1 ring-[#848688]">Download for iOS</span>
            </div>
          </div>
          <nav className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-5" aria-label="Footer links">
            {COLUMNS.map(column => (
              <div key={column.title}>
                <h3 className="text-sm font-bold text-white">{column.title}</h3>
                <ul className="mt-3 space-y-2">
                  {column.links.map(([label, href]) => (
                    <li key={label}><Link href={href} className="text-xs text-[#DDDDDD] transition hover:text-white hover:underline">{label}</Link></li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>
      </div>
      <div className="bg-[#131A22] px-4 py-6 sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-[1600px] flex-col items-center justify-between gap-4 sm:flex-row">
          <p className="text-xs text-[#DDDDDD]">© {new Date().getFullYear()} Windels Marketplace Community. All rights reserved.</p>
          <div className="flex items-center gap-2">
            <span className="rounded border border-[#848688] px-2 py-1 text-[9px] font-semibold text-[#CCCCCC]">💳</span>
            <span className="rounded border border-[#848688] px-2 py-1 text-[9px] font-semibold text-[#CCCCCC]">🏦</span>
            <span className="rounded border border-[#848688] px-2 py-1 text-[9px] font-semibold text-[#CCCCCC]">🎁</span>
            <GlobalMarketLabel className="ml-1 text-xs text-[#999999]" />
          </div>
        </div>
      </div>
    </footer>
  );
}
