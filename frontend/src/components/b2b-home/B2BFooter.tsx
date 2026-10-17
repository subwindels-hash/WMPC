import Link from 'next/link';

const COLUMNS: Array<{ title: string; links: Array<[string, string]> }> = [
  { title: 'About WMPC', links: [['About Us', '/'], ['Careers', '/'], ['Press', '/blog'], ['Contact', '/customer-care'], ['Community', '/community']] },
  { title: 'Buy', links: [['All Categories', '/products'], ['Deals', '/products?deals=1'], ['New Arrivals', '/products?sort=newest'], ['Best Sellers', '/products?sort=best-selling'], ['Buyer Protection', '/trust-reputation'], ['Order Tracking', '/orders']] },
  { title: 'Sell', links: [['Become a Vendor', '/vendor'], ['Seller Center', '/vendor'], ['Vendor Resources', '/vendor'], ['Vendor Fees', '/vendor'], ['Seller Protection', '/trust-reputation'], ['Advertising', '/vendor']] },
  { title: 'Services', links: [['Logistics', '/delivery'], ['Payments Help', '/help'], ['Business Solutions', '/b2b'], ['Affiliate Program', '/affiliate'], ['API', '/developer'], ['Developer Platform', '/developer']] },
  { title: 'Help', links: [['Help Center', '/customer-care'], ['Contact Support', '/customer-care'], ['Returns', '/returns'], ['Refunds', '/returns'], ['Disputes', '/trust-reputation'], ['Safety', '/trust-reputation']] },
  { title: 'Legal', links: [['Terms', '/legal'], ['Privacy', '/legal'], ['Cookies', '/legal'], ['Seller Agreement', '/legal'], ['Buyer Agreement', '/legal'], ['Community Guidelines', '/community']] },
];

export default function B2BFooter() {
  return (
    <footer className="mt-4 border-t border-slate-200 bg-slate-950 text-slate-300" aria-label="Footer">
      <div className="mx-auto max-w-[1600px] px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,2fr)]">
          <div>
            <Link href="/" className="flex items-center gap-2.5" aria-label="Windels Marketplace Community home">
              <span className="flex h-11 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-violet-700 via-indigo-600 to-fuchsia-500 px-3 text-xl font-black text-white"><span className="-mr-1 -rotate-12">W</span><span className="rotate-12">W</span></span>
              <span>
                <strong className="block text-lg font-extrabold tracking-tight text-white">WINDELS</strong>
                <span className="block text-[9px] font-bold uppercase tracking-[0.18em] text-violet-400">Marketplace Community</span>
              </span>
            </Link>
            <p className="mt-4 max-w-sm text-xs leading-5 text-slate-400">Buy, sell and source globally — wholesale, retail, live shopping, AI search and verified vendors in one marketplace community.</p>
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <span className="rounded-lg bg-white/8 px-3 py-2 text-[9px] font-bold text-slate-300 ring-1 ring-white/10">Download for Android</span>
              <span className="rounded-lg bg-white/8 px-3 py-2 text-[9px] font-bold text-slate-300 ring-1 ring-white/10">Download for iOS</span>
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
          <div className="flex flex-wrap items-center justify-center gap-2">
            <span className="rounded bg-white/8 px-2 py-1 text-[8px] font-black text-slate-400 ring-1 ring-white/10">🔒 SECURE</span>
            <span className="rounded bg-white/8 px-2 py-1 text-[8px] font-black text-slate-400 ring-1 ring-white/10">₦ NGN</span>
            <span className="rounded bg-white/8 px-2 py-1 text-[8px] font-black text-slate-400 ring-1 ring-white/10">🌐 EN</span>
            <span className="ml-1 text-[10px] text-slate-500">Nigeria · Region: Lagos</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
