'use client';
import { useState } from 'react';

export default function AiCopilotChat() {
  const [role, setRole] = useState('CUSTOMER');
  const [context, setContext] = useState('shopping_assistant');
  const [session, setSession] = useState<any>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [input, setInput] = useState('');

  const create = async () => {
    const token=localStorage.getItem('wmpc_access_token');
    const res=await fetch(`${process.env.NEXT_PUBLIC_API_URL||'http://localhost:5000'}/api/v1/ai-copilot/sessions`, { method:'POST', headers:{'Content-Type':'application/json', Authorization:`Bearer ${token}`}, body:JSON.stringify({ role, contextType: context }) });
    const data=await res.json(); setSession(data.data); setMessages([]);
  };
  const send = async () => {
    const token=localStorage.getItem('wmpc_access_token');
    const res=await fetch(`${process.env.NEXT_PUBLIC_API_URL||'http://localhost:5000'}/api/v1/ai-copilot/sessions/${session.id}/messages`, { method:'POST', headers:{'Content-Type':'application/json', Authorization:`Bearer ${token}`}, body:JSON.stringify({ message: input }) });
    const data=await res.json(); setMessages([...messages, { sender:'user', message:input }, data.data.aiMessage]); setInput('');
  };

  return (
    <div className="border rounded p-4 space-y-4">
      <h3 className="font-semibold">AI Commerce Copilot — on Agent OS Step 181</h3>
      <div className="flex gap-2 flex-wrap"><select className="border rounded p-1 text-xs" value={role} onChange={e=>setRole(e.target.value)}><option>CUSTOMER</option><option>VENDOR</option><option>ADMIN</option></select><select className="border rounded p-1 text-xs" value={context} onChange={e=>setContext(e.target.value)}>{['shopping_assistant','product_discovery','gift_finder','size_fit','order_return','product_writer','seo_optimizer','pricing_advisor','inventory_advisor','marketing_assistant','executive_report','fraud_summary'].map(c=><option key={c} value={c}>{c}</option>)}</select><button onClick={create} className="text-xs bg-black text-white px-3 py-1 rounded">New Session</button></div>
      {session && <><div className="text-xs text-gray-500">Session #{session.id} — {session.role}/{session.context_type} • Intent detection + tools: search/recommendation/inventory/order/return/pricing/promotion/seo/fraud/bi</div><div className="space-y-2 max-h-64 overflow-y-auto border rounded p-2 bg-gray-50">{messages.map((m:any,i:number)=><div key={i} className={`p-2 rounded text-xs ${m.sender==='user'?'bg-blue-100 ml-8':'bg-white mr-8'}`}><span className="font-mono text-[10px] text-gray-500">{m.sender}{m.intent?` • ${m.intent}`:''}</span> {m.message} {m.tools_used && <span className="text-[10px] text-gray-400"> tools: {(m.tools_used??[]).join(',')}</span>}</div>)}</div><div className="flex gap-2"><input className="flex-1 border rounded p-2 text-sm" placeholder="Ask e.g. I want to buy shoes / return my order / SEO for product" value={input} onChange={e=>setInput(e.target.value)} /><button onClick={send} className="bg-black text-white px-3 rounded text-sm">Send</button></div></>}
      <div className="text-xs text-gray-500">Customer: shopping assistant, product discovery, gift finder, size/fit, order/return. Vendor: product writer, SEO optimizer, pricing/inventory advisor, marketing/support. Admin: executive reports, fraud summaries, security insights, compliance. Reuses AiAgent/AiModel OS.</div>
    </div>
  );
}
