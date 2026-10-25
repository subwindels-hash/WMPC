'use client';

import { useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { formatDate } from '@/lib/constants';

interface BannerAd {
  id: number;
  title: string;
  image_url: string;
  target_url: string;
  placement: string;
  end_at: string;
  is_active: boolean;
}
interface Featured {
  id: number;
  product: { id: number; name: string };
  slot: string;
  end_at: string;
  is_active: boolean;
}

function Monetization() {
  const [banners, setBanners] = useState<BannerAd[]>([]);
  const [featured, setFeatured] = useState<Featured[]>([]);
  const [draft, setDraft] = useState({ title: '', imageUrl: '', targetUrl: '', endAt: '' });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  async function load() {
    setLoading(true);
    setLoadError('');
    // Failure must not masquerade as "No banners yet." — a banner console that
    // silently shows an empty list during an outage reads as data loss.
    try {
      const [b, f] = await Promise.all([
        api.get('/monetization/admin/banners'),
        api.get('/monetization/featured').catch(() => null),
      ]);
      if (Array.isArray(b.data?.data)) setBanners(b.data.data);
      if (Array.isArray(f?.data?.data)) setFeatured(f.data.data);
    } catch (error: any) {
      setLoadError(error?.response?.data?.error?.message || 'Banner placements could not be loaded.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function createBanner(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.title || !draft.imageUrl || !draft.targetUrl || !draft.endAt) {
      toast.error('All fields required');
      return;
    }
    try {
      await api.post('/monetization/admin/banners', { ...draft, endAt: new Date(draft.endAt).toISOString() });
      toast.success('Banner created');
      setDraft({ title: '', imageUrl: '', targetUrl: '', endAt: '' });
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Failed');
    }
  }

  // The API deactivates rather than destroys (reversible by design, and an
  // audit row is written). The control said "Delete" and the toast said
  // "Banner deleted", so an operator reasonably expected the row to vanish —
  // and reported a bug when it stayed behind, merely inactive.
  async function deactivateBanner(banner: BannerAd) {
    if (!window.confirm(`Deactivate “${banner.title}”? It stops serving immediately and stays in this list marked inactive.`)) {
      return;
    }
    try {
      await api.delete(`/monetization/admin/banners/${banner.id}`);
      toast.success('Banner deactivated');
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Failed');
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Platform monetization</h1>
        <p className="text-sm text-gray-500">Banner ads (admin) + featured product placements (vendor).</p>
      </div>

      <Card title="Create banner ad">
        <form onSubmit={createBanner} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <Input label="Title" value={draft.title} onChange={(e: any) => setDraft({ ...draft, title: e.target.value })} />
          <Input label="Image URL" value={draft.imageUrl} onChange={(e: any) => setDraft({ ...draft, imageUrl: e.target.value })} />
          <Input label="Target URL" value={draft.targetUrl} onChange={(e: any) => setDraft({ ...draft, targetUrl: e.target.value })} />
          <Input label="Ends at" type="datetime-local" value={draft.endAt} onChange={(e: any) => setDraft({ ...draft, endAt: e.target.value })} />
          <div className="sm:col-span-4">
            <Button type="submit">Create banner</Button>
          </div>
        </form>
      </Card>

      <Card title="Banner ads">
        {loadError ? (
          <p role="alert" className="text-sm text-red-700">
            {loadError}{' '}
            <button type="button" onClick={() => void load()} className="font-semibold underline">Retry</button>
          </p>
        ) : loading ? (
          <div className="h-20 rounded-lg bg-gray-100 animate-pulse" aria-busy="true" />
        ) : banners.length === 0 ? (
          <p className="text-sm text-gray-500">No banners yet.</p>
        ) : (
          <div className="space-y-2">
            {banners.map((b) => (
              <div key={b.id} className="flex items-center justify-between rounded-lg border border-gray-100 p-3">
                <div>
                  <p className="font-medium text-gray-900">{b.title}</p>
                  <p className="text-xs text-gray-500">{b.placement} · until {formatDate(b.end_at)} · {b.is_active ? 'active' : 'inactive'}</p>
                </div>
                <Button
                  size="sm"
                  variant="danger"
                  disabled={!b.is_active}
                  onClick={() => void deactivateBanner(b)}
                >
                  {b.is_active ? 'Deactivate' : 'Inactive'}
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card title="Featured product placements (live)">
        {featured.length === 0 ? (
          <p className="text-sm text-gray-500">No live featured placements.</p>
        ) : (
          <div className="space-y-2">
            {featured.map((f) => (
              <div key={f.id} className="flex items-center justify-between rounded-lg border border-gray-100 p-3 text-sm">
                <span className="font-medium text-gray-900">{f.product.name}</span>
                <span className="text-xs text-gray-500">{f.slot} · until {formatDate(f.end_at)}</span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

export default function MonetizationPage() {
  return (
    <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <Monetization />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
