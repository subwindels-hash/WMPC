'use client';

import { Suspense, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import ProductCatalog from '@/components/marketplace/ProductCatalog';
import { SupplierVerificationBadge } from '@/components/marketplace/SupplierCard';
import Link from 'next/link';
import styles from '@/components/marketplace/marketplace.module.css';
import FoodRequestPanel from '@/components/food/FoodRequestPanel';
import LocationIndicator from '@/components/storefront/LocationIndicator';
import CountryCurrencySelector from '@/components/localization/CountryCurrencySelector';
import Card from '@/components/ui/Card';
import Loading from '@/components/ui/Loading';
import { formatNaira } from '@/lib/constants';
import LocalizedPrice from '@/components/localization/LocalizedPrice';
import api from '@/lib/api';
import type { Product } from '@/types/product.types';
import { vendorLayout, type VendorKind } from '@/lib/vendorTypes';
import SmartImage from '@/components/ui/SmartImage';

interface MenuCategory {
  id: number;
  name: string;
  dishes: Array<{
    product: { id: number; name: string; price: string; images?: { images?: string[] } | null };
    prep_time_minutes: number;
    spicy_level: number;
    allergens: string[];
  }>;
}
interface FoodMenu {
  id: number;
  name: string;
  categories: MenuCategory[];
}

function Store() {
  const params = useParams();
  const vendorId = Number(params.vendorId);
  const [products, setProducts] = useState<Product[]>([]);
  const [menus, setMenus] = useState<FoodMenu[]>([]);
  const [loading, setLoading] = useState(true);
  const [vendorName, setVendorName] = useState('WMPC Vendor');
  const [isFoodVendor, setIsFoodVendor] = useState(false);
  const [contact, setContact] = useState<{ logo?: string | null; isVerified?: boolean; phone?: string | null; chatEnabled?: boolean; vendorType?: VendorKind; whatAreYouSelling?: string } | null>(null);
  const layout = vendorLayout(contact?.vendorType);
  const isService = contact?.vendorType === 'SERVICE';
  const [menuError, setMenuError] = useState(false);
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  const isFood = isFoodVendor || menus.length > 0;

  useEffect(() => {
    let cancelled = false;
    setLoading(true); setError(false); setMenuError(false); setContact(null); setProducts([]); setMenus([]); setIsFoodVendor(false); setVendorName('WMPC Vendor');
    if (!Number.isSafeInteger(vendorId) || vendorId <= 0) { setError(true); setLoading(false); return; }
    Promise.all([
      api.get('/products', { params: { vendorId, limit: 24 } }).catch(() => null),
      api.get(`/food/vendors/${vendorId}/menu`).catch(() => null),
      // Public contact card: the vendor's published phone + chat availability.
      api.get(`/food/vendors/${vendorId}/profile`).catch(() => null),
    ]).then(([p, m, profile]) => {
      if (cancelled) return;
      if (!profile?.data?.data && !p?.data?.data?.length) setError(true);
      if (profile?.data?.data) setContact(profile.data.data);
      if (p?.data?.data) {
        setProducts(p.data.data);
        setVendorName(p.data.data[0]?.vendor?.vendor_profile?.business_name || 'WMPC Vendor');
      }
      if (profile?.data?.data?.name) setVendorName(profile.data.data.name);
      if (profile?.data?.data?.isFoodVendor) setIsFoodVendor(true);
      if (Array.isArray(m?.data?.data)) setMenus(m.data.data);
      else if (profile?.data?.data?.isFoodVendor) setMenuError(true);
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, [vendorId, revision]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-40 rounded-2xl bg-gray-100 animate-pulse" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="aspect-square rounded-xl bg-gray-100 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (error) return <section className={styles.panel} role="alert"><h1 className={styles.title}>Supplier unavailable</h1><p className="mt-2 text-sm text-neutral-500">We couldn’t load this supplier’s published profile.</p><button className={`${styles.secondary} mt-4`} onClick={() => setRevision(value => value + 1)}>Retry supplier</button></section>;
  return (
    <div className="space-y-6">
      <header className={styles.supplier}>
        <div className="flex items-center gap-4"><div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg border border-neutral-200 bg-neutral-50 text-xl font-bold">{contact?.logo ? <SmartImage src={contact.logo} alt="" className="h-full w-full object-contain" /> : vendorName.slice(0, 2).toUpperCase()}</div><div><p className="text-[10px] font-bold uppercase tracking-widest text-orange-800">{layout.label} · WMPC storefront</p><h1 className={`${styles.title} mt-1`}>{vendorName}</h1><p className="mt-1 text-sm text-neutral-600">{layout.tagline}</p>{isService && contact?.whatAreYouSelling && <p className="mt-1 text-sm font-semibold text-neutral-800">Services: {contact.whatAreYouSelling}</p>}<div className="mt-2"><SupplierVerificationBadge verified={contact?.isVerified} /></div><LocationIndicator vendorName={vendorName} /></div></div>
        <div className="flex flex-wrap items-center gap-2"><CountryCurrencySelector tone="light" />{contact?.phone && <a className={styles.secondary} href={`tel:${contact.phone.replace(/[^+0-9]/g, '')}`}>Call supplier</a>}{contact?.chatEnabled === false ? <p className="text-xs text-neutral-600">Supplier chat is unavailable.</p> : <Link href={`/messages?recipientId=${vendorId}`} className={styles.button}>{isService ? layout.primaryAction : 'Contact supplier'}</Link>}</div>
      </header>
      {products.length > 0 && <div className="flex flex-wrap gap-2">{[...new Map(products.filter(product => product.category).map(product => [product.category!.id, product.category!])).values()].map(category => <Link key={category.id} href={`/stores/${vendorId}?categoryId=${category.id}`} className={styles.secondary}>{category.name}</Link>)}</div>}


      {/* Custom food requests — any dish, not just what is on the menu. */}
      {isFood && contact?.chatEnabled !== false && (
        <FoodRequestPanel
          vendorId={vendorId}
          vendorName={vendorName}
          redirectPath={`/stores/${vendorId}`}
        />
      )}

      {/* Food menu (if vendor is a food vendor) */}
      {isFood && (
        <section className="space-y-6">
          <h2 className="text-lg font-semibold text-gray-900">🍽️ Menu</h2>
          {menuError && <p role="alert" className="text-sm text-red-800">The published menu could not be loaded.<button className="ml-2 underline" onClick={() => setRevision(value => value + 1)}>Retry menu</button></p>}
          {!menuError && !menus.length && <p className="text-xs text-neutral-600">No published menus are available.</p>}
          {menus.map((menu) =>
            menu.categories.map((cat) => (
              <Card key={`${menu.id}-${cat.id}`} title={cat.name}>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {cat.dishes.map((dish) => {
                    const img = (dish.product.images as { images?: string[] } | null)?.images?.[0];
                    return (
                      <div key={dish.product.id} className="flex gap-3">
                        <div className="h-16 w-16 rounded-lg bg-gray-100 overflow-hidden flex-shrink-0">
                          {img ? (
                            <SmartImage src={img} alt={dish.product.name} className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-2xl">🍲</div>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-gray-900 truncate">{dish.product.name}</p>
                          <p className="text-xs text-gray-500">
                            ⏱ {dish.prep_time_minutes} min · {'🌶'.repeat(dish.spicy_level || 0) || 'not spicy'}
                          </p>
                          {dish.allergens.length > 0 && (
                            <p className="text-[10px] text-gray-400">Allergens: {dish.allergens.join(', ')}</p>
                          )}
                          <p className="text-sm font-semibold text-primary-700">
                            <LocalizedPrice amount={Number(dish.product.price)} />
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>
            ))
          )}
        </section>
      )}

      {/* Products */}
      <section>
        <h2 className="text-lg font-semibold text-gray-900 mb-3">{isFood ? 'All products' : layout.listHeading}</h2>
        <Suspense fallback={<div className="flex justify-center py-6"><Loading text="Loading supplier catalog…" /></div>}><ProductCatalog vendorId={vendorId} /></Suspense>
      </section>
    </div>
  );
}

export default function VendorStorePageClient() {
  return (
    <main className={styles.container}>
      <Store />
    </main>
  );
}
