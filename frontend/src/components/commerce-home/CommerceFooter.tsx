import Link from 'next/link';

const COLUMNS: Array<{ title: string; links: Array<[string, string]> }> = [
  { title: 'Get to Know WMPC', links: [['About WMPC', '/'], ['Careers', '/'], ['Press', '/blog'], ['Community', '/community'], ['Contact', '/customer-care']] },
  { title: 'Make Money With WMPC', links: [['Sell on WMPC', '/vendor'], ['Become a Vendor', '/vendor'], ['Become a Creator', '/creator'], ['Affiliate Program', '/affiliate'], ['Advertise', '/vendor'], ['Livestream Selling', '/live']] },
  { title: 'Customer Service', links: [['Help Center', '/customer-care'], ['Contact Support', '/customer-care'], ['Returns', '/returns'], ['Refunds', '/returns'], ['Delivery', '/delivery'], ['Buyer Protection', '/trust-reputation']] },
  { title: 'Account', links: [['Your Account', '/profile'], ['Orders', '/orders'], ['Wishlist', '/wishlist'], ['Wallet', '/wallet'], ['Gift Cards', '/gift-cards'], ['Notifications', '/notification-center']] },
  { title: 'Legal', links: [['Privacy', '/legal'], ['Terms', '/legal'], ['Seller Terms', '/legal'], ['Community Guidelines', '/community'], ['Cookie Policy', '/legal'], ['Marketplace Policies', '/trust-reputation']] },
];

export default function CommerceFooter() {
  return (
    <footer className="mt-4 border-t border-slate-200 bg-slate-950 text-slate-300" aria-label="Footer">
      <div className="mx-auto max-w-[1600px] px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,2fr)]">
          <div>
            <Link href="/" className="flex items-center gap-2.5" aria-label="Windels Marketplace Community home">
              <span className="flex h-11 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-violet-700 via-indigo-600 to-fuchsia-500 px-3 text-xl font-black text-white"><span className="-mr-1 -rotate-12">W</span><span className="rotate-12">W</span></span>
              <span>
                <strong className="block text-lg font-extrabold tracking-tight text-white">WINDELS <span className="text-violet-400">MARKETPLACE</span></strong>
                <span className="block text-[9px] font-medium uppercase tracking-[0.18em] text-slate-400">Shop Everything. Discover More. Connect With Everyone.</span>
              </span>
            </Link>
            <p className="mt-4 max-w-sm text-xs leading-5 text-slate-400">Your marketplace for products, services, creators, vendors and more — one unified Windels ecosystem.</p>
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <span className="rounded-lg bg-white/8 px-3 py-2 text-[9px] font-bold text-slate-300 ring-1 ring-white/10">Download for Android</span>
              <span className="rounded-lg bg-white/8 px-3 py-2 text-[9px] font-bold text-slate-300 ring-1 ring-white/10">Download for iOS</span>
            </div>
          </div>
          <nav className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-5" aria-label="Footer links">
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
            <span className="rounded bg-white/8 px-2 py-1 text-[8px] font-black text-slate-400 ring-1 ring-white/10">💳</span>
            <span className="rounded bg-white/8 px-2 py-1 text-[8px] font-black text-slate-400 ring-1 ring-white/10">🏦</span>
            <span className="rounded bg-white/8 px-2 py-1 text-[8px] font-black text-slate-400 ring-1 ring-white/10">₦ WALLET</span>
            <span className="rounded bg-white/8 px-2 py-1 text-[8px] font-black text-slate-400 ring-1 ring-white/10">🎁</span>
            <span className="ml-1 text-[10px] text-slate-500">Nigeria · Region: Abuja</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
