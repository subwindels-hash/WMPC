'use client';
import { useEffect, useState } from 'react';
const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

const DEPTS = ['Marketplace Support', 'Product Specialists', 'Order Support', 'Payment Support', 'Vendor Support', 'Affiliate Support', 'Event & Ticket Support', 'Travel & Service Support', 'Dispute & Escalation Support'];

// Session 27 pure helpers (mirror of customerCareWorkforce.service.ts)
function avatarHue(seed: string) { return parseInt(seed.slice(0, 2), 16) % 360; }
function parseNaturalFilters(message: string) {
  const filters: Record<string, unknown> = {};
  const lower = message.toLowerCase();
  const priceMatch = lower.match(/under\s*₦?\s*([\d,]+)/) ?? lower.match(/([\d,]+)\s*(?:naira|₦)?/);
  if (priceMatch) filters.maxPrice = parseInt(priceMatch[1].replace(/,/g, ''), 10);
  if (lower.includes('cheaper') || lower.includes('affordable')) filters.cheaper = true;
  if (lower.includes('premium')) filters.premium = true;
  for (const c of ['black', 'white', 'red', 'blue', 'green', 'gold', 'silver']) if (lower.includes(`in ${c}`)) filters.color = c;
  for (const c of ['lagos', 'abuja', 'ibadan', 'kano', 'port harcourt']) if (lower.includes(c)) filters.location = c;
  return filters;
}
function cosine(a: number[], b: number[]) {
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  return na && nb ? dot / (Math.sqrt(na) * Math.sqrt(nb)) : 0;
}
function visualDiscovery(imageEmb: number[], candidates: Array<any>, filters: Record<string, unknown>) {
  const basePrice = candidates[0]?.price ?? 0;
  const ranked = candidates.map(c => {
    const sim = cosine(imageEmb, c.embedding);
    let matchType = 'lookalike';
    if (filters.color && c.color && c.color !== filters.color) matchType = 'different_color';
    else if (filters.cheaper || (!filters.premium && c.price < basePrice * 0.9)) matchType = 'cheaper';
    else if (filters.premium || c.price > basePrice * 1.1) matchType = 'premium';
    const priceOk = filters.maxPrice == null || c.price <= Number(filters.maxPrice);
    const colorOk = !filters.color || c.color === filters.color || matchType === 'different_color';
    const locOk = !filters.location || String(c.location ?? '').toLowerCase().includes(String(filters.location).toLowerCase());
    const score = Math.round(sim * 100 * (priceOk && colorOk && locOk ? 1 : 0.15) * 100) / 100;
    return { ...c, sim, matchType, score };
  }).sort((a, b) => b.score - a.score).slice(0, 4);
  return ranked;
}

const QUERY_EMB = [0.9, 0.4, 0.2, 0.1, 0.8, 0.3, 0.5, 0.2];
const PRODUCTS = [
  { product_id: 1, name: 'Leather Loafers — Black', embedding: [0.9, 0.4, 0.2, 0.1, 0.8, 0.3, 0.5, 0.2], price: 45000, color: 'black', vendor: 'SoleWorks NG', location: 'Lagos', rating: 4.6 },
  { product_id: 2, name: 'Canvas Sneakers — White', embedding: [0.8, 0.3, 0.2, 0.1, 0.6, 0.3, 0.4, 0.2], price: 18000, color: 'white', vendor: 'KicksHub', location: 'Lagos', rating: 4.3 },
  { product_id: 3, name: 'Premium Derby Shoes — Brown', embedding: [0.85, 0.45, 0.25, 0.15, 0.7, 0.35, 0.45, 0.25], price: 98000, color: 'brown', vendor: 'Adeleke & Sons', location: 'Abuja', rating: 4.8 },
  { product_id: 4, name: 'Loafers — Tan (suede)', embedding: [0.82, 0.38, 0.22, 0.12, 0.75, 0.3, 0.42, 0.2], price: 52000, color: 'gold', vendor: 'SoleWorks NG', location: 'Lagos', rating: 4.5 },
  { product_id: 5, name: 'Formal Oxfords — Black', embedding: [0.92, 0.42, 0.24, 0.12, 0.82, 0.32, 0.52, 0.22], price: 61000, color: 'black', vendor: 'Bata Metro', location: 'Ibadan', rating: 4.4 },
];

export default function CustomerCareWorkforce() {
  const [profiles, setProfiles] = useState<any[]>([]);
  const [conversations, setConversations] = useState<any[]>([]);
  const [escalations, setEscalations] = useState<any[]>([]);
  const [supervision, setSupervision] = useState<any[]>([]);
  const [message, setMessage] = useState('Where is my order?');
  const [chat, setChat] = useState<Array<{ from: string; text: string; agent?: string }>>([]);
  const [filters, setFilters] = useState<Record<string, unknown>>({});
  const [imageUploaded, setImageUploaded] = useState(false);
  const [msg, setMsg] = useState('');

  const token = () => localStorage.getItem('wmpc_access_token');
  const post = async (path: string, body: Record<string, unknown>) => {
    const res = await fetch(`${API}/api/v1/customer-care/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` }, body: JSON.stringify(body) });
    if (!res.ok) { const d = await res.json().catch(() => ({})); setMsg(d.error?.message ?? 'Failed'); return null; }
    return (await res.json()).data;
  };
  useEffect(() => {
    const h = { Authorization: `Bearer ${token()}` };
    fetch(`${API}/api/v1/customer-care/agents`, { headers: h }).then(r => r.json()).then(d => setProfiles(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/customer-care/conversations`, { headers: h }).then(r => r.json()).then(d => setConversations(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/customer-care/escalations`, { headers: h }).then(r => r.json()).then(d => setEscalations(d.data ?? [])).catch(() => {});
    fetch(`${API}/api/v1/customer-care/supervision`, { headers: h }).then(r => r.json()).then(d => setSupervision(d.data ?? [])).catch(() => {});
  }, []);

  const startChat = async () => {
    const d = await post('conversations', { sessionKey: `care-${Date.now()}`, language: 'en', region: 'Lagos', priority: 'NORMAL', greeting: 'Hi! How can I help you today?' });
    if (d) { setConversations([d, ...conversations]); setChat([{ from: 'agent', text: d.context_summary ?? 'Hi! How can I help you today?' }]); setMsg(`Conversation ${d.id} started`); }
  };

  const send = async () => {
    if (!message.trim()) return;
    const conv = conversations[0];
    const human = { from: 'customer', text: message };
    setChat(c => [...c, human]);
    if (conv) await post(`conversations/${conv.id}/messages`, human);
    // demo routing + canned response
    const lower = message.toLowerCase();
    let reply = '';
    if (lower.includes('order')) reply = 'I can help with that. Your order is being tracked — the latest status shows it is out for delivery in Lagos. Would you like the full timeline?';
    else if (lower.includes('refund') || lower.includes('payment')) reply = 'I can help with payments. Let me check your transaction — it looks like the payment was authorized but capture failed, so no charge was made. Would you like to retry?';
    else if (lower.includes('vendor')) reply = 'I can help you become a vendor! Onboarding takes about 15 minutes with KYC verification. Shall I start the application?';
    else if (lower.includes('gift card')) reply = 'Your gift card payment is being verified — the balance covers the order. Shall I proceed with authorization?';
    else reply = 'I can help with that. Let me pull up the relevant details and recommend the best next step.';
    setChat(c => [...c, { from: 'agent', text: reply, agent: 'Maya Johnson — AI Customer Care Specialist' }]);
    setMessage('');
  };

  const uploadImage = () => {
    setImageUploaded(true);
    setFilters({});
    const results = visualDiscovery(QUERY_EMB, PRODUCTS, {});
    setChat(c => [...c, { from: 'customer', text: '[Uploaded image — loafers photo]' }, { from: 'agent', text: `I found ${results.length} options that look similar to your photo. The first, "${results[0].name}", is the closest visual match. The second is more affordable, and the third has a similar style but a different color. Would you like me to prioritize the closest visual match or the lowest price?`, agent: 'Maya Johnson — AI Customer Care Specialist' }]);
  };

  const refine = (text: string) => {
    setMessage(text);
    const f = parseNaturalFilters(text);
    setFilters(f);
    const results = visualDiscovery(QUERY_EMB, PRODUCTS, f);
    const labels = results.filter(r => r.score > 0).map(r => `"${r.name}" — ${r.matchType.replace('_', ' ')} (₦${r.price.toLocaleString()})`);
    setChat(c => [...c, { from: 'customer', text }, { from: 'agent', text: `Sure — here are the matches for "${text}": ${labels.join('; ') || 'no products matched those filters — try relaxing them.'}`, agent: 'Maya Johnson — AI Customer Care Specialist' }]);
  };

  const escalate = async () => {
    const conv = conversations[0];
    const d = await post('escalations', { conversationId: conv?.id, reason: 'HUMAN_REQUESTED', history: chat.map(m => ({ from: m.from, text: m.text })), customer: { id: 42, region: 'Lagos' }, references: { order: 'ORD-1042' }, aiAnalysis: { confidence: 40, summary: chat.length + ' messages' } });
    if (d) { setEscalations([d, ...escalations]); setChat(c => [...c, { from: 'agent', text: `I'm connecting you with a human specialist. Your case #${d.id} includes the full conversation so you won't need to repeat anything. (${d.recommended_action})`, agent: 'Maya Johnson — AI Customer Care Specialist' }]); setMsg(`Escalation case ${d.id} created`); }
  };

  const currentFilters = Object.entries(filters).map(([k, v]) => `${k}=${v}`).join(' • ');

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-3 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Workforce — {profiles.length}/200 profiles</h3>
          <div className="text-xs mt-2 text-gray-500">200 specialized agents across 9 departments, each with unique name, seeded avatar, personality, style, languages, expertise, greeting — always labeled AI. Identity is fixed per conversation (never changes mid-chat).</div>
          <div className="mt-2 grid grid-cols-4 gap-1 max-h-40 overflow-auto">
            {DEPTS.map(d => <div key={d} className="text-[10px] p-1 bg-gray-100 dark:bg-gray-800 rounded text-center">{d.split(' ')[0]}</div>)}
          </div>
        </div>
        <div className="border rounded p-4 bg-blue-50 dark:bg-blue-900/10">
          <h3 className="font-semibold">Smart Routing (intent + language + region + priority + load)</h3>
          <div className="text-xs mt-2 space-y-1">
            <div>&quot;Where is my order?&quot; → <b>Order Support</b> • &quot;dress like this picture&quot; → <b>Product Specialists (visual)</b> • &quot;gift card payment failed&quot; → <b>Payment Support</b> • &quot;become a vendor&quot; → <b>Vendor Support</b></div>
            <div className="text-gray-500">One continuous conversation across handoffs — AiAgentSession shared context preserved; overflow routes to qualified agents (loadBalancing); supervisor never bypasses authorization.</div>
          </div>
        </div>
        <div className="border rounded p-4 bg-amber-50 dark:bg-amber-900/10">
          <h3 className="font-semibold">Transparency &amp; Supervision</h3>
          <div className="text-xs mt-2 space-y-1">
            <div>Every agent is presented as <b>&quot;NAME — AI Customer Care Specialist&quot;</b> — never claims to be human, physically present, or to have personally handled physical tasks.</div>
            <div className="text-gray-500">Supervisor monitors misroutes, policy violations, hallucinations (false human claims), repeated failures; reassigns conversations; recommends improvements — supervision events: {supervision.length}.</div>
          </div>
        </div>
      </div>
      <div className="grid md:grid-cols-2 gap-4">
        <div className="border rounded p-4">
          <h3 className="font-semibold">Conversation (simulated — continuous across routing)</h3>
          <div className="flex gap-2 mt-2 flex-wrap">
            <button onClick={startChat} className="bg-black text-white px-3 rounded text-xs">Start Conversation</button>
            <button onClick={uploadImage} className="bg-indigo-600 text-white px-3 rounded text-xs">📷 Upload Image (visual discovery)</button>
            <button onClick={escalate} className="bg-red-600 text-white px-3 rounded text-xs">Escalate to Human</button>
          </div>
          <div className="mt-2 h-64 overflow-auto border rounded p-2 space-y-1 bg-gray-50 dark:bg-gray-800">
            {chat.map((m, i) => (
              <div key={i} className={`text-xs p-2 rounded max-w-[85%] ${m.from === 'customer' ? 'bg-white dark:bg-gray-700 ml-auto' : 'bg-indigo-100 dark:bg-indigo-900/40'}`}>
                {m.agent && <div className="font-medium text-indigo-700 dark:text-indigo-300">{m.agent}</div>}
                {m.text}
              </div>
            ))}
            {chat.length === 0 && <div className="text-xs text-gray-500">Start a conversation — the router picks the best agent by intent; the customer sees one continuous chat even across handoffs.</div>}
          </div>
          <div className="flex gap-2 mt-2 flex-wrap">
            <input className="border rounded p-2 flex-1 text-xs" value={message} onChange={e => setMessage(e.target.value)} placeholder="Type a message…" onKeyDown={e => { if (e.key === 'Enter') send(); }} />
            <button onClick={send} className="bg-black text-white px-3 rounded text-xs">Send</button>
          </div>
          <div className="mt-2 flex gap-1 flex-wrap">
            {['show me something cheaper', 'find this in black', 'under ₦50,000', 'options in Lagos', 'more premium'].map(r => (
              <button key={r} onClick={() => refine(r)} className="border rounded px-2 py-1 text-[10px]">{r}</button>
            ))}
          </div>
        </div>
        <div className="border rounded p-4">
          <h3 className="font-semibold">Visual Product Discovery {imageUploaded ? `— filters: ${currentFilters || 'none'}` : ''}</h3>
          {imageUploaded ? (
            <div className="mt-2 space-y-1">
              {visualDiscovery(QUERY_EMB, PRODUCTS, filters).map((r: any) => (
                <div key={r.product_id} className={`text-xs p-2 rounded flex justify-between ${r.score > 50 ? 'bg-green-50 dark:bg-green-900/20' : 'bg-gray-50 dark:bg-gray-800'}`}>
                  <span>{r.name} — <b>{r.matchType.replace('_', ' ')}</b></span>
                  <span className="text-gray-500">₦{r.price.toLocaleString()} • {r.vendor} • {r.location} • ⭐{r.rating} • {r.score}%</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-xs text-gray-500 mt-2">Upload an image (or click the button above) → the agent runs image analysis → product embedding → vector similarity search over the existing catalog embeddings (Step 171) + product media (Step 129) → ranked lookalike/cheaper/premium/different-color alternatives with vendor, location, price, ratings. Natural-language refinement translates into structured filters (parseNaturalFilters).</div>
          )}
          <div className="mt-3 border rounded p-3 bg-gray-50 dark:bg-gray-800">
            <div className="text-xs font-medium text-indigo-700 dark:text-indigo-300">Maya Johnson — AI Customer Care Specialist</div>
            <div className="text-xs mt-1">&quot;Absolutely. I can help with that. I found a few similar options that are more affordable. Would you like me to prioritize the closest visual match or the lowest price?&quot;</div>
          </div>
          <div className="mt-2 text-xs text-gray-500">Escalations: {escalations.length} — each creates a complete support case (history + customer + order/payment references + AI analysis + recommended action), bridging to human support via the existing Conversation/ChatMessage system.</div>
        </div>
      </div>
      <div className="border rounded p-4">
        <h4 className="font-semibold text-sm">Supervision Events — {supervision.length} • Escalation Cases — {escalations.length} • Conversations — {conversations.length}</h4>
        <div className="mt-2 grid md:grid-cols-3 gap-2 text-xs max-h-32 overflow-auto">
          <div className="space-y-1">
            {supervision.slice(0, 5).map((s: any) => <div key={s.id} className="p-1.5 bg-red-50 dark:bg-red-900/10 rounded flex justify-between"><span>{s.event}</span><span className="text-gray-500">{s.severity}</span></div>)}
            {supervision.length === 0 && <div className="text-gray-500">Supervisor AI monitors all 200 agents: quality violations, hallucinations (false human claims), repeated failures, misroutes — MISROUTE/QUALITY_VIOLATION/HALLUCINATION/REPEATED_FAILURE/REASSIGNED/IMPROVEMENT.</div>}
          </div>
          <div className="space-y-1">
            {escalations.slice(0, 5).map((e: any) => <div key={e.id} className="p-1.5 bg-amber-50 dark:bg-amber-900/10 rounded flex justify-between"><span>#{e.id} — {e.reason}</span><span className="text-gray-500">{e.status}</span></div>)}
            {escalations.length === 0 && <div className="text-gray-500">Escalate when: human requested • low confidence • financial dispute • fraud suspected • legal/compliance • sensitive action • high dissatisfaction.</div>}
          </div>
          <div className="space-y-1">
            {conversations.slice(0, 5).map((c: any) => <div key={c.id} className="p-1.5 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{c.session_key.slice(0, 24)}…</span><span className="text-gray-500">{c.status} • {c.priority}</span></div>)}
            {conversations.length === 0 && <div className="text-gray-500">Performance analytics per agent: resolution/escalation rate, CSAT, response time, recommendation conversion, click-through, purchase conversion, refund resolution, accuracy — identifies best agents per need (performanceMetrics).</div>}
          </div>
        </div>
      </div>
      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
