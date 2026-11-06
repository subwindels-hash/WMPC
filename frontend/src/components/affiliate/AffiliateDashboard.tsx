'use client';

import { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { RootState } from '@/store';
import { fetchMyLinks, fetchMyReferrals } from '@/store/session3Slices';
import Button from '@/components/ui/Button';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { formatNaira, formatDate } from '@/lib/constants';
import SmartImage from '@/components/ui/SmartImage';

export default function AffiliateDashboard() {
  const dispatch = useDispatch();
  const { links, referrals, totals } = useSelector((state: RootState) => state.affiliate);
  const [programs, setPrograms] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [showPrograms, setShowPrograms] = useState(false);

  useEffect(() => {
    dispatch(fetchMyLinks() as never);
    dispatch(fetchMyReferrals() as never);
    api.get('/affiliate/programs').then((res) => setPrograms(res.data.data)).catch(() => null);
    api.get('/affiliate/eligible-products').then((res) => setProducts(res.data.data)).catch(() => null);
  }, [dispatch]);

  async function joinProgram(programId: number) {
    try {
      await api.post('/affiliate/links', { programId });
      toast.success('Referral link created 🎉');
      dispatch(fetchMyLinks() as never);
    } catch (err: any) {
      toast.error(err.response?.data?.error?.message || 'Failed to create link');
    }
  }

  async function copyLink(code: string) {
    const url = `${window.location.origin}/r/${code}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Link copied to clipboard');
    } catch {
      window.prompt('Copy your referral link:', url);
    }
  }

  function productMoney(value: number, currency: string) {
    try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: currency || 'NGN', maximumFractionDigits: 2 }).format(value); }
    catch { return `${currency || 'NGN'} ${value.toFixed(2)}`; }
  }

  async function generateProductLink(product: any) {
    const programId = product.vendor?.affiliate_programs?.[0]?.id;
    if (!programId) { toast.error('This product has no active affiliate program'); return; }
    try {
      const response = await api.post('/affiliate/links', { programId, productId: product.id });
      await copyLink(response.data.data.code);
      dispatch(fetchMyLinks() as never);
    } catch (err: any) {
      toast.error(err.response?.data?.error?.message || 'Failed to generate product link');
    }
  }

  return (
    <div className="space-y-6">
      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <div className="text-sm text-gray-500">Active links</div>
          <div className="text-2xl font-bold text-gray-900">{links.length}</div>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <div className="text-sm text-gray-500">Referrals</div>
          <div className="text-2xl font-bold text-gray-900">{totals.referrals}</div>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <div className="text-sm text-gray-500">Total earned</div>
          <div className="text-2xl font-bold text-green-600">{formatNaira(Number(totals.earned))}</div>
        </div>
      </div>

      {/* Approved, active product listings only */}
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div><h3 className="font-semibold text-gray-900">Affiliate marketplace</h3><p className="mt-1 text-xs text-gray-500">Only active products approved for affiliate promotion are listed.</p></div>
          <span className="rounded-full border border-[#A8B0BA] bg-[#E5E7EB] px-2.5 py-1 text-xs font-semibold text-slate-700">{products.length} products</span>
        </div>
        {products.length === 0 ? <p className="text-sm text-gray-500">There are no approved products available right now.</p> : <div className="grid gap-3 md:grid-cols-2">
          {products.map(product => {
            const program = product.vendor?.affiliate_programs?.[0];
            const method = product.affiliate_calculation_method || program?.calculation_method || 'PERCENTAGE';
            const rate = Number(product.affiliate_commission_rate ?? program?.commission_rate ?? 0);
            const estimate = method === 'FIXED_PER_UNIT' ? rate : Number(product.price) * rate / 100;
            const image = Array.isArray(product.images) ? product.images[0] : null;
            const imageUrl = typeof image === 'string' ? image : image?.url;
            return <article key={product.id} className="flex gap-3 rounded-lg border p-3">
              {imageUrl ? <SmartImage src={imageUrl} alt="" wrapperClassName="relative block h-20 w-20 shrink-0 overflow-hidden rounded-md" className="object-cover" /> : <div className="grid h-20 w-20 shrink-0 place-items-center rounded-md bg-gray-100 text-2xl">📦</div>}
              <div className="min-w-0 flex-1">
                <h4 className="truncate text-sm font-bold text-gray-900">{product.name}</h4>
                <p className="text-xs text-gray-500">{product.vendor?.vendor_profile?.business_name || 'WMPC vendor'} · {productMoney(Number(product.price), product.currency || 'NGN')}</p>
                <p className="mt-1 text-xs font-semibold text-emerald-700">{method === 'FIXED_PER_UNIT' ? `${productMoney(rate, product.currency || 'NGN')} per unit` : `${rate}% commission`} · est. {productMoney(estimate, product.currency || 'NGN')}{method === 'FIXED_PER_UNIT' ? ' / unit' : ' / sale'}</p>
                {(product.affiliate_terms || program?.description) && <p className="mt-1 line-clamp-2 text-[11px] text-gray-500">{product.affiliate_terms || program?.description}</p>}
                <Button size="sm" className="mt-2" onClick={() => generateProductLink(product)}>Generate product link</Button>
              </div>
            </article>;
          })}
        </div>}
      </div>

      {/* My links */}
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-semibold text-gray-900">My referral links</h3>
          <button className="text-sm text-primary-700 hover:underline" onClick={() => setShowPrograms(!showPrograms)}>
            {showPrograms ? 'Hide programs' : 'Join a program'}
          </button>
        </div>

        {showPrograms && (
          <div className="mb-4 space-y-2">
            {programs.map((program) => {
              const joined = links.some((l) => l.program_id === program.id);
              return (
                <div key={program.id} className="flex items-center justify-between bg-gray-50 rounded-lg p-3 text-sm">
                  <div>
                    <span className="font-medium">{program.vendor?.vendor_profile?.business_name || `Program #${program.id}`}</span>
                    <span className="text-gray-500"> · {program.commission_rate}% commission</span>
                  </div>
                  <Button size="sm" disabled={joined} onClick={() => joinProgram(program.id)}>
                    {joined ? 'Joined ✓' : 'Join'}
                  </Button>
                </div>
              );
            })}
          </div>
        )}

        {links.length === 0 && !showPrograms && <p className="text-sm text-gray-500">Join an affiliate program to start earning.</p>}
        <div className="space-y-2">
          {links.map((link) => (
            <div key={link.id} className="flex flex-wrap items-center justify-between gap-2 bg-gray-50 rounded-lg p-3">
              <div className="text-sm">
                <span className="font-medium">{link.program?.vendor?.vendor_profile?.business_name}</span>
                <span className="text-gray-500"> · {link.click_count} clicks · </span>
                <code className="bg-gray-200 rounded px-1.5 py-0.5 text-xs">{`${window.location.origin}/r/${link.code}`}</code>
              </div>
              <Button size="sm" variant="secondary" onClick={() => copyLink(link.code)}>Copy link</Button>
            </div>
          ))}
        </div>
      </div>

      {/* Referrals */}
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <h3 className="font-semibold text-gray-900 mb-3">Referral history</h3>
        {referrals.length === 0 ? (
          <p className="text-sm text-gray-500">No referrals yet. Share your links to start earning.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-gray-500 border-b">
                  <th className="py-2">Program</th>
                  <th>Commission</th>
                  <th>Status</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {referrals.map((ref) => (
                  <tr key={ref.id} className="border-b last:border-0">
                    <td className="py-2">{ref.link?.program?.vendor?.vendor_profile?.business_name || '—'}</td>
                    <td className="py-2">{formatNaira(Number(ref.commission_amount))}</td>
                    <td className="py-2">
                      <span className={`px-2 py-0.5 rounded-full text-xs ${
                        ref.status === 'PAID' ? 'bg-green-100 text-green-700' :
                        ref.status === 'APPROVED' ? 'bg-blue-100 text-blue-700' : 'bg-amber-100 text-amber-700'
                      }`}>{ref.status}</span>
                    </td>
                    <td className="py-2 text-gray-500">{formatDate(ref.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
