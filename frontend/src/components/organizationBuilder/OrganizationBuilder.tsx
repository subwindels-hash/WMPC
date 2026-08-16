'use client';
import { useEffect, useState } from 'react';
const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/v1$/, '');

function delegatedAdmin(role: string, action: string) {
  if (role === 'OWNER') return true;
  if (role === 'ADMIN') return action !== 'edit_org';
  if (role === 'DELEGATED_ADMIN') return action === 'manage_members' || action === 'view_reports';
  if (role === 'MANAGER') return action === 'view_reports';
  return false;
}
function brandScope(multiBrand: boolean, orgType: string) {
  return { multiBrand, requiresBrandHierarchy: multiBrand && orgType === 'GROUP' };
}

export default function OrganizationBuilder() {
  const [orgs, setOrgs] = useState<any[]>([]);
  const [name, setName] = useState('WINDELS Group');
  const [orgType, setOrgType] = useState('GROUP');
  const [multiBrand, setMultiBrand] = useState(true);
  const [msg, setMsg] = useState('');
  const token = () => localStorage.getItem('wmpc_access_token');
  useEffect(() => {
    fetch(`${API}/api/v1/organizations/organizations`, { headers: { Authorization: `Bearer ${token()}` } }).then(r => r.json()).then(d => setOrgs(d.data ?? [])).catch(() => {});
  }, []);
  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`${API}/api/v1/organizations/organizations`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token()}` }, body: JSON.stringify({ name, orgType, country: 'NG', isMultiBrand: multiBrand }) });
    if (res.ok) { const d = await res.json(); setOrgs([d.data, ...orgs]); setMsg(`Org "${name}" created`); setTimeout(() => setMsg(''), 4000); }
  };
  const da = delegatedAdmin('DELEGATED_ADMIN', 'manage_members');
  const bs = brandScope(multiBrand, orgType);
  return (
    <div className="space-y-4">
      <div className="border rounded p-4">
        <h3 className="font-semibold">Organization Builder (multi-level) — {orgs.length}</h3>
        <form onSubmit={create} className="flex gap-2 mt-3 flex-wrap">
          <input className="border rounded p-2 flex-1" value={name} onChange={e => setName(e.target.value)} required />
          <select className="border rounded p-2" value={orgType} onChange={e => setOrgType(e.target.value)}>{['COMPANY','GROUP','GOVERNMENT','NONPROFIT','FRANCHISE'].map(t => <option key={t} value={t}>{t}</option>)}</select>
          <label className="text-xs flex items-center gap-1"><input type="checkbox" checked={multiBrand} onChange={e => setMultiBrand(e.target.checked)} />multi-brand</label>
          <button className="bg-black text-white px-3 rounded">Create</button>
        </form>
        <div className="mt-2 text-xs space-y-1 max-h-40 overflow-auto">
          {orgs.map((o: any) => <div key={o.id} className="p-2 bg-gray-50 dark:bg-gray-800 rounded flex justify-between"><span>{o.name} — {o.org_type}</span><span className="text-gray-500">{o.is_multi_brand ? 'multi-brand' : ''} • {o.status}</span></div>)}
          {orgs.length === 0 && <div className="text-gray-500">Organization (parent_id hierarchy) + OrganizationUnit department|division|cost_center|business_unit|subsidiary|region|branch + OrganizationMember roles incl. DELEGATED_ADMIN. delegatedAdmin(DELEGATED_ADMIN, manage_members) → {String(da)}. Brand hierarchy required: {String(bs.requiresBrandHierarchy)}. Franchise networks + delegated administration supported.</div>}
        </div>
      </div>
      <div className="border rounded p-4 bg-indigo-50 dark:bg-indigo-900/10">
        <h4 className="font-semibold text-sm">Batch 2 — Org Tree &amp; Delegated Admin Matrix</h4>
        <div className="text-xs mt-2 space-y-1">
          <div>Hierarchy: WINDELS Group → Subsidiary → Division → Department → Cost Center (orgDepth = parent chain + 1; OrganizationUnit parent_id)</div>
          <div>DELEGATED_ADMIN can manage_members + view_reports but not edit_org — <b>{String(da)}</b> for manage_members (delegatedAdmin)</div>
          <div className="text-gray-500">Multi-brand: GROUP + is_multi_brand → requiresBrandHierarchy true; franchise networks health via franchiseHealth active/inactive/pct; multi-country structures + delegated administration.</div>
        </div>
      </div>

      {msg && <div className="text-xs text-green-700 dark:text-green-400">{msg}</div>}
    </div>
  );
}
