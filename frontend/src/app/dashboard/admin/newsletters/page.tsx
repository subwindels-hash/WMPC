'use client';

import { useEffect, useMemo, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Button from '@/components/ui/Button';
import api from '@/lib/api';
import toast from 'react-hot-toast';

type Block = { type: 'hero' | 'text' | 'image' | 'button' | 'divider' | 'footer'; heading?: string; text?: string; imageUrl?: string; alt?: string; label?: string; url?: string };
type Template = { name: string; subject: string; body: string; design: { name: string; subject: string; preheader?: string; description?: string; blocks: Block[] } };
const NEW_BLOCKS: Record<Block['type'], Block> = {
  hero: { type: 'hero', heading: 'A new update from WMPC', text: 'Share your most important message with the community.' },
  text: { type: 'text', heading: 'Section heading', text: 'Add clear, useful newsletter content here.' },
  image: { type: 'image', imageUrl: 'https://www.windelslife.com/brand/windels-social-card.png', alt: 'WINDELS Marketplace Community' },
  button: { type: 'button', label: 'Explore WMPC', url: 'https://www.windelslife.com/products' },
  divider: { type: 'divider' }, footer: { type: 'footer', text: 'You receive this because you subscribed to WMPC newsletters.' },
};

function NewsletterBuilder() {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [selectedName, setSelectedName] = useState('');
  const [design, setDesign] = useState({ name: 'Community update', subject: 'What’s new on WMPC', preheader: 'Products, services and opportunities from WMPC', description: '', blocks: [NEW_BLOCKS.hero, NEW_BLOCKS.text, NEW_BLOCKS.button, NEW_BLOCKS.footer] as Block[] });
  const [preview, setPreview] = useState('');
  const [audience, setAudience] = useState<'ALL' | 'CUSTOMERS' | 'VENDORS'>('ALL');
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [campaignName, setCampaignName] = useState('');
  const [scheduledAt, setScheduledAt] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState('');

  async function load() {
    setLoadError('');
    try {
      const [templateResponse, ...audiences] = await Promise.all([
        api.get('/newsletters/templates'),
        ...(['ALL', 'CUSTOMERS', 'VENDORS'] as const).map(value => api.get('/newsletters/subscribers', { params: { audience: value } })),
      ]);
      setTemplates(Array.isArray(templateResponse.data?.data) ? templateResponse.data.data : []);
      setCounts(Object.fromEntries((['ALL', 'CUSTOMERS', 'VENDORS'] as const).map((value, index) => [value, audiences[index].data?.data?.total ?? 0])));
    } catch {
      // Persistent inline error so a failed load is not mistaken for an
      // honestly empty template list / zero subscribers.
      setLoadError('Could not load newsletter workspace (templates or subscriber counts).');
      toast.error('Could not load newsletter workspace');
    }
  }
  useEffect(() => { load(); }, []);
  useEffect(() => {
    const timer = setTimeout(() => api.post('/newsletters/preview', design).then(response => setPreview(response.data?.data?.html ?? '')).catch(() => undefined), 250);
    return () => clearTimeout(timer);
  }, [design]);

  function choose(template: Template) { setSelectedName(template.name); setDesign({ ...template.design, preheader: template.design.preheader ?? '', description: template.design.description ?? '' }); }
  function updateBlock(index: number, patch: Partial<Block>) { setDesign(current => ({ ...current, blocks: current.blocks.map((block, position) => position === index ? { ...block, ...patch } as Block : block) })); }
  function move(index: number, offset: number) { setDesign(current => { const blocks = [...current.blocks]; const target = index + offset; if (target < 0 || target >= blocks.length) return current; [blocks[index], blocks[target]] = [blocks[target], blocks[index]]; return { ...current, blocks }; }); }
  function remove(index: number) { setDesign(current => ({ ...current, blocks: current.blocks.filter((_, position) => position !== index) })); }

  async function save() {
    setBusy(true);
    try {
      if (selectedName) await api.put(`/newsletters/templates/${encodeURIComponent(selectedName)}`, design);
      else await api.post('/newsletters/templates', design);
      toast.success('Newsletter template saved'); await load();
    } catch (error: any) { toast.error(error.response?.data?.error?.message || 'Save failed'); }
    finally { setBusy(false); }
  }
  async function createCampaign(sendNow: boolean) {
    if (!selectedName) return toast.error('Save or select a template first');
    setBusy(true);
    try {
      const response = await api.post('/newsletters/campaigns', { name: campaignName || `${design.name} campaign`, templateName: selectedName, audience, ...(scheduledAt && { scheduledAt: new Date(scheduledAt).toISOString() }) });
      if (sendNow) await api.post(`/newsletters/campaigns/${response.data.data.id}/send`);
      toast.success(sendNow ? 'Newsletter queued for subscribed recipients' : 'Newsletter campaign created');
    } catch (error: any) { toast.error(error.response?.data?.error?.message || 'Campaign failed'); }
    finally { setBusy(false); }
  }

  const selectedCount = counts[audience] ?? 0;
  const blockTypes = Object.keys(NEW_BLOCKS) as Block['type'][];
  return <div className="space-y-6">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-2xl font-bold">Newsletter Email Builder</h1><p className="text-sm text-gray-500">Build responsive WMPC emails and send only to subscribed customers, users and vendors.</p></div><div className="flex gap-2"><Button variant="secondary" onClick={() => { setSelectedName(''); setDesign({ name: 'New newsletter', subject: '', preheader: '', description: '', blocks: [NEW_BLOCKS.hero, NEW_BLOCKS.text, NEW_BLOCKS.footer] }); }}>New</Button><Button disabled={busy} onClick={save}>Save template</Button></div></div>

    {loadError && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{loadError}{' '}<button type="button" onClick={() => void load()} className="font-semibold underline">Retry</button></div>}

    <div className="grid gap-6 xl:grid-cols-[220px_minmax(0,1fr)_minmax(360px,0.9fr)]">
      <aside className="space-y-4 rounded-xl border bg-white p-4"><h2 className="font-semibold">Templates</h2>{templates.length === 0 && <p className="text-xs text-gray-500">No newsletter templates yet.</p>}{templates.map(template => <button key={template.name} onClick={() => choose(template)} className={`block w-full rounded-lg border p-2 text-left text-xs ${selectedName === template.name ? 'border-slate-500 bg-[#E5E7EB]' : ''}`}><strong className="block">{template.design.name}</strong><span className="line-clamp-2 text-gray-500">{template.subject}</span></button>)}<hr/><h3 className="text-sm font-semibold">Add content</h3><div className="grid grid-cols-2 gap-2">{blockTypes.map(type => <button key={type} onClick={() => setDesign(current => ({ ...current, blocks: [...current.blocks, { ...NEW_BLOCKS[type] }] }))} className="rounded-lg border px-2 py-2 text-xs capitalize hover:border-primary-400">+ {type}</button>)}</div></aside>

      <section className="space-y-4"><div className="grid gap-3 rounded-xl border bg-white p-4 sm:grid-cols-2"><label className="text-xs font-medium">Template name<input value={design.name} onChange={event => setDesign({ ...design, name: event.target.value })} className="mt-1 w-full rounded-lg border p-2 text-sm"/></label><label className="text-xs font-medium">Email subject<input value={design.subject} onChange={event => setDesign({ ...design, subject: event.target.value })} className="mt-1 w-full rounded-lg border p-2 text-sm"/></label><label className="text-xs font-medium sm:col-span-2">Inbox preview text<input value={design.preheader} onChange={event => setDesign({ ...design, preheader: event.target.value })} className="mt-1 w-full rounded-lg border p-2 text-sm"/></label></div>
        {design.blocks.map((block, index) => <article key={`${block.type}-${index}`} className="rounded-xl border bg-white p-4"><div className="mb-3 flex items-center justify-between"><strong className="text-sm capitalize">{index + 1}. {block.type}</strong><div className="flex gap-1"><button onClick={() => move(index, -1)} className="rounded border px-2 text-xs">↑</button><button onClick={() => move(index, 1)} className="rounded border px-2 text-xs">↓</button><button onClick={() => remove(index)} className="rounded border px-2 text-xs text-red-600">Remove</button></div></div><div className="grid gap-2">
          {'heading' in block && <input value={block.heading ?? ''} onChange={event => updateBlock(index, { heading: event.target.value })} placeholder="Heading" className="rounded-lg border p-2 text-sm"/>}
          {'text' in block && <textarea value={block.text ?? ''} onChange={event => updateBlock(index, { text: event.target.value })} placeholder="Text" rows={3} className="rounded-lg border p-2 text-sm"/>}
          {'imageUrl' in block && <input value={block.imageUrl ?? ''} onChange={event => updateBlock(index, { imageUrl: event.target.value })} placeholder="HTTPS image URL" className="rounded-lg border p-2 text-sm"/>}
          {'alt' in block && <input value={block.alt ?? ''} onChange={event => updateBlock(index, { alt: event.target.value })} placeholder="Image description" className="rounded-lg border p-2 text-sm"/>}
          {'label' in block && <input value={block.label ?? ''} onChange={event => updateBlock(index, { label: event.target.value })} placeholder="Button label" className="rounded-lg border p-2 text-sm"/>}
          {'url' in block && <input value={block.url ?? ''} onChange={event => updateBlock(index, { url: event.target.value })} placeholder="Button URL" className="rounded-lg border p-2 text-sm"/>}
        </div></article>)}
      </section>

      <aside className="space-y-4"><div className="overflow-hidden rounded-xl border bg-white"><div className="border-b p-3 text-sm font-semibold">Live email preview</div><iframe title="Newsletter preview" srcDoc={preview} sandbox="allow-same-origin" className="h-[620px] w-full bg-gray-100"/></div><div className="space-y-3 rounded-xl border bg-white p-4"><h2 className="font-semibold">Recipients & delivery</h2><div className="grid grid-cols-3 gap-2 text-center">{(['ALL','CUSTOMERS','VENDORS'] as const).map(value => <button key={value} onClick={() => setAudience(value)} className={`rounded-lg border p-2 ${audience === value ? 'border-slate-500 bg-[#E5E7EB]' : ''}`}><strong className="block text-lg">{counts[value] ?? 0}</strong><span className="text-[10px]">{value.toLowerCase()}</span></button>)}</div><p className="text-xs text-gray-500">Only explicit email subscribers are included. Current audience: {selectedCount}.</p><input value={campaignName} onChange={event => setCampaignName(event.target.value)} placeholder="Campaign name" className="w-full rounded-lg border p-2 text-sm"/><label className="block text-xs font-medium">Schedule (optional)<input type="datetime-local" value={scheduledAt} onChange={event => setScheduledAt(event.target.value)} className="mt-1 w-full rounded-lg border p-2 text-sm"/></label><div className="flex gap-2"><Button variant="secondary" disabled={busy} onClick={() => createCampaign(false)}>Create draft</Button><Button disabled={busy || selectedCount === 0} onClick={() => createCampaign(true)}>Send now</Button></div></div></aside>
    </div>
  </div>;
}

export default function NewsletterBuilderPage() { return <ProtectedRoute allowedRoles={['ADMIN','SUPER_ADMIN']}><DashboardLayout><NewsletterBuilder/></DashboardLayout></ProtectedRoute>; }
