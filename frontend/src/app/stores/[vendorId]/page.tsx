'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import StorefrontGrid from '@/components/storefront/StorefrontGrid';
import FoodRequestPanel from '@/components/food/FoodRequestPanel';
import LocationIndicator from '@/components/storefront/LocationIndicator';
import CurrencySwitcher from '@/components/i18n/CurrencySwitcher';
import Card from '@/components/ui/Card';
import { formatNaira } from '@/lib/constants';
import api from '@/lib/api';
import type { Product } from '@/types/product.types';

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
  const isFood = isFoodVendor || menus.length > 0;

  useEffect(() => {
    Promise.all([
      api.get('/products', { params: { vendorId, limit: 24 } }).catch(() => null),
      api.get(`/food/vendors/${vendorId}/menu`).catch(() => null),
      // Public contact card: the vendor's published phone + chat availability.
      api.get(`/food/vendors/${vendorId}/profile`).catch(() => null),
    ]).then(([p, m, profile]) => {
      if (p?.data?.data) {
        setProducts(p.data.data);
        setVendorName(p.data.data[0]?.vendor?.vendor_profile?.business_name || 'WMPC Vendor');
      }
      if (profile?.data?.data?.name) setVendorName(profile.data.data.name);
      if (profile?.data?.data?.isFoodVendor) setIsFoodVendor(true);
      if (m?.data?.data) setMenus(m.data.data);
      setLoading(false);
    });
  }, [vendorId]);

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

  return (
    <div className="space-y-8">
      <div className="rounded-2xl bg-gradient-to-br from-primary-900 to-primary-700 p-8 text-white">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-widest text-white/70">Vendor store</p>
            <h1 className="mt-1 text-3xl font-bold">{vendorName}</h1>
            <div className="mt-2">
              <LocationIndicator vendorName={vendorName} />
            </div>
          </div>
          <CurrencySwitcher />
        </div>
      </div>

      {/* Custom food requests — any dish, not just what is on the menu. */}
      {isFood && (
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
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={img} alt={dish.product.name} className="w-full h-full object-cover" />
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
                          <p className="text-sm font-semibold text-primary-700">{formatNaira(Number(dish.product.price))}</p>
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
        <h2 className="text-lg font-semibold text-gray-900 mb-3">{isFood ? 'All products' : 'Products'}</h2>
        <StorefrontGrid products={products} emptyMessage="This vendor has no products yet." />
      </section>
    </div>
  );
}

export default function VendorStorePage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <Store />
    </div>
  );
}
