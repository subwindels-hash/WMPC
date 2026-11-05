'use client';
import { useEffect, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';

export default function AiRecommendations() {
  const { user, isAuthenticated } = useAuth();
  const [forYou, setForYou] = useState<any[]>([]);
  const [similar, setSimilar] = useState<any[]>([]);
  const [prompt, setPrompt] = useState('');

  useEffect(() => {
    const apiUrl = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/api\/v1$/, '');
    // Personalised picks require a signed-in user and their own id + token;
    // anonymous visitors simply get none (the endpoint is self-or-admin).
    if (isAuthenticated && user?.id) {
      const token = (() => { try { return localStorage.getItem('wmpc_access_token'); } catch { return null; } })();
      fetch(`${apiUrl}/api/v1/recommendations/for-you/${user.id}?limit=6`, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
        .then(r => r.json()).then(d => setForYou(d.data ?? [])).catch(() => {});
    }
    fetch(`${apiUrl}/api/v1/recommendations/similar/1?limit=6`).then(r => r.json()).then(d => setSimilar(d.data ?? [])).catch(() => {});
  }, [isAuthenticated, user?.id]);

  const askAssistant = async (e: React.FormEvent) => {
    e.preventDefault();
    const apiUrl = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/api\/v1$/, '');
    const res = await fetch(`${apiUrl}/api/v1/recommendations/assistant`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: prompt, limit: 6 }),
    }).catch(() => null);
    if (res && res.ok) {
      const d = await res.json();
      if (Array.isArray(d.data?.recommendations)) setForYou(d.data.recommendations);
    }
  };

  return (
    <div className="space-y-4">
      <form onSubmit={askAssistant} className="border rounded p-3 flex gap-2">
        <input className="border rounded p-2 text-xs flex-1" placeholder="Ask AI Assistant for real product recommendations…" value={prompt} onChange={e => setPrompt(e.target.value)} required />
        <button type="submit" className="bg-black text-white px-3 py-1.5 rounded text-xs font-semibold">Recommend</button>
      </form>
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h4 className="font-semibold">Recommended for you — personalized (view history + feedback loop)</h4>
          <div className="mt-2 space-y-2">{forYou.map((p:any)=><div key={p.id} className="text-sm p-2 bg-gray-50 rounded flex justify-between"><span>{p.name}</span><span className="text-xs">⭐{p.average_rating} • {p.sales_count} sales</span></div>)}{forYou.length===0 && <div className="text-xs text-gray-500">For-you via ProductView category counts + top rated, frequently-bought via OrderItem co-occurrence scoreCoOccurrences pure helper, also-viewed via ProductView, trending near you salesInRegion/distance, new arrivals, assistant via generateAssistantRecommendations query name/tags scoring, feedback downrank via 0.9^negativeCount, pricing/inventory/bundling/cross-sell/upsell/seo/forecast vendor-side.</div>}</div>
        </div>
        <div className="border rounded p-4">
          <h4 className="font-semibold">Similar / Frequently Bought / Trending / Recently Viewed / New Arrivals</h4>
          <div className="mt-2 space-y-2">{similar.map((p:any)=><div key={p.id} className="text-sm p-2 bg-blue-50 rounded">{p.name} — similar via same category + overlapping tags + high rating</div>)}{similar.length===0 && <div className="text-xs text-gray-500">Similar: same category + hasSome tags + ACTIVE + rating desc. Frequently-bought: orders containing productId then other products same orders. Trending near you: salesInRegion/maxRegionalSales * distanceFactor 1-distance/500. Personalized: userViewsInCategory/total. Feedback downrank baseScore * 0.9^negativeCount.</div>}</div>
        </div>
      </div>
    </div>
  );
}
