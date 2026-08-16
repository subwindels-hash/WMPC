'use client';
import { useEffect, useState } from 'react';
const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

function aiGenerateUi(prompt: string) {
  const p = prompt.toLowerCase();
  const blocks: Array<{ type: string; config: Record<string, unknown> }> = [{ type: 'hero', config: { title: 'Welcome' } }];
  if (p.includes('product')) blocks.push({ type: 'product_grid', config: { columns: 4 } });
  if (p.includes('form') || p.includes('contact')) blocks.push({ type: 'form', config: { fields: ['name', 'email'] } });
  if (p.includes('pricing')) blocks.push({ type: 'pricing', config: { plans: 3 } });
  if (p.includes('testimonial')) blocks.push({ type: 'testimonials', config: { count: 3 } });
  if (p.includes('footer')) blocks.push({ type: 'footer', config: {} });
  return blocks;
}

export default function LowCodeBuilder() {
  const [apps, setApps] = useState<any[]>([]);
  const [name, setName] = useState('Vendor Onboarding Portal');
  const [slug, setSlug] = useState('vendor-onboarding');
  const [prompt, setPrompt] = useState('product page with pricing and testimonials');
  const [msg, setMsg] = useState('');

  const token = () => localStorage.getItem('wmpc_access_token');
  useEffect(() => {
    fetch(`${API}/api/v1/low-code/apps`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setApps(d.data ?? [])).catch(() => {});
  }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`${API}/api/v1/low-code/apps`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` },
      body: JSON.stringify({ name, slug, appType: 'WEB', description: 'AI-generated low-code app' }),
    });
    if (res.ok) { const d = await res.json(); setApps([d.data, ...apps]); setMsg(`App "${name}" created`); setTimeout(() => setMsg(''), 4000); }
    else { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); }
  };

  const blocks = aiGenerateUi(prompt);

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Low-Code Apps — {apps.length}</h3>
          <form onSubmit={create} className="flex gap-2 mt-3 flex-wrap">
            <input className="border rounded p-2 flex-1" value={name} onChange={e => setName(e.target.value)} required />
            <input className="border rounded p-2 flex-1" value={slug} onChange={e => setSlug(e.target.value)} required />
            <button className="bg-black text-white px-3 rounded">Create</button>
          </form>
          <div className="mt-2 text-xs space-y-1 max-h-32 overflow-auto">
            {apps.map((a: any) => <div key={a.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{a.name} ({a.app_type})</span><span className="text-gray-500">{a.status}</span></div>)}
            {apps.length === 0 && <div className="text-gray-500">LowCodeApp + LowCodeObject (custom objects/fields) + LowCodePage (route/blocks) + LowCodeEndpoint (REST/GraphQL generators, webhooks) — AI UI generation via aiGenerateUi, report builder via blocks.</div>}
          </div>
        </div>
        <div className="border rounded p-4 bg-blue-50 dark:bg-blue-900/10">
          <h3 className="font-semibold">AI UI Generator</h3>
          <input className="border rounded p-2 mt-2 w-full text-xs" value={prompt} onChange={e => setPrompt(e.target.value)} />
          <div className="mt-2 text-xs space-y-1">
            {blocks.map((b, i) => <div key={i} className="p-1.5 bg-white/70 dark:bg-gray-800 rounded">block: {b.type} — {JSON.stringify(b.config)}</div>)}
          </div>
          <div className="text-xs text-gray-500 mt-1">API: POST /low-code/apps|objects|pages|endpoints. pageBlockCount/endpointMethodValid helpers gate the builder.</div>
        </div>
      </div>
      <div className="border rounded p-4 bg-indigo-50 dark:bg-indigo-900/10">
        <h4 className="font-semibold text-sm">Batch 2 — Live Page Canvas &amp; Data Builder</h4>
        <div className="text-xs mt-2 grid md:grid-cols-3 gap-2">
          {blocks.map((b, i) => <div key={i} className="p-2 bg-white/70 dark:bg-gray-800 rounded"><b>{b.type}</b><div className="text-gray-500">{JSON.stringify(b.config)}</div></div>)}
        </div>
        <div className="text-xs text-gray-500 mt-2">LowCodeObject custom tables (fields JSON), LowCodePage route/blocks, LowCodeEndpoint REST/GraphQL generators — drag-drop pages render from blocks; AI UI generator extends from the prompt. API: POST /low-code/objects|pages|endpoints.</div>
      </div>

      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
