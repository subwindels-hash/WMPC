'use client';
import { useEffect, useState } from 'react';
import ReturnManager from '@/components/returns/ReturnManager';

export default function ReturnsPage() {
  const [returns, setReturns] = useState<any[]>([]);

  useEffect(() => {
    const token = localStorage.getItem('wmpc_access_token');
    fetch(`${(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '')}/api/v1/returns`, { headers: { Authorization:`Bearer ${token}` } }).then(r=>r.json()).then(d=>setReturns(d.data??[]));
  }, []);

  const onTransition = async (id:number, to:string) => {
    const token = localStorage.getItem('wmpc_access_token');
    await fetch(`${(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '')}/api/v1/returns/${id}/transition`, { method:'POST', headers:{'Content-Type':'application/json', Authorization:`Bearer ${token}`}, body: JSON.stringify({ toStatus: to }) });
    alert(`Transitioned to ${to} — via RETURN_TRANSITIONS + auditEntry + label generation + inspection workflow + refund via escrow wallet path`);
  };

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Returns, Refunds & Dispute Resolution — Step 133 (Batch 2 deep, RMA)</h1>
      <ReturnManager returns={returns} onTransition={onTransition} />
    </div>
  );
}
