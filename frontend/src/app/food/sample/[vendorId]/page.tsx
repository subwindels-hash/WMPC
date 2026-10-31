'use client';
import { useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import api from '@/lib/api';
/** Legacy sample links now resolve to the persisted kitchen, never a fixture. */
export default function SampleFoodVendorPage() {
  const { vendorId } = useParams(); const router = useRouter();
  useEffect(() => {
    const legacy: Record<string, string> = { '-1': 'Mama Nkechi Kitchen', '-2': 'Suya Republic', '-3': 'Green Bowl Abuja', '-4': 'Iya Basira Foods' };
    api.get('/food/vendors', { params: { limit: 24 } }).then(r => {
      const payload = r.data?.data; const rows = Array.isArray(payload) ? payload : payload?.vendors ?? [];
      const vendor = rows.find((v: { id: number; name: string }) => v.name === legacy[String(vendorId)]);
      router.replace(vendor ? `/stores/${vendor.id}` : '/food-vendors');
    }).catch(() => router.replace('/food-vendors'));
  }, [vendorId, router]);
  return <main className="p-8 text-center">Opening the kitchen’s database-backed menu…</main>;
}
