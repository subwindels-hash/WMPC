'use client';
import { useEffect, useState } from 'react';

export default function B2BAccountManager() {
  const [accounts, setAccounts] = useState<any[]>([]);
  const [teams, setTeams] = useState<any[]>([]);

  useEffect(() => {
    const token=localStorage.getItem('wmpc_access_token');
    const apiUrl=process.env.NEXT_PUBLIC_API_URL||'http://localhost:5000';
    fetch(`${apiUrl}/api/v1/b2b/accounts`, { headers:{Authorization:`Bearer ${token}`}}).then(r=>r.json()).then(d=>setAccounts(d.data??[]));
  }, []);

  return (
    <div className="space-y-4">
      <div className="border rounded p-4"><h3 className="font-semibold">B2B Accounts — {accounts.length}</h3><div className="mt-2 space-y-2">{accounts.map((a:any)=><div key={a.id} className="text-sm p-2 bg-gray-50 rounded flex justify-between"><span>{a.company_name} — {a.status} • {a.payment_terms} • Credit {a.credit_limit}</span><span className="text-xs text-gray-500">{a.contact_email}</span></div>)}{accounts.length===0 && <div className="text-xs text-gray-500">Accounts: company_name/reg_number/contact_email/phone/credit_limit/payment_terms NET_30/60/90/status PENDING/APPROVED/SUSPENDED. Teams: account_id/name/members userId/role/department. Quotes: quote_number/items/status DRAFT/SENT/NEGOTIATING/ACCEPTED/REJECTED/quoted_price/valid_until. POs: po_number/items/total/status. Pure validateCredit.</div>}</div></div>
      <div className="border rounded p-4 bg-blue-50 dark:bg-blue-900/10"><h4 className="font-semibold text-sm">B2B Flow — approval via Workflow</h4><div className="text-xs text-gray-600 mt-1">Company account → team → RFQ → quote negotiation → contract pricing → credit limit check → Net terms → business catalogs → approval workflow via Workflow Automation human_approval node → PO → procurement dashboard. Reuses B2BAccount/PurchaseOrder + B2BTeam/B2BQuote.</div></div>
    </div>
  );
}
