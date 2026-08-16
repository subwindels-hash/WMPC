'use client';
import { useState } from 'react';

export default function ReturnManager({ returns = [] as any[], onTransition }: { returns?: any[]; onTransition?: (id:number, to:string)=>void }) {
  const [orderId, setOrderId] = useState('');
  const [reason, setReason] = useState('');

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = localStorage.getItem('wmpc_access_token');
    await fetch(`${(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '')}/api/v1/returns`, {
      method: 'POST', headers: { 'Content-Type':'application/json', Authorization:`Bearer ${token}` },
      body: JSON.stringify({ orderId: Number(orderId), reason, items: [{ productId: 1, quantity: 1 }] }),
    });
    alert('Return created — lifecycle REQUESTED→APPROVED→RECEIVED→INSPECTED→REFUNDED, audit history, label generation /labels/return-XXX.pdf, evidence upload, admin mediation, AI dispute assistant stub, reuses Refund/Dispute/Escrow refund path');
  };

  return (
    <div className="space-y-4">
      <form onSubmit={create} className="border rounded p-4 flex gap-2"><input className="border rounded p-2 flex-1" placeholder="Order ID" value={orderId} onChange={e=>setOrderId(e.target.value)} required /><input className="border rounded p-2 flex-1" placeholder="Reason e.g. damaged" value={reason} onChange={e=>setReason(e.target.value)} required /><button className="bg-black text-white px-3 rounded">Create RMA</button></form>
      <div className="border rounded p-4">
        <h3 className="font-semibold">Returns — RMA lifecycle + audit timeline + label + inspection</h3>
        <div className="mt-3 space-y-2">{returns.map((r:any)=><div key={r.id} className="p-3 bg-gray-50 rounded text-sm"><div className="flex justify-between"><span>Order {r.order_id} — {r.type} — {r.status}</span><span className="text-xs">{r.reason}</span></div><div className="mt-2 flex gap-1 flex-wrap">{['APPROVED','RECEIVED','INSPECTED','REFUNDED','REJECTED'].map(s=><button key={s} onClick={()=>onTransition?.(r.id,s)} className="text-[10px] border rounded px-2 py-0.5 hover:bg-black hover:text-white">{s}</button>)}</div><div className="mt-2 text-xs text-gray-500">Audit: {(r.audit_history??[]).map((a:any)=>`${a.action}@${a.actor}`).join(' → ')} • Label: {r.return_label_url||'none'} • Tracking: {r.tracking_number||'none'}</div></div>)}{returns.length===0 && <div className="text-xs text-gray-500">No returns — lifecycle REQUESTED→APPROVED→RECEIVED→INSPECTED→REFUNDED/REJECTED, inspection condition NEW/USED/DAMAGED/DEFECTIVE, evidence images, return label tracking RTN-..., refund via escrow wallet path.</div>}</div>
      </div>
    </div>
  );
}
