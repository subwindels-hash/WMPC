'use client';

import Guides from '@/components/licensing/Guides';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { formatDate } from '@/lib/constants';

interface LibraryItem {
  id: number;
  downloads_used: number;
  expires_at: string | null;
  license_key: string | null;
  digital_product: { id: number; product: { id: number; name: string }; max_downloads: number | null; content_type: string | null };
}

function LibraryWorkspace() {
  const [items, setItems] = useState<LibraryItem[]>([]);
  const [licenseKey, setLicenseKey] = useState('');
  const [verified, setVerified] = useState<string | null>(null);

  async function load() {
    const res = await api.get('/creator/library').catch(() => null);
    if (res?.data?.data) setItems(res.data.data);
  }
  useEffect(() => { load(); }, []);

  async function download(digitalProductId: number, name: string) {
    try {
      const res = await api.post(`/creator/library/${digitalProductId}/download`);
      const url = res.data?.data?.fileUrl;
      if (typeof url === 'string' && url.startsWith('/creator/library/')) {
        const file = await api.get(url, { responseType: 'blob' });
        const objectUrl = URL.createObjectURL(file.data);
        const anchor = document.createElement('a');
        anchor.href = objectUrl;
        anchor.download = name;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
      } else if (url) {
        window.open(url, '_blank', 'noopener,noreferrer');
      }
      toast.success(`Downloading ${name}`);
      load();
    } catch (e: any) {
      toast.error(e?.response?.data?.error?.message || 'Download failed');
    }
  }

  async function verifyLicense(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await api.post('/creator/licenses/verify', { key: licenseKey });
      setVerified(`Valid · product #${(res.data.data as { digital_product_id: number }).digital_product_id}`);
    } catch (err: any) {
      setVerified(err?.response?.data?.error?.message || 'Invalid license');
    }
  }

  return (
    <div className="space-y-6">
      <section aria-labelledby="library-heading">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-primary-700">Your workspace</p>
            <h2 id="library-heading" className="mt-1 text-2xl font-black text-slate-900">Your digital library</h2>
            <p className="mt-1 text-sm text-slate-600">Purchased ebooks, videos, courses and downloads.</p>
          </div>
          <Link href="/products" className="text-[11px] font-bold text-primary-700 hover:underline">Browse digital products →</Link>
        </div>
      </section>

      {items.length === 0 ? (
        <Card><p className="text-sm text-slate-600">No digital purchases yet. Buy a digital product and it appears here instantly.</p></Card>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <Card key={item.id}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-slate-900">{item.digital_product.product.name}</p>
                  <p className="text-xs text-slate-500">
                    {item.digital_product.content_type || 'file'} · downloads: {item.downloads_used}{item.digital_product.max_downloads ? `/${item.digital_product.max_downloads}` : ''}
                    {item.expires_at ? ` · expires ${formatDate(item.expires_at)}` : ''}
                    {item.license_key ? ` · license: ${item.license_key}` : ''}
                  </p>
                </div>
                <Button size="sm" onClick={() => download(item.digital_product.id, item.digital_product.product.name)}>Download</Button>
              </div>
              <Guides buyer productId={item.digital_product.product.id}/>
            </Card>
          ))}
        </div>
      )}

      <Card title="Verify a license key">
        <form onSubmit={verifyLicense} className="flex gap-2">
          <Input placeholder="WMPC-XXXX-XXXX-XXXX-XXXX" value={licenseKey} onChange={(e: any) => setLicenseKey(e.target.value.toUpperCase())} />
          <Button type="submit">Verify</Button>
        </form>
        {verified && <p className="mt-2 text-sm text-slate-600">{verified}</p>}
      </Card>
    </div>
  );
}

export default function LibraryPage() {
  const isAuthenticated = useIsAuthenticated();

  return (
    <PublicFeaturePage
      path="/library"
      eyebrow="Services & Experiences · Digital library"
      actions={
        isAuthenticated ? (
          <><Link href="/library/licenses" className="rounded-lg bg-orange-700 px-5 py-2.5 text-xs font-bold text-white">My Licenses</Link>
          <Link href="/library/licenses?view=updates" className="rounded-lg bg-white px-5 py-2.5 text-xs font-bold text-slate-950 hover:bg-slate-100">Update Center</Link>
          <Link href="/products" className="rounded-lg bg-white px-5 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-[#E5E7EB]">
            Find your next download
          </Link></>
        ) : (
          <>
            <Link href="/login?redirect=%2Flibrary" className="rounded-lg bg-white px-5 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-[#E5E7EB]">
              Sign in to open your library
            </Link>
            <Link href="/register" className="rounded-lg bg-[#232F3E] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#37475A]">
              Create a free account
            </Link>
          </>
        )
      }
    >
      {isAuthenticated ? (
        <LibraryWorkspace />
      ) : (
        <>
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-2xl font-black text-slate-900">One library for everything you buy</h2>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
              Digital purchases unlock instantly in your private WMPC library. Ebooks, courses, templates, audio and
              photography stay available with download limits, expiry dates and licence keys set by the creator.
            </p>
            <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                ['⚡', 'Instant access', 'Files unlock the moment payment clears.'],
                ['🔑', 'Licence keys', 'Verify seat or download keys from any device.'],
                ['🧾', 'Purchase records', 'Every download is tied to your account.'],
                ['🛡️', 'Buyer protection', 'Digital orders are covered by WMPC policy.'],
              ].map(([icon, title, copy]) => (
                <div key={title} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <span aria-hidden="true" className="text-xl">{icon}</span>
                  <h3 className="mt-2 text-xs font-extrabold text-slate-900">{title}</h3>
                  <p className="mt-1 text-[11px] leading-5 text-slate-600">{copy}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-950 px-6 py-5 text-white">
            <div>
              <h2 className="text-base font-extrabold">Already bought something?</h2>
              <p className="mt-1 text-xs text-slate-300">Sign in and your downloads are waiting — nothing is ever shown to signed-out visitors.</p>
            </div>
            <div className="flex gap-2">
              <Link href="/login?redirect=%2Flibrary" className="rounded-lg bg-white px-4 py-2 text-xs font-bold text-slate-950 hover:bg-[#E5E7EB]">Sign in</Link>
              <Link href="/help" className="rounded-lg bg-[#232F3E] px-4 py-2 text-xs font-bold text-white hover:bg-[#37475A]">Get help</Link>
            </div>
          </section>
        </>
      )}
    </PublicFeaturePage>
  );
}
