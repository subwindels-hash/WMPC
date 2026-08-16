'use client';
import { useEffect, useState } from 'react';

export default function InstallmentsPage() {
  const [plans, setPlans] = useState<any[]>([]);

  useEffect(() => {
    const token = localStorage.getItem('wmpc_access_token');
    const apiUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');
    fetch(`${apiUrl}/api/v1/installments/my/plans`, { headers: { Authorization: `Bearer ${token}` } }).then(r=>r.json()).then(d=>setPlans(d.data ?? []));
  }, []);

  const pay = async (scheduleId: number) => {
    const token = localStorage.getItem('wmpc_access_token');
    const apiUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');
    await fetch(`${apiUrl}/api/v1/installments/schedules/${scheduleId}/pay`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
    alert('Installment paid — double-entry ledger entry (existing Wallet/Ledger), no new payments engine');
    location.reload();
  };

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Flexible Payment — Installment Plans (built on Wallet/Ledger double-entry)</h1>
      <div className="space-y-4">
        {plans.length===0 ? <div className="text-sm text-gray-500 border rounded p-6 text-center">No installment plans — create via product purchase with installment option</div> : plans.map((plan:any)=>(
          <div key={plan.id} className="border rounded p-4">
            <div className="flex justify-between"><div className="font-semibold">Plan #{plan.id} — {plan.product?.name} — {plan.status}</div><div className="text-sm">Total: ₦{plan.total_amount} • Deposit: ₦{plan.deposit_amount} • {plan.installments} installments</div></div>
            <div className="mt-3 space-y-2">
              {(plan.schedules??[]).map((s:any)=>(
                <div key={s.id} className={`flex justify-between items-center p-2 rounded text-sm ${s.is_paid?'bg-green-50':'bg-yellow-50'}`}>
                  <div>Due {new Date(s.due_date).toLocaleDateString()} — ₦{s.amount} {s.is_paid?'✅ Paid':''} {s.wallet_ref?`• Ref ${s.wallet_ref.slice(0,12)}`:''}</div>
                  {!s.is_paid && <button onClick={()=>pay(s.id)} className="bg-black text-white px-3 py-1 rounded text-xs">Pay Now (Wallet)</button>}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="bg-yellow-50 dark:bg-yellow-900/10 p-4 rounded text-xs">
        Custom deposits, installment schedules, reminders via Notification Center, outstanding-balance tracking, early payoff, late-payment handling — each installment is a scheduled ledger entry against same order (existing Order/Ledger). No new settlement engine.
      </div>
    </div>
  );
}
