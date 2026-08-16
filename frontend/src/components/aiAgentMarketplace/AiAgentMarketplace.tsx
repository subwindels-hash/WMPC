'use client';
import { useEffect, useState } from 'react';
const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

function listingApproval(listing: { status: string; permissions: string[]; price: number }) {
  const reasons: string[] = [];
  if (listing.status === 'REJECTED') reasons.push('previously rejected');
  if (listing.price < 0) reasons.push('negative price');
  if (!listing.permissions.length) reasons.push('no permissions declared');
  return { approved: reasons.length === 0 && listing.status !== 'PENDING_REVIEW', reasons };
}
function revenueShare(listing: { price: number; installs: number }, platformPct: number) {
  const gross = Math.round(listing.price * listing.installs * 100) / 100;
  return { gross, platform: Math.round(gross * (platformPct / 100) * 100) / 100, publisher: Math.round(gross * (1 - platformPct / 100) * 100) / 100 };
}

export default function AiAgentMarketplace() {
  const [listings, setListings] = useState<any[]>([]);
  const [name, setName] = useState('Fraud Analyst Agent');
  const [listingType, setListingType] = useState('ai_agent');
  const [price, setPrice] = useState('5000');
  const [permissions, setPermissions] = useState('orders:read,transactions:read');
  const [msg, setMsg] = useState('');
  const token = () => localStorage.getItem('wmpc_access_token');
  useEffect(() => {
    fetch(`${API}/api/v1/agent-marketplace/listings`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setListings(d.data ?? [])).catch(() => {});
  }, []);
  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`${API}/api/v1/agent-marketplace/listings`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` }, body: JSON.stringify({ name, slug: name.toLowerCase().replace(/\s+/g, '-'), listingType, price: parseFloat(price), permissions: permissions.split(',').map(s => s.trim()) }) });
    if (res.ok) { const d = await res.json(); setListings([d.data, ...listings]); setMsg(`Listing "${name}" submitted (PENDING_REVIEW)`); setTimeout(() => setMsg(''), 4000); }
  };
  const approve = async (id: number) => {
    await fetch(`${API}/api/v1/agent-marketplace/listings/${id}/approve`, { method: 'POST', headers: { Authorization: `Bearer ${token()}` } });
    setListings(listings.map(l => l.id === id ? { ...l, status: 'APPROVED' } : l));
    setMsg('Listing approved');
  };
  const app = listingApproval({ status: 'PENDING_REVIEW', permissions: permissions.split(','), price: parseFloat(price) || 0 });
  const rs = revenueShare({ price: parseFloat(price) || 0, installs: 100 }, 20);
  return (
    <div className="space-y-4">
      <div className="border rounded p-4">
        <h3 className="font-semibold">Apps, Extensions &amp; AI Agents Marketplace (v4.7, feeds Step 181) — {listings.length}</h3>
        <form onSubmit={create} className="flex gap-2 mt-3 flex-wrap">
          <input className="border rounded p-2 flex-1" value={name} onChange={e => setName(e.target.value)} required />
          <select className="border rounded p-2" value={listingType} onChange={e => setListingType(e.target.value)}>{['extension','plugin','theme','workflow','dashboard','report','ai_agent','prompt','automation','connector'].map(t => <option key={t} value={t}>{t}</option>)}</select>
          <input className="border rounded p-2 w-24" value={price} onChange={e => setPrice(e.target.value)} title="price" />
          <input className="border rounded p-2 flex-1" value={permissions} onChange={e => setPermissions(e.target.value)} title="permissions" />
          <button className="bg-black text-white px-3 rounded">Publish</button>
        </form>
        <div className="mt-2 text-xs space-y-1 max-h-40 overflow-auto">
          {listings.map((l: any) => (
            <div key={l.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between items-center">
              <span>{l.name} — {l.listing_type} • ₦{Number(l.price)} • {l.installs} installs • <span className={l.status === 'APPROVED' ? 'text-green-600' : 'text-amber-600'}>{l.status}</span></span>
              {l.status === 'PENDING_REVIEW' && <button onClick={() => approve(l.id)} className="bg-black text-white px-2 rounded text-xs">Approve</button>}
            </div>
          ))}
          {listings.length === 0 && <div className="text-gray-500">AgentListing (10 types) draws capabilities from Step 181 agent categories; per-agent permissions at install (AgentInstallation granted_permissions); approval gate: {app.approved ? '✓' : `✗ ${app.reasons.join('; ')}`}. Revenue share at 20%: ₦{rs.gross} gross → platform ₦{rs.platform}, publisher ₦{rs.publisher}.</div>}
        </div>
      </div>
      <div className="border rounded p-4 bg-indigo-50 dark:bg-indigo-900/10">
        <h4 className="font-semibold text-sm">Batch 2 — Install Permission Review &amp; Revenue Analytics</h4>
        <div className="text-xs mt-2 space-y-1">
          <div>Install grants <b>{permissions}</b> — per-agent permissions reviewed at install time (AgentInstallation granted_permissions); listingApproval requires declared permissions.</div>
          <div>100 installs × ₦{price} at 20% platform → gross <b>₦{rs.gross}</b> • platform <b>₦{rs.platform}</b> • publisher <b>₦{rs.publisher}</b> (revenueShare)</div>
          <div className="text-gray-500">capabilityFromAgent surfaces Step 181 agent types + tools as installable capabilities; digital signatures + security validation via Step 250 review cases; auto-updates + version mgmt; ratings/reviews.</div>
        </div>
      </div>

      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
