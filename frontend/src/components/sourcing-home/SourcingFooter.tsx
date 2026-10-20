import Link from 'next/link';
import { BrandLockup } from '@/components/brand/BrandLogo';

const COLUMNS: Array<{ title: string; links: Array<[string, string]> }> = [
  { title: 'Shop', links: [['All Products', '/products'], ['Categories', '/products'], ['Deals', '/products?deals=1'], ['New Arrivals', '/products?sort=newest'], ['Wholesale', '/products?wholesale=1'], ['Local Marketplace', '/store']] },
  { title: 'Sell', links: [['Become a Seller', '/vendor'], ['Seller Center', '/vendor'], ['Seller Policies', '/trust-reputation'], ['Seller Resources', '/vendor'], ['Seller Support', '/customer-care']] },
  { title: 'Discover', links: [['Livestream', '/live'], ['Creators', '/creator'], ['Manufacturers', '/store'], ['Verified Sellers', '/store'], ['Trending', '/products?sort=trending']] },
  { title: 'Support', links: [['Help Center', '/customer-care'], ['Contact Us', '/customer-care'], ['Buyer Protection', '/trust-reputation'], ['Returns', '/returns'], ['Shipping', '/delivery'], ['Payments', '/help']] },
  { title: 'Company', links: [['About Windels', '/'], ['Careers', '/'], ['Press', '/blog'], ['Community', '/community'], ['Contact', '/customer-care']] },
  { title: 'Legal', links: [['Privacy', '/legal'], ['Terms', '/legal'], ['Cookie Policy', '/legal'], ['Marketplace Rules', '/trust-reputation'], ['Seller Agreement', '/legal']] },
];

export default function SourcingFooter() {
  return (
    <footer className="mt-4 bg-[#232F3E] text-[#DDDDDD]" aria-label="Footer">
      <div className="bg-[#37475A] px-4 py-3 text-center text-xs font-medium text-white">Back to top</div>
      <div className="mx-auto max-w-[1600px] px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,2fr)]">
          <div>
            <Link href="/" className="flex items-center" aria-label="Windels Marketplace Community home">
              <BrandLockup className="h-10 sm:h-11" />
            </Link>
            <p className="mt-4 max-w-sm text-xs leading-5 text-[#CCCCCC]">Whatever you need, find it on Windels Marketplace Community — wholesale, retail, live shopping, verified sellers and global sourcing in one ecosystem.</p>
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
          <div className="flex items-center gap-2">
            <span className="rounded border border-[#848688] px-2 py-1 text-[9px] font-semibold text-[#CCCCCC]">₦ NGN</span>
            <span className="rounded border border-[#848688] px-2 py-1 text-[9px] font-semibold text-[#CCCCCC]">$ USD</span>
            <span className="rounded border border-[#848688] px-2 py-1 text-[9px] font-semibold text-[#CCCCCC]">🌐 EN</span>
            <span className="ml-1 text-xs text-[#999999]">Nigeria · Region: Lagos</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
