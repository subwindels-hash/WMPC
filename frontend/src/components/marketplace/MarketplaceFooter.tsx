'use client';
import Link from 'next/link';
import { BrandLockup } from '@/components/brand/BrandLogo';
import styles from './marketplace.module.css';

const columns = [
  { title: 'Source products', links: [['All categories', '/categories'], ['Product catalog', '/products'], ['Supplier stores', '/store'], ['Sourcing workspace', '/b2b'], ['Live shopping', '/live']] },
  { title: 'Buyer services', links: [['My orders', '/orders'], ['Saved products', '/wishlist'], ['Messages', '/messages'], ['Shipping information', '/shipping'], ['Returns & disputes', '/returns']] },
  { title: 'Supplier services', links: [['Become a supplier', '/vendor/onboarding'], ['Supplier workspace', '/dashboard/vendor'], ['Manage products', '/vendor/products'], ['Fulfillment', '/vendor/fulfillment'], ['Seller help', '/help']] },
  { title: 'About WMPC', links: [['Contact support', '/customer-care'], ['Payment information', '/help'], ['Privacy policy', '/privacy'], ['Terms of use', '/terms'], ['All marketplace channels', '/all-pages']] },
];
export default function MarketplaceFooter() {
  return <footer className="border-t border-neutral-200 bg-white" aria-label="WMPC wholesale footer"><div className={`${styles.container} ${styles.footerClearance}`}>
    <div className="grid grid-cols-2 gap-6 py-6 md:grid-cols-4">{columns.map(column => <div key={column.title}><h2 className="mb-3 text-sm font-bold">{column.title}</h2><ul className="space-y-2">{column.links.map(([label, href]) => <li key={href}><Link href={href} className="text-xs text-neutral-600 hover:text-orange-800 hover:underline">{label}</Link></li>)}</ul></div>)}</div>
    <div className="flex flex-wrap items-center justify-between gap-4 border-t border-neutral-100 py-5 text-xs text-neutral-500"><BrandLockup className="h-7" /><p>© {new Date().getFullYear()} WINDELS GROUP · Proudly Powered by WIL.®</p><p>WMPC Global B2B Marketplace</p></div>
  </div></footer>;
}
