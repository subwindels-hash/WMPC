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
  // §6 — edit an existing banner's copy, destination and schedule in place.
  const [editing, setEditing] = useState<{ id: number; title: string; imageUrl: string; targetUrl: string; endAt: string } | null>(null);

  async function load() {
    const [b, f] = await Promise.all([
      api.get('/monetization/admin/banners').catch(() => null),
      api.get('/monetization/featured').catch(() => null),
    ]);
    if (b?.data?.data) setBanners(b.data.data);
    if (f?.data?.data) setFeatured(f.data.data);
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

  function startEdit(b: BannerAd) {
    setEditing({
      id: b.id,
      title: b.title,
      imageUrl: b.image_url,
      targetUrl: b.target_url,
      // datetime-local wants local time without the zone suffix.
      endAt: new Date(b.end_at).toISOString().slice(0, 16),
    });
  }

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    try {
      const { id, endAt, ...rest } = editing;
      await api.put(`/monetization/admin/banners/${id}`, { ...rest, endAt: new Date(endAt).toISOString() });
      toast.success('Banner updated');
      setEditing(null);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Failed');
    }
  }

  // Reversible pause, preferred over deletion so reporting keeps its history.
  async function toggleActive(b: BannerAd) {
    try {
      await api.put(`/monetization/admin/banners/${b.id}`, { isActive: !b.is_active });
      toast.success(b.is_active ? 'Banner paused' : 'Banner resumed');
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Failed');
    }
  }

  async function deleteBanner(id: number) {
    try {
      await api.delete(`/monetization/admin/banners/${id}`);
      toast.success('Banner deleted');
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

      {editing && (
        <Card title={`Edit banner #${editing.id}`}>
          <form onSubmit={saveEdit} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <Input label="Title" value={editing.title} onChange={(e: any) => setEditing({ ...editing, title: e.target.value })} />
            <Input label="Image URL" value={editing.imageUrl} onChange={(e: any) => setEditing({ ...editing, imageUrl: e.target.value })} />
            <Input label="Target URL" value={editing.targetUrl} onChange={(e: any) => setEditing({ ...editing, targetUrl: e.target.value })} />
            <Input label="Ends at" type="datetime-local" value={editing.endAt} onChange={(e: any) => setEditing({ ...editing, endAt: e.target.value })} />
            <div className="sm:col-span-4 flex gap-2">
              <Button type="submit">Save changes</Button>
              <Button type="button" variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
            </div>
          </form>
        </Card>
      )}

      <Card title="Banner ads">
        {banners.length === 0 ? (
          <p className="text-sm text-gray-500">No banners yet.</p>
        ) : (
          <div className="space-y-2">
            {banners.map((b) => (
              <div key={b.id} className="flex items-center justify-between rounded-lg border border-gray-100 p-3">
                <div>
                  <p className="font-medium text-gray-900">{b.title}</p>
                  <p className="text-xs text-gray-500">{b.placement} · until {formatDate(b.end_at)} · {b.is_active ? 'active' : 'inactive'}</p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <Button size="sm" variant="secondary" onClick={() => startEdit(b)}>Edit</Button>
                  <Button size="sm" variant="secondary" onClick={() => toggleActive(b)}>
                    {b.is_active ? 'Pause' : 'Resume'}
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => deleteBanner(b.id)}>Delete</Button>
                </div>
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
