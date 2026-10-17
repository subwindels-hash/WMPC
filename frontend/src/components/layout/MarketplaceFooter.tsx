'use client';

import Link from 'next/link';
import GlobalBrandingFooter from '@/components/branding/GlobalBrandingFooter';

const groups = [
  { title: 'Explore', links: [['Shop', '/products'], ['Services', '/services'], ['Stores', '/store'], ['Gift cards', '/gift-cards'], ['Live shopping', '/live']] },
  { title: 'Your account', links: [['Sign in', '/login'], ['Create account', '/register'], ['Orders', '/orders'], ['Wishlist', '/wishlist'], ['Support', '/support']] },
  { title: 'For business', links: [['Become a vendor', '/vendor'], ['B2B marketplace', '/b2b'], ['Affiliate programme', '/affiliate'], ['Partner with us', '/partners']] },
  { title: 'Help & policies', links: [['Help centre', '/support'], ['About WMPC', '/about'], ['Contact', '/contact'], ['Privacy', '/privacy'], ['Terms', '/terms'], ['Accessibility', '/accessibility']] },
] as const;

export default function MarketplaceFooter() {
  return <>
    <footer className="border-t border-slate-200 bg-slate-950 text-slate-200">
      <div className="mx-auto grid max-w-7xl grid-cols-2 gap-8 px-5 py-12 sm:grid-cols-4">
        {groups.map(group => <section key={group.title}>
          <h2 className="mb-4 text-sm font-semibold text-white">{group.title}</h2>
          <ul className="space-y-3">{group.links.map(([label, href]) => <li key={href}><Link className="text-sm text-slate-400 transition hover:text-white" href={href}>{label}</Link></li>)}</ul>
        </section>)}
      </div>
      <GlobalBrandingFooter theme="dark" />
    </footer>
  </>;
}
