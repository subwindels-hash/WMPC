'use client';

import { useEffect } from 'react';
import { useParams } from 'next/navigation';
import { useRouter } from 'next/navigation';
import api from '@/lib/api';
import toast from 'react-hot-toast';

// Affiliate referral landing — resolves /r/:code and sends the visitor
// to the vendor storefront (click is recorded server-side).

export default function ReferralRedirectPage() {
  const params = useParams();
  const router = useRouter();
  const code = String(params.code);

  useEffect(() => {
    api.get(`/affiliate/r/${code}`).then((res) => {
      try { localStorage.setItem('wmpc_affiliate_code', code); } catch { /* privacy mode */ }
      toast.success(`Welcome via ${res.data.data.program?.vendor?.vendor_profile?.business_name || 'an affiliate'} 🎉`);
      const productId = Number(String(res.data.data.urlPath || '').match(/^\/products\/(\d+)/)?.[1]);
      router.replace(productId ? `/products/${productId}` : '/products');
    }).catch(() => {
      toast.error('Invalid referral link');
      router.replace('/products');
    });
  }, [code, router]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="text-center">
        <div className="text-4xl mb-3">🔗</div>
        <p className="text-gray-600">Resolving referral link…</p>
      </div>
    </div>
  );
}
