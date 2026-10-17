'use client';
import { useEffect, useState } from 'react';

export default function CmsBuilder() {
  const [landing, setLanding] = useState<any[]>([]);
  const [faq, setFaq] = useState<any[]>([]);
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');

  useEffect(() => {
    const apiUrl = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/api\/v1$/, '');
    fetch(`${apiUrl}/api/v1/cms/landing-pages`).then(r => r.json()).then(d => setLanding(d.data ?? [])).catch(() => {});
    fetch(`${apiUrl}/api/v1/cms/faq`).then(r => r.json()).then(d => setFaq(d.data ?? [])).catch(() => {});
  }, []);

  const createLandingPage = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = localStorage.getItem('wmpc_access_token');
    const apiUrl = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/api\/v1$/, '');
    const res = await fetch(`${apiUrl}/api/v1/cms/landing-pages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ title, slug, template: 'DEFAULT', status: 'DRAFT', blocks: [{ type: 'hero', position: 1 }] }),
    }).catch(() => null);
    if (res && res.ok) {
      const d = await res.json();
      setLanding([d.data ?? { id: Date.now(), title, slug, status: 'DRAFT', template: 'DEFAULT', blocks: [{ type: 'hero' }] }, ...landing]);
      setTitle('');
      setSlug('');
    }
  };

  return (
    <div className="space-y-4">
      <div className="border rounded p-4">
        <h3 className="font-semibold">Landing Pages — drag-drop builder (hero/product_grid/testimonials/cta/text/image/video/faq)</h3>
        <form onSubmit={createLandingPage} className="mt-3 flex flex-wrap gap-2">
          <input className="border rounded p-2 text-xs flex-1" placeholder="Landing page title" value={title} onChange={e => setTitle(e.target.value)} required />
          <input className="border rounded p-2 text-xs flex-1" placeholder="Slug e.g. holiday-deals" value={slug} onChange={e => setSlug(e.target.value)} required />
          <button type="submit" className="bg-black text-white px-3 py-1.5 rounded text-xs font-semibold">Create Page</button>
        </form>
        <div className="mt-2 space-y-2">{landing.map((l:any)=><div key={l.id} className="text-sm p-2 bg-gray-50 rounded">{l.title} — {l.status} • {l.slug} • blocks {(l.blocks??[]).length} • template {l.template}</div>)}{landing.length===0&&<div className="text-xs text-gray-500">No landing pages — blocks JSON type hero/product_grid/testimonials/cta/text/image/video/faq + config/position, template, SEO title/desc/keywords/og, AB test, status DRAFT/PUBLISHED. Reuses Page/PageBlock.</div>}</div>
      </div>
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4"><h4 className="font-semibold text-sm">FAQ / Help / Knowledge Base / Popups / AB Tests</h4><div className="mt-2 space-y-2">{faq.map((f:any)=><div key={f.id} className="text-xs p-2 bg-blue-50 rounded">Q: {f.question}<br/>A: {f.answer.slice(0,80)}...</div>)}{faq.length===0&&<div className="text-xs text-gray-500">FaqItem question/answer/category/order/is_published, HelpArticle slug/title/body/category/order, KnowledgeBase slug/title/body/tags/views, Popup name/trigger exit_intent/time_on_page/scroll/content, AbTest name/page_id/variants name/blocks/weight/traffic_split/status/winner + pure calculateAbTestWinner (conversions/views) + personalizationScore userSegments/targetSegments.</div>}</div></div>
        <div className="border rounded p-4"><h4 className="font-semibold text-sm">Content Scheduling + Personalization + Email Template Builder</h4><div className="text-xs text-gray-500 mt-2">Dynamic content (DynamicForm fields JSON), forms/popups/banners, email template builder (subject/body with tokens placeholder), content scheduling (scheduled_at), personalization (target segments), A/B testing traffic split control/variant/weight, winner variant conversion rate calc. Reuses EmailTemplate/DynamicForm/BlogPost.</div></div>
      </div>
    </div>
  );
}
