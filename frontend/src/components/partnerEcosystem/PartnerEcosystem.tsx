'use client';
import { useEffect, useState } from 'react';
const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

function partnerTier(revenueShare: number, certified: boolean, activeMonths: number) {
  if (certified && revenueShare >= 15 && activeMonths >= 12) return 'PLATINUM';
  if (certified && revenueShare >= 10 && activeMonths >= 6) return 'GOLD';
  if (certified && activeMonths >= 3) return 'SILVER';
  return 'BRONZE';
}
function revenueShareDue(gross: number, sharePct: number) {
  const due = Math.round(gross * (sharePct / 100) * 100) / 100;
  return { due, netToPlatform: Math.round((gross - due) * 100) / 100 };
}

export default function PartnerEcosystem() {
  const [partners, setPartners] = useState<any[]>([]);
  const [name, setName] = useState('Paystack');
  const [partnerType, setPartnerType] = useState('payment');
  const [share, setShare] = useState('10');
  const [msg, setMsg] = useState('');
  const token = () => localStorage.getItem('wmpc_access_token');
  useEffect(() => {
    fetch(`${API}/api/v1/partners/partners`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setPartners(d.data ?? [])).catch(() => {});
  }, []);
  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`${API}/api/v1/partners/partners`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` }, body: JSON.stringify({ name, partnerType, contactEmail: 'partners@example.com', revenueShare: parseFloat(share) }) });
    if (res.ok) { const d = await res.json(); setPartners([d.data, ...partners]); setMsg(`Partner ${name} registered`); setTimeout(() => setMsg(''), 4000); }
  };
  const tier = partnerTier(parseFloat(share) || 0, true, 8);
  const rs = revenueShareDue(100000, parseFloat(share) || 0);
  return (
    <div className="space-y-4">
      <div className="border rounded p-4">
        <h3 className="font-semibold">Ecosystem &amp; Partner Platform (extends Step 170 PartnerPortal) — {partners.length}</h3>
        <form onSubmit={create} className="flex gap-2 mt-3 flex-wrap">
          <input className="border rounded p-2 flex-1" value={name} onChange={e => setName(e.target.value)} required />
          <select className="border rounded p-2" value={partnerType} onChange={e => setPartnerType(e.target.value)}>{['technology','payment','logistics','government','financial_institution','ai_provider','marketplace_seller','enterprise_customer','developer','system_integrator'].map(t => <option key={t} value={t}>{t}</option>)}</select>
          <input className="border rounded p-2 w-20" value={share} onChange={e => setShare(e.target.value)} title="revenue share %" />
          <button className="bg-black text-white px-3 rounded">Register</button>
        </form>
        <div className="mt-2 text-xs space-y-1 max-h-40 overflow-auto">
          {partners.map((p: any) => <div key={p.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{p.name} — {p.partner_type}</span><span className="text-gray-500">{p.status} • share {Number(p.revenue_share)}%</span></div>)}
          {partners.length === 0 && <div className="text-gray-500">PartnerAccount (10 types) + PartnerCertification BRONZE→PLATINUM. partnerTier(share, certified, months) → {tier}. Revenue share: ₦100k gross at {share}% → partner <b>₦{rs.due}</b>, platform <b>₦{rs.netToPlatform}</b> (revenueShareDue). certificationStatus VALID/EXPIRING/EXPIRED; partnerHealth HEALTHY/DEGRADED/INACTIVE.</div>}
        </div>
      </div>
      <div className="border rounded p-4 bg-indigo-50 dark:bg-indigo-900/10">
        <h4 className="font-semibold text-sm">Batch 2 — Certification Expiry &amp; Tier Badges</h4>
        <div className="text-xs mt-2 space-y-1">
          <div>Tier for {share}% share / certified / 8 months → <b>{tier}</b> (partnerTier: BRONZE→SILVER→GOLD→PLATINUM)</div>
          <div>certificationStatus: none → VALID • 10 days left → EXPIRING • past → EXPIRED — auto-renewal reminders via Notification Center.</div>
          <div className="text-gray-500">partnerHealth: inactive → INACTIVE; &gt;5 open issues → DEGRADED. PartnerCertification BRONZE→PLATINUM per type (TECHNOLOGY/PAYMENT/SECURITY/DATA_PRIVACY/AI_GOVERNANCE); joint solutions + partner APIs via Step 170 PartnerPortal.</div>
        </div>
      </div>

      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
