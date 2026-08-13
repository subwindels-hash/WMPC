import Link from 'next/link';

const COLUMNS: Array<{ title: string; links: Array<[string, string]> }> = [
  { title: 'Shop', links: [['Categories', '/products'], ['Deals', '/products?deals=1'], ['New Arrivals', '/products?sort=newest'], ['Best Sellers', '/products?sort=best-selling'], ['Gift Cards', '/gift-cards'], ['Stores', '/store'], ['Services', '/services']] },
  { title: 'Sell', links: [['Sell on WMPC', '/vendor'], ['Vendor Center', '/vendor'], ['Seller Dashboard', '/vendor'], ['Seller Resources', '/vendor'], ['Seller Fees', '/vendor'], ['Seller Policies', '/trust-reputation']] },
  { title: 'Creator', links: [['Creator Center', '/creator'], ['Monetization', '/creator'], ['Livestream', '/live'], ['Affiliate Marketplace', '/affiliate'], ['Creator Tools', '/creator']] },
  { title: 'Support', links: [['Help Center', '/customer-care'], ['Contact Us', '/customer-care'], ['Orders', '/orders'], ['Returns', '/returns'], ['Delivery', '/delivery'], ['Payment Help', '/wallet'], ['Safety', '/trust-reputation']] },
  { title: 'Company', links: [['About Windels', '/'], ['Careers', '/'], ['Press', '/blog'], ['Business', '/b2b'], ['Partnerships', '/b2b'], ['API', '/developer'], ['Developers', '/developer']] },
  { title: 'Legal', links: [['Privacy', '/legal'], ['Terms', '/legal'], ['Cookie Policy', '/legal'], ['Seller Agreement', '/legal'], ['Buyer Protection', '/trust-reputation'], ['Community Guidelines', '/community']] },
];

export default function EnterpriseFooter() {
  return (
    <footer className="mt-4 border-t border-slate-200 bg-slate-950 text-slate-300" aria-label="Footer">
      <div className="mx-auto max-w-[1600px] px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,2fr)]">
          <div>
            <Link href="/" className="flex items-center gap-2.5" aria-label="Windels Marketplace Community home">
              <span className="flex h-11 w-13 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-violet-700 via-indigo-600 to-fuchsia-500 px-3 text-xl font-black text-white"><span className="-mr-1 -rotate-12">W</span><span className="rotate-12">W</span></span>
              <span>
                <strong className="block text-lg font-extrabold tracking-tight text-white">WINDELS <span className="text-violet-400">MARKETPLACE</span></strong>
                <span className="block text-[9px] font-medium uppercase tracking-[0.18em] text-slate-400">Everything you need. People you can trust.</span>
              </span>
            </Link>
            <p className="mt-4 max-w-sm text-xs leading-5 text-slate-400">Windels Marketplace Community connects shoppers with trusted vendors, creators and service providers — physical products, digital goods, livestream commerce and local services in one ecosystem.</p>
            <div className="mt-5 flex items-center gap-2">
              {['𝕏', 'f', 'in', '▶', 'ig'].map((icon, index) => (
                <Link key={index} href="/" aria-label={`WMPC social link ${index + 1}`} className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/8 text-sm font-bold text-slate-300 ring-1 ring-white/10 transition hover:bg-violet-700 hover:text-white">{icon}</Link>
              ))}
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-2">
              <span className="rounded-lg bg-white/8 px-3 py-2 text-[9px] font-bold text-slate-300 ring-1 ring-white/10">Download on the App Store</span>
              <span className="rounded-lg bg-white/8 px-3 py-2 text-[9px] font-bold text-slate-300 ring-1 ring-white/10">Get it on Google Play</span>
            </div>
          </div>
          <nav className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-6" aria-label="Footer links">
            {COLUMNS.map(column => (
              <div key={column.title}>
                <h3 className="text-[10px] font-black uppercase tracking-widest text-white">{column.title}</h3>
                <ul className="mt-3 space-y-2">
                  {column.links.map(([label, href]) => (
                    <li key={label}><Link href={href} className="text-[11px] text-slate-400 transition hover:text-violet-300">{label}</Link></li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>
        <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-white/10 pt-6 sm:flex-row">
          <p className="text-[10px] text-slate-500">© {new Date().getFullYear()} Windels Marketplace Community. All rights reserved.</p>
          <div className="flex items-center gap-2">
            <span className="rounded bg-white/8 px-2 py-1 text-[8px] font-black text-slate-400 ring-1 ring-white/10">PS</span>
            <span className="rounded bg-white/8 px-2 py-1 text-[8px] font-black text-slate-400 ring-1 ring-white/10">FW</span>
            <span className="rounded bg-white/8 px-2 py-1 text-[8px] font-black text-slate-400 ring-1 ring-white/10">ST</span>
            <span className="rounded bg-white/8 px-2 py-1 text-[8px] font-black text-slate-400 ring-1 ring-white/10">₦ WALLET</span>
            <span className="ml-1 text-[10px] text-slate-500">Nigeria · Region: Lagos</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
