import Link from 'next/link';
import type { ProductVendor, Product } from '@/types/product.types';
import styles from './marketplace.module.css';
import SmartImage from '@/components/ui/SmartImage';

export function SupplierVerificationBadge({ verified }: { verified?: boolean }) {
  return verified ? <span className="inline-flex rounded border border-orange-200 bg-orange-50 px-1.5 py-0.5 text-[10px] font-semibold text-orange-900">✓ Verified supplier</span> : null;
}

export default function SupplierCard({ vendor, products = [] }: { vendor: ProductVendor; products?: Product[] }) {
  const profile = vendor.vendor_profile;
  const categories = [...new Set(products.map(product => product.category?.name).filter(Boolean))];
  return <article className={styles.panel}>
    <div className="flex items-center gap-3"><span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-neutral-200 bg-neutral-50 text-sm font-bold">{profile?.logo_url ? <SmartImage src={profile.logo_url} alt="" className="h-full w-full object-contain" loading="lazy" /> : (profile?.business_name || 'WMPC').slice(0, 2).toUpperCase()}</span><div className="min-w-0"><h3 className="truncate text-sm font-bold">{profile?.business_name || 'WMPC supplier'}</h3><SupplierVerificationBadge verified={profile?.is_verified} /></div></div>
    {categories.length > 0 && <p className="mt-3 text-xs text-neutral-600">{categories.join(' · ')}</p>}
    <p className="mt-3 text-xs text-neutral-500">Explore published products and supplier information.</p>
    <div className="mt-4 flex flex-wrap gap-2"><Link className={styles.secondary} href={`/stores/${vendor.id}`}>View store</Link><Link className={styles.button} href={`/messages?recipientId=${vendor.id}`}>Contact supplier</Link></div>
  </article>;
}
