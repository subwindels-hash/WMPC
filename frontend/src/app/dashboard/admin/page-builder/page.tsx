'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import SliderManager from '@/components/sliders/SliderManager';
import PromotionalCarouselManager from '@/components/admin/PromotionalCarouselManager';
import PromoCarouselManager from '@/components/storefront/PromoCarouselManager';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import api from '@/lib/api';
import WebsitePages from '@/components/homepage-builder/WebsitePages';
import toast from 'react-hot-toast';
import { formatDate } from '@/lib/constants';

const BLOCK_TYPES = ['HERO', 'PRODUCT_GRID', 'CTA', 'TEXT', 'IMAGE', 'VIDEO', 'TESTIMONIAL', 'FAQ'];

interface PageRow { id: number; slug: string; title: string; status: string; updated_at: string; blocks?: Array<{ id: number; type: string; position: number; config: Record<string, unknown> }> }

interface DraftBlock { type: string; position: number; heading?: string; body?: string }

function PageBuilder() {
  const [pages, setPages] = useState<PageRow[]>([]);
  const [selected, setSelected] = useState<PageRow | null>(null);
  const [blocks, setBlocks] = useState<DraftBlock[]>([]);
  const [title, setTitle] = useState('');
  const [loadError, setLoadError] = useState('');

  async function load() {
    setLoadError('');
    const res = await api.get('/pages').catch(() => null);
    // A failed load must not masquerade as "no pages yet".
    if (Array.isArray(res?.data?.data)) setPages(res.data.data);
    else setLoadError('The page list could not be loaded.');
  }
  useEffect(() => { load(); }, []);

  async function createPage() {
    if (!title.trim()) { toast.error('Title required'); return; }
    try {
      const res = await api.post('/pages', { title });
      toast.success('Page created');
      setTitle('');
      await load();
      selectPage(res.data.data);
    } catch (e: any) { toast.error(e?.response?.data?.error?.message || 'Failed'); }
  }

  function selectPage(p: PageRow) {
    setSelected(p);
    setBlocks((p.blocks ?? []).map((b) => ({ type: b.type, position: b.position, heading: (b.config as { heading?: string }).heading, body: (b.config as { body?: string }).body })));
  }

  function addBlock(type: string) {
    setBlocks([...blocks, { type, position: blocks.length }]);
  }
  function removeBlock(i: number) {
    setBlocks(blocks.filter((_, idx) => idx !== i).map((b, idx) => ({ ...b, position: idx })));
  }

  async function save() {
    if (!selected) return;
    try {
      const payload = blocks.map((b, i) => ({ type: b.type, position: i, config: { heading: b.heading || '', body: b.body || '' } }));
      await api.put(`/pages/${selected.id}/blocks`, { blocks: payload });
      toast.success('Blocks saved');
    } catch (e: any) { toast.error(e?.response?.data?.error?.message || 'Failed'); }
  }
  async function publish() {
    if (!selected) return;
    try { await api.put(`/pages/${selected.id}/publish`); toast.success('Page published'); load(); }
    catch (e: any) { toast.error(e?.response?.data?.error?.message || 'Failed'); }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Page builder</h1>
        <p className="text-sm text-gray-500">Compose landing pages from drag-and-drop blocks (precursor to the enterprise CMS).</p>
      </div>

      {loadError && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {loadError}{' '}
          <button type="button" onClick={() => void load()} className="font-semibold underline">Retry</button>
        </div>
      )}

      <Card title="Create page">
        <div className="flex gap-2">
          <Input placeholder="Page title" value={title} onChange={(e: any) => setTitle(e.target.value)} />
          <Button onClick={createPage}>Create</Button>
        </div>
      </Card>

      <div className="grid lg:grid-cols-3 gap-6">
        <Card title="Pages" className="lg:col-span-1">
          {pages.length === 0 ? <p className="text-sm text-gray-500">No pages.</p> : (
            <ul className="divide-y divide-gray-100">
              {pages.map((p) => (
                <li key={p.id}>
                  <button onClick={() => selectPage(p)} className={`w-full text-left py-2 px-1 ${selected?.id === p.id ? 'text-primary-700 font-medium' : 'text-gray-700'}`}>
                    {p.title} <span className="text-xs text-gray-400">· {p.status} · {formatDate(p.updated_at)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title={selected ? `Edit: ${selected.title}` : 'Select a page'} className="lg:col-span-2">
          {!selected ? (
            <p className="text-sm text-gray-500">Select a page to edit its blocks.</p>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {BLOCK_TYPES.map((t) => (
                  <button key={t} onClick={() => addBlock(t)} className="px-2 py-1 rounded-md border border-gray-200 text-xs hover:border-primary-400">+ {t}</button>
                ))}
              </div>
              <div className="space-y-2">
                {blocks.map((b, i) => (
                  <div key={i} className="rounded-lg border border-gray-100 p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-primary-600">{b.type} · block {i + 1}</span>
                      <button onClick={() => removeBlock(i)} className="text-xs text-rose-500">remove</button>
                    </div>
                    <input className="mt-2 block w-full rounded-md border border-gray-300 px-2 py-1 text-sm" placeholder="Heading" value={b.heading || ''} onChange={(e) => setBlocks(blocks.map((x, idx) => idx === i ? { ...x, heading: e.target.value } : x))} />
                    <textarea className="mt-1 block w-full rounded-md border border-gray-300 px-2 py-1 text-xs" rows={2} placeholder="Body" value={b.body || ''} onChange={(e) => setBlocks(blocks.map((x, idx) => idx === i ? { ...x, body: e.target.value } : x))} />
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <Button onClick={save}>Save blocks</Button>
                <Button variant="secondary" onClick={publish}>Publish</Button>
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

const SLIDER_VIEWS: Array<[string, string]> = [['sliders', 'Sliders'], ['promotions', 'Promotions in motion'], ['shopping', 'Shopping promotions']];

/** `?view=` selects the Slider & Carousel Manager; without it this is the page builder. */
function Views() {
  const view = useSearchParams()?.get('view');
  if (!SLIDER_VIEWS.some(([id]) => id === view)) return <><WebsitePages /><PageBuilder /></>;
  return <div className="space-y-4">
    <h1 className="text-2xl font-bold text-gray-900">Slider &amp; Carousel Manager</h1>
    <nav aria-label="Slider tools" className="flex flex-wrap gap-2">
      {SLIDER_VIEWS.map(([id, label]) => <Link key={id} href={`/dashboard/admin/page-builder?view=${id}`} aria-current={view === id ? 'page' : undefined}
        className={`rounded-lg border px-3 py-1.5 text-sm font-bold ${view === id ? 'border-[#b8860b] bg-amber-50' : 'border-slate-200 bg-white text-slate-600'}`}>{label}</Link>)}
    </nav>
    {view === 'sliders' && <SliderManager />}
    {view === 'promotions' && <PromotionalCarouselManager />}
    {view === 'shopping' && <PromoCarouselManager />}
  </div>;
}

export default function PageBuilderPage() {
  return (
    <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <div className="space-y-8">
          <Suspense><Views /></Suspense>
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
