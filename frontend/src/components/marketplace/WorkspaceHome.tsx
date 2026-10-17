'use client';
import Link from 'next/link';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import OrderList from '@/components/orders/OrderList';
import LoyaltyWidget from '@/components/loyalty/LoyaltyWidget';
import styles from './marketplace.module.css';

const buyerLinks = [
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
  ['Orders & fulfillment', 'Manage buyer orders and fulfillment tasks.', '/vendor/fulfillment'],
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
export default function WorkspaceHome({ supplier = false }: { supplier?: boolean }) {
  const user = useSelector((state: RootState) => state.auth.user);
  return <div className="space-y-6">
    <header className="flex flex-wrap items-center justify-between gap-4"><div><p className="mb-1 text-[10px] font-bold uppercase tracking-widest text-orange-800">WMPC · {supplier ? 'Supplier business center' : 'Buyer purchasing center'}</p><h1 className={styles.title}>{supplier ? 'Manage your business' : 'Your purchasing workspace'}</h1><p className="mt-2 text-xs text-neutral-500">Welcome back{user?.firstName ? `, ${user.firstName}` : ''}. Your orders and business tools, in one place.</p></div><Link className={styles.button} href={supplier ? '/vendor/products/new' : '/products'}>{supplier ? 'Add product' : 'Source products'} →</Link></header>
    <div className={styles.workspace}>{(supplier ? vendorLinks : buyerLinks).map(([label, description, href]) => <Link key={href} href={href} className={`${styles.panel} transition hover:border-orange-300`}><h2 className="text-sm font-bold">{label} <span aria-hidden="true" className="float-right text-orange-800">↗</span></h2><p className="mt-2 text-xs leading-5 text-neutral-500">{description}</p></Link>)}</div>
    <OrderList />
    {!supplier && user?.roleName === 'CUSTOMER' && <section className="max-w-md"><LoyaltyWidget /></section>}
    <section className={styles.panel}><h2 className="text-sm font-bold">Account information</h2><dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2"><div><dt className="text-neutral-500">Signed-in email</dt><dd>{user?.email || 'Loading account…'}</dd></div><div><dt className="text-neutral-500">Account role</dt><dd>{user?.roleName || 'Loading role…'}</dd></div></dl></section>
  </div>;
}
