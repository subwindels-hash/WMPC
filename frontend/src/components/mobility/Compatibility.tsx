'use client';

import { useEffect, useState } from 'react';
import api from '@/lib/api';
import { describeFitment, type Fitment } from './lib';

interface Data { vendorId: number; universalFit: boolean; shippingAvailable: boolean; deliveryLocation: string; fitments: Fitment[] }

/** Compatibility and delivery facts for parts and bicycles; renders nothing for other products. */
export default function Compatibility({ productId }: { productId: number }) {
  const [data, setData] = useState<Data | null>(null);
  useEffect(() => {
    if (!Number.isInteger(productId)) return;
    api.get(`/mobility/products/${productId}`)
      // Ignore anything that is not a parts record: this panel must never take the product page down.
      .then((res) => setData(Array.isArray(res.data?.data?.fitments) ? res.data.data : null))
      .catch(() => setData(null));
  }, [productId]);
  if (!data) return null;
  return (
    <section aria-labelledby="compatibility-heading" className="mx-auto my-4 max-w-7xl px-4">
      <div className="rounded-xl border border-silver-300 bg-white p-4 shadow-sm">
        <h2 id="compatibility-heading" className="text-lg font-bold text-slate-900">Compatibility and delivery</h2>
        {data.universalFit && <p className="mt-1 text-sm">Listed by the vendor as a universal fit.</p>}
        {data.fitments.length > 0 && (
          <ul className="mt-2 list-disc pl-5 text-sm text-slate-800">
            {data.fitments.map((f, i) => <li key={i}>{describeFitment(f)}</li>)}
          </ul>
        )}
        <p className="mt-2 text-sm text-slate-700">
          {data.shippingAvailable ? 'Shipping available' : 'Collection only: message the vendor to arrange it. Checkout works only where vendor pickup is offered.'} · Located in {data.deliveryLocation}
        </p>
        <a className="mt-2 inline-block text-sm font-semibold text-slate-900 underline" href={`/messages?recipientId=${data.vendorId}`}>Message the vendor</a>
        <p className="mt-1 text-xs text-slate-500">Compatibility is supplied by the vendor. Check the part number before fitting.</p>
      </div>
    </section>
  );
}
