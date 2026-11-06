'use client';
import Link from 'next/link';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import OrderList from '@/components/orders/OrderList';
import LoyaltyWidget from '@/components/loyalty/LoyaltyWidget';
import styles from './marketplace.module.css';

const buyerLinks = [
  ['Digital Services', 'Discover services and review your service transactions.', '/dashboard/digital-services'],
  ['Orders & tracking', 'Review actual order status and shipment updates.', '/orders'],
  ['Saved products', 'Return to your wishlist and plan your next order.', '/wishlist'],
  ['Supplier messages', 'Continue conversations with suppliers.', '/messages'],
  ['Sourcing requests', 'Open the business sourcing workspace.', '/b2b'],
  ['Returns & disputes', 'Manage eligible requests through the existing process.', '/returns'],
  ['Account & addresses', 'Review your profile and account preferences.', '/profile'],
  ['Notifications', 'Your marketplace notifications and updates.', '/notification-center'],
  ['Wallet', 'View the current balance and payment history.', '/wallet'],
  ['Supplier discovery', 'Explore stores through the marketplace.', '/store'],
];
const vendorLinks = [
  ['Product catalog & inventory', 'Manage listings, stock and product information.', '/vendor/products'],
  ['Add a product', 'Publish a new listing using the existing product editor.', '/vendor/products/new'],
  ['Orders & delivery', 'Accept orders, book courier handovers and track every shipment.', '/vendor/delivery'],
  ['Warehouse & fulfilment', 'Manage stock and warehouse fulfilment tasks.', '/vendor/fulfillment'],
  ['Buyer inquiries', 'Continue your existing buyer conversations.', '/messages'],
  ['Sourcing workspace', 'Review business purchasing capabilities.', '/b2b'],
  ['Store customization', 'Manage your existing storefront.', '/dashboard/store-builder'],
  ['Sales reports', 'Review actual product and store performance.', '/vendor/analytics'],
  ['Commissions', 'View commission records without changing financial rules.', '/commissions'],
  ['Settlement records', 'Open your settlement workspace.', '/vendor-settlements'],
  ['Business verification', 'Complete the supplier launch checklist.', '/vendor/onboarding'],
  ['Wallet', 'View current balances and ledger history.', '/wallet'],
  ['Live shopping', 'Open existing live marketplace channels.', '/live'],
];

// Links visible to everyone after login — helps the user "see everything"
const exploreLinks = [
  ['Marketplace', 'Browse all products and stores.', '/products'],
  ['Live shopping', 'Watch live streams and join shopping events.', '/live'],
  ['Events', 'Discover upcoming marketplace events.', '/events'],
  ['SMM services', 'Explore social media marketing services.', '/smm'],
  ['Gift cards', 'Redeem or purchase gift cards.', '/gift-cards'],
  ['Forum', 'Join community discussions.', '/forum'],
  ['Blog', 'Read marketplace news and guides.', '/blog'],
  ['Wallet', 'Manage your wallet, deposits and withdrawals.', '/wallet'],
];

export default function WorkspaceHome({ supplier = false }: { supplier?: boolean }) {
  const user = useSelector((state: RootState) => state.auth.user);
  const isVendor = supplier || user?.roleName === 'VENDOR';
  const links = supplier ? vendorLinks : isVendor ? vendorLinks : buyerLinks;
  return <div className="space-y-6">
    <header className="flex flex-wrap items-center justify-between gap-4"><div><p className="mb-1 text-[10px] font-bold uppercase tracking-widest text-orange-800">WMPC · {supplier ? 'Supplier business center' : 'Buyer purchasing center'}</p><h1 className={styles.title}>{supplier ? 'Manage your business' : 'Your purchasing workspace'}</h1><p className="mt-2 text-xs text-neutral-500">Welcome back{user?.firstName ? `, ${user.firstName}` : ''}. Your orders and business tools, in one place.</p>{user && <p className="mt-1 text-[11px] font-medium text-emerald-700">Signed in as {user.email} · {user.roleName}</p>}</div><Link className={styles.button} href={supplier ? '/vendor/products/new' : '/products'}>{supplier ? 'Add product' : 'Source products'} →</Link></header>
    <div className={styles.workspace}>{links.map(([label, description, href]) => <Link key={href} href={href} className={`${styles.panel} transition hover:border-orange-300`}><h2 className="text-sm font-bold">{label} <span aria-hidden="true" className="float-right text-orange-800">↗</span></h2><p className="mt-2 text-xs leading-5 text-neutral-500">{description}</p></Link>)}</div>
    <OrderList />
    {!supplier && user?.roleName === 'CUSTOMER' && <section className="max-w-md"><LoyaltyWidget /></section>}
    <section className={styles.panel}><h2 className="text-sm font-bold">Explore everything</h2><p className="mt-1 text-xs text-neutral-500">Quick links to every major workspace — same account, all features.</p><div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{exploreLinks.map(([label, description, href]) => <Link key={href} href={href} className="rounded-xl border border-slate-200 bg-white p-3 transition hover:border-slate-400 hover:bg-[#E5E7EB]/70"><h3 className="text-xs font-bold text-slate-800">{label}</h3><p className="mt-1 text-[11px] leading-4 text-slate-500">{description}</p></Link>)}</div></section>
    <section className={styles.panel}><h2 className="text-sm font-bold">Account information</h2><dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2"><div><dt className="text-neutral-500">Signed-in email</dt><dd className="font-medium">{user?.email || 'Loading account…'}</dd></div><div><dt className="text-neutral-500">Account role</dt><dd className="font-medium">{user?.roleName || 'Loading role…'}</dd></div><div><dt className="text-neutral-500">Member since</dt><dd>{user?.createdAt ? new Date(user.createdAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '—'}</dd></div><div><dt className="text-neutral-500">Dashboard</dt><dd><Link href={user?.roleName === 'ADMIN' ? '/dashboard/admin' : user?.roleName === 'SUPER_ADMIN' ? '/dashboard/super-admin' : user?.roleName === 'VENDOR' ? '/dashboard/vendor' : '/dashboard'} className="font-semibold text-primary-700 hover:underline">Open full dashboard →</Link></dd></div></dl></section>
  </div>;
}
