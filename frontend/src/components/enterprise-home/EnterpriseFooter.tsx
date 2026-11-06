import Link from 'next/link';
import GlobalMarketLabel from '@/components/ui/GlobalMarketLabel';
import { BrandLockup } from '@/components/brand/BrandLogo';

const COLUMNS: Array<{ title: string; links: Array<[string, string]> }> = [
  { title: 'Shop', links: [['Categories', '/products'], ['Deals', '/products?deals=1'], ['New Arrivals', '/products?sort=newest'], ['Best Sellers', '/products?sort=best-selling'], ['Gift Cards', '/gift-cards'], ['Stores', '/store'], ['Services', '/services']] },
  { title: 'Sell', links: [['Sell on WMPC', '/vendor'], ['Vendor Center', '/vendor'], ['Seller Dashboard', '/vendor'], ['Seller Resources', '/vendor'], ['Seller Fees', '/vendor'], ['Seller Policies', '/trust-reputation']] },
  { title: 'Creator', links: [['Creator Center', '/creator'], ['Monetization', '/creator'], ['Livestream', '/live'], ['Affiliate Marketplace', '/affiliate'], ['Creator Tools', '/creator']] },
  { title: 'Support', links: [['Help Center', '/customer-care'], ['Contact Us', '/customer-care'], ['Orders', '/orders'], ['Returns', '/returns'], ['Delivery', '/delivery'], ['Payment Help', '/help'], ['Safety', '/trust-reputation']] },
  { title: 'Company', links: [['About Windels', '/'], ['Careers', '/'], ['Press', '/blog'], ['Business', '/b2b'], ['Partnerships', '/b2b'], ['API', '/developer'], ['Developers', '/developer']] },
  { title: 'Legal', links: [['Privacy', '/legal'], ['Terms', '/legal'], ['Cookie Policy', '/legal'], ['Seller Agreement', '/legal'], ['Buyer Protection', '/trust-reputation'], ['Community Guidelines', '/community']] },
];

export default function EnterpriseFooter() {
  return (
    <footer className="mt-4 bg-[#232F3E] text-[#DDDDDD]" aria-label="Footer">
      <div className="bg-[#37475A] px-4 py-3 text-center text-xs font-medium text-white">Back to top</div>
      <div className="mx-auto max-w-[1600px] px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,2fr)]">
          <div>
            <Link href="/" className="flex items-center" aria-label="Windels Marketplace Community home">
              <BrandLockup className="h-10 sm:h-11" />
            </Link>
            <p className="mt-4 max-w-sm text-xs leading-5 text-[#CCCCCC]">Windels Marketplace Community connects shoppers with trusted vendors, creators and service providers — physical products, digital goods, livestream commerce and local services in one ecosystem.</p>
            <div className="mt-5 flex items-center gap-2">
              {['𝕏', 'f', 'in', '▶', 'ig'].map((icon, index) => (
                <Link key={index} href="/" aria-label={`WMPC social link ${index + 1}`} className="flex h-9 w-9 items-center justify-center rounded bg-white/8 text-sm font-bold text-[#DDDDDD] ring-1 ring-[#848688] transition hover:bg-[#37475A] hover:text-white">{icon}</Link>
              ))}
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-2">
              <span className="rounded bg-white/8 px-3 py-2 text-[9px] font-bold text-[#DDDDDD] ring-1 ring-[#848688]">Download on the App Store</span>
              <span className="rounded bg-white/8 px-3 py-2 text-[9px] font-bold text-[#DDDDDD] ring-1 ring-[#848688]">Get it on Google Play</span>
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
          <div className="flex items-center gap-2">
            <span className="rounded border border-[#848688] px-2 py-1 text-[9px] font-semibold text-[#CCCCCC]">PS</span>
            <span className="rounded border border-[#848688] px-2 py-1 text-[9px] font-semibold text-[#CCCCCC]">FW</span>
            <span className="rounded border border-[#848688] px-2 py-1 text-[9px] font-semibold text-[#CCCCCC]">ST</span>
            <GlobalMarketLabel className="ml-1 text-xs text-[#999999]" />
          </div>
        </div>
      </div>
    </footer>
  );
}
