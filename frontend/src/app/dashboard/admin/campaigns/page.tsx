'use client';

import { useEffect, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import PromotionalCarouselManager from '@/components/admin/PromotionalCarouselManager';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { formatDate } from '@/lib/constants';

interface Campaign {
  id: number;
  name: string;
  segment: string;
  channel: string;
  subject: string;
  status: string;
  sent_count: number;
  sent_at: string | null;
  created_at: string;
}

type CampaignTab = 'growth' | 'carousel';

function GrowthCampaigns() {
  const [items, setItems] = useState<Campaign[]>([]);
  const [draft, setDraft] = useState({ name: '', segment: 'ALL_CUSTOMERS', channel: 'IN_APP', subject: '', body: '' });

  const [loadError, setLoadError] = useState('');

  async function load() {
    setLoadError('');
    try {
      const res = await api.get('/campaigns');
      setItems(Array.isArray(res.data?.data) ? res.data.data : []);
    } catch (e: any) {
      setLoadError(e?.response?.data?.error?.message || 'Campaigns could not be loaded.');
    }
  }
  useEffect(() => { load(); }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.name.trim() || !draft.subject.trim()) {
      toast.error('Name and subject required');
      return;
    }
    try {
      await api.post('/campaigns', draft);
      toast.success('Campaign created');
      setDraft({ name: '', segment: 'ALL_CUSTOMERS', channel: 'IN_APP', subject: '', body: '' });
      load();
    } catch (err: any) { toast.error(err?.response?.data?.error?.message || 'Failed'); }
  }

  async function send(id: number) {
    try {
      await api.post(`/campaigns/${id}/send`);
      toast.success('Campaign sent');
      load();
    } catch (err: any) { toast.error(err?.response?.data?.error?.message || 'Failed'); }
  }

  return (
    <div className="space-y-6" id="growth-campaigns-panel" role="tabpanel" aria-labelledby="growth-campaigns-tab">
      <div>
        <h2 className="text-xl font-bold text-gray-900">Growth campaigns</h2>
        <p className="text-sm text-gray-500">Targeted notification campaigns by audience segment.</p>
      </div>

      <Card title="New campaign">
        <form onSubmit={create} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Name" value={draft.name} onChange={(e: any) => setDraft({ ...draft, name: e.target.value })} />
            <Input label="Subject" value={draft.subject} onChange={(e: any) => setDraft({ ...draft, subject: e.target.value })} />
            <div>
              <label htmlFor="segment" className="block text-sm font-medium text-gray-700 mb-1">Segment</label>
              <select id="segment" value={draft.segment} onChange={(e) => setDraft({ ...draft, segment: e.target.value })} className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">
                <option value="ALL_CUSTOMERS">All customers</option>
                <option value="ALL_VENDORS">All vendors</option>
                <option value="ALL">Everyone</option>
              </select>
            </div>
            <div>
              <label htmlFor="channel" className="block text-sm font-medium text-gray-700 mb-1">Channel</label>
              <select id="channel" value={draft.channel} onChange={(e) => setDraft({ ...draft, channel: e.target.value })} className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm">
                <option value="IN_APP">In-app</option>
                <option value="EMAIL">Email</option>
                <option value="SMS">SMS</option>
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="body" className="block text-sm font-medium text-gray-700 mb-1">Body</label>
            <textarea id="body" value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} rows={4} className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm" />
          </div>
          <Button type="submit">Create campaign</Button>
        </form>
      </Card>

      <Card title="Campaigns">
        {loadError ? (
          <p role="alert" className="text-sm text-red-700">
            {loadError}{' '}
            <button type="button" onClick={() => void load()} className="font-semibold underline">Retry</button>
          </p>
        ) : items.length === 0 ? (
          <p className="text-sm text-gray-500">No campaigns yet.</p>
        ) : (
          <div className="space-y-2">
            {items.map((c) => (
              <div key={c.id} className="flex items-center justify-between rounded-lg border border-gray-100 p-3">
                <div>
                  <p className="font-medium text-gray-900">{c.name} <span className="text-xs text-gray-400">· {c.segment} · {c.channel}</span></p>
                  <p className="text-xs text-gray-500">{c.subject}</p>
                  <p className="text-xs text-gray-400">{c.status}{c.sent_at ? ` · sent ${c.sent_count} on ${formatDate(c.sent_at)}` : ''}</p>
                </div>
                {c.status === 'DRAFT' && <Button size="sm" onClick={() => send(c.id)}>Send now</Button>}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

function Campaigns() {
  const [tab, setTab] = useState<CampaignTab>('growth');

  // The HomepageManager links directly to the carousel editor. Reading the
  // query here avoids wrapping the whole client page in a Suspense boundary
  // purely for useSearchParams.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const requested = new URLSearchParams(window.location.search).get('tab');
    if (requested === 'promotional' || requested === 'carousel') setTab('carousel');
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Campaign manager</h1>
        <p className="text-sm text-gray-500">Manage notification campaigns and the mixed-media homepage promotion rail.</p>
      </div>
      <div role="tablist" aria-label="Campaign tools" className="flex gap-1 rounded-xl border border-gray-200 bg-gray-50 p-1">
        <button
          id="growth-campaigns-tab"
          type="button"
          role="tab"
          aria-selected={tab === 'growth'}
          aria-controls="growth-campaigns-panel"
          onClick={() => setTab('growth')}
          className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${tab === 'growth' ? 'bg-white text-primary-700 shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}
        >
          Growth campaigns
        </button>
        <button
          id="promotional-carousel-tab"
          type="button"
          role="tab"
          aria-selected={tab === 'carousel'}
          aria-controls="promotional-carousel-panel"
          onClick={() => setTab('carousel')}
          className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${tab === 'carousel' ? 'bg-white text-primary-700 shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}
        >
          Promotional carousel
        </button>
      </div>
      {tab === 'growth' ? (
        <GrowthCampaigns />
      ) : (
        <div id="promotional-carousel-panel" role="tabpanel" aria-labelledby="promotional-carousel-tab">
          <PromotionalCarouselManager />
        </div>
      )}
    </div>
  );
}

export default function CampaignsPage() {
  return (
    <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <Campaigns />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
