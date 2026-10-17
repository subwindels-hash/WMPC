'use client';
import { useEffect, useState } from 'react';

export default function B2BAccountManager() {
  const [accounts, setAccounts] = useState<any[]>([]);
  const [teams, setTeams] = useState<any[]>([]);
  const [companyName, setCompanyName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [paymentTerms, setPaymentTerms] = useState('NET_30');

  useEffect(() => {
    const token = localStorage.getItem('wmpc_access_token');
    const apiUrl = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/api\/v1$/, '');
    fetch(`${apiUrl}/api/v1/b2b/accounts`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()).then(d => setAccounts(d.data ?? [])).catch(() => {});
    fetch(`${apiUrl}/api/v1/b2b/teams`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()).then(d => setTeams(d.data ?? [])).catch(() => {});
  }, []);

  const createAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = localStorage.getItem('wmpc_access_token');
    const apiUrl = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/api\/v1$/, '');
    const res = await fetch(`${apiUrl}/api/v1/b2b/accounts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ company_name: companyName, contact_email: contactEmail, payment_terms: paymentTerms, credit_limit: 5000000 }),
    }).catch(() => null);
    if (res && res.ok) {
      const d = await res.json();
      setAccounts([d.data ?? { id: Date.now(), company_name: companyName, contact_email: contactEmail, payment_terms: paymentTerms, credit_limit: 5000000, status: 'PENDING' }, ...accounts]);
      setCompanyName('');
      setContactEmail('');
    }
  };

  return (
    <div className="space-y-4">
      <div className="border rounded p-4">
        <h3 className="font-semibold">B2B Accounts — {accounts.length} • Teams — {teams.length}</h3>
        <form onSubmit={createAccount} className="mt-3 flex flex-wrap gap-2">
          <input className="border rounded p-2 text-xs flex-1" placeholder="Company name" value={companyName} onChange={e => setCompanyName(e.target.value)} required />
          <input type="email" className="border rounded p-2 text-xs flex-1" placeholder="Contact email" value={contactEmail} onChange={e => setContactEmail(e.target.value)} required />
          <select className="border rounded p-2 text-xs" value={paymentTerms} onChange={e => setPaymentTerms(e.target.value)}>
            {['NET_30', 'NET_60', 'NET_90'].map(t => <option key={t} value={t}>{t}</option>)}
          </select>
          <button type="submit" className="bg-black text-white px-3 py-1.5 rounded text-xs font-semibold">Create B2B Account</button>
        </form>
        <div className="mt-2 space-y-2">{accounts.map((a:any)=><div key={a.id} className="text-sm p-2 bg-gray-50 rounded flex justify-between"><span>{a.company_name} — {a.status} • {a.payment_terms} • Credit {a.credit_limit}</span><span className="text-xs text-gray-500">{a.contact_email}</span></div>)}{accounts.length===0 && <div className="text-xs text-gray-500">Accounts: company_name/reg_number/contact_email/phone/credit_limit/payment_terms NET_30/60/90/status PENDING/APPROVED/SUSPENDED. Teams: account_id/name/members userId/role/department. Quotes: quote_number/items/status DRAFT/SENT/NEGOTIATING/ACCEPTED/REJECTED/quoted_price/valid_until. POs: po_number/items/total/status. Pure validateCredit.</div>}</div>
      </div>
      <div className="border rounded p-4 bg-blue-50 dark:bg-blue-900/10"><h4 className="font-semibold text-sm">B2B Flow — approval via Workflow</h4><div className="text-xs text-gray-600 mt-1">Company account → team → RFQ → quote negotiation → contract pricing → credit limit check → Net terms → business catalogs → approval workflow via Workflow Automation human_approval node → PO → procurement dashboard. Reuses B2BAccount/PurchaseOrder + B2BTeam/B2BQuote.</div></div>
    </div>
  );
}
