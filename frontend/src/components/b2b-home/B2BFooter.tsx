import Link from 'next/link';
import GlobalMarketLabel from '@/components/ui/GlobalMarketLabel';
import { useLocalization } from '@/components/localization/LocalizationProvider';
import { BrandLockup } from '@/components/brand/BrandLogo';

const COLUMNS: Array<{ title: string; links: Array<[string, string]> }> = [
  { title: 'About WMPC', links: [['About Us', '/'], ['Careers', '/'], ['Press', '/blog'], ['Contact', '/customer-care'], ['Community', '/community']] },
  { title: 'Buy', links: [['All Categories', '/products'], ['Deals', '/products?deals=1'], ['New Arrivals', '/products?sort=newest'], ['Best Sellers', '/products?sort=best-selling'], ['Buyer Protection', '/trust-reputation'], ['Order Tracking', '/orders']] },
  { title: 'Sell', links: [['Become a Vendor', '/vendor'], ['Seller Center', '/vendor'], ['Vendor Resources', '/vendor'], ['Vendor Fees', '/vendor'], ['Seller Protection', '/trust-reputation'], ['Advertising', '/vendor']] },
  { title: 'Services', links: [['Logistics', '/delivery'], ['Payments Help', '/help'], ['Business Solutions', '/b2b'], ['Affiliate Program', '/affiliate'], ['API', '/developer'], ['Developer Platform', '/developer']] },
  { title: 'Help', links: [['Help Center', '/customer-care'], ['Contact Support', '/customer-care'], ['Returns', '/returns'], ['Refunds', '/returns'], ['Disputes', '/trust-reputation'], ['Safety', '/trust-reputation']] },
  { title: 'Legal', links: [['Terms', '/legal'], ['Privacy', '/legal'], ['Cookies', '/legal'], ['Seller Agreement', '/legal'], ['Buyer Agreement', '/legal'], ['Community Guidelines', '/community']] },
];

export default function B2BFooter() {
  const localization = useLocalization();
  return (
    <footer className="mt-4 bg-[#232F3E] text-[#DDDDDD]" aria-label="Footer">
      <div className="bg-[#37475A] px-4 py-3 text-center text-xs font-medium text-white">Back to top</div>
      <div className="mx-auto max-w-[1600px] px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,2fr)]">
          <div>
            <Link href="/" className="flex items-center" aria-label="Windels Marketplace Community home">
              <BrandLockup className="h-10 sm:h-11" />
            </Link>
            <p className="mt-4 max-w-sm text-xs leading-5 text-[#CCCCCC]">Buy, sell and source globally — wholesale, retail, live shopping, AI search and verified vendors in one marketplace community.</p>
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <span className="rounded bg-white/8 px-3 py-2 text-[9px] font-bold text-[#DDDDDD] ring-1 ring-[#848688]">Download for Android</span>
              <span className="rounded bg-white/8 px-3 py-2 text-[9px] font-bold text-[#DDDDDD] ring-1 ring-[#848688]">Download for iOS</span>
            </div>
          </div>
          <nav className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-6" aria-label="Footer links">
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
          <div className="flex flex-wrap items-center justify-center gap-2">
            <span className="rounded border border-[#848688] px-2 py-1 text-[9px] font-semibold text-[#CCCCCC]">🔒 SECURE</span>
            <span className="rounded border border-[#848688] px-2 py-1 text-[9px] font-semibold text-[#CCCCCC]">{localization.currency}</span>
            <span className="rounded border border-[#848688] px-2 py-1 text-[9px] font-semibold text-[#CCCCCC]">🌐 EN</span>
            <GlobalMarketLabel className="ml-1 text-xs text-[#999999]" />
          </div>
        </div>
      </div>
    </footer>
  );
}
