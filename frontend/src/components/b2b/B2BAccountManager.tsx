'use client';

import { useCallback, useEffect, useState } from 'react';
import api from '@/lib/api';

type B2BAccount = { id: number; company_name: string; status: string; payment_terms: string; credit_limit: string | number; contact_email: string };
type B2BTeam = { id: number; account_id: number; name: string; members: Array<{ userId: number; role: string; department?: string }> };

function message(error: unknown, fallback: string) {
  return (error as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message || fallback;
}

export default function B2BAccountManager() {
  const [accounts, setAccounts] = useState<B2BAccount[]>([]);
  const [teams, setTeams] = useState<B2BTeam[]>([]);
  const [companyName, setCompanyName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [paymentTerms, setPaymentTerms] = useState('NET_30');
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const [teamName, setTeamName] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [accountResponse, teamResponse] = await Promise.all([api.get('/b2b/accounts'), api.get('/b2b/teams')]);
      if (!Array.isArray(accountResponse.data?.data) || !Array.isArray(teamResponse.data?.data)) throw new Error('Unexpected B2B response');
      const nextAccounts = accountResponse.data.data as B2BAccount[];
      setAccounts(nextAccounts);
      setTeams(teamResponse.data.data);
      setSelectedAccountId(current => nextAccounts.some(account => String(account.id) === current) ? current : String(nextAccounts[0]?.id ?? ''));
    } catch (requestError) {
      setError(message(requestError, 'B2B accounts and teams could not be loaded.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const createAccount = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving || !companyName.trim() || !contactEmail.trim()) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const response = await api.post('/b2b/accounts', { companyName: companyName.trim(), contactEmail: contactEmail.trim(), paymentTerms, creditLimit: 5000000 });
      const created = response.data?.data as B2BAccount | undefined;
      if (!created?.id) throw new Error('Unexpected create-account response');
      setAccounts(current => [created, ...current]);
      setSelectedAccountId(String(created.id));
      setCompanyName('');
      setContactEmail('');
      setNotice(`B2B account “${created.company_name}” created.`);
    } catch (requestError) {
      setError(message(requestError, 'The B2B account could not be created.'));
    } finally {
      setSaving(false);
    }
  };

  const createTeam = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving || !selectedAccountId || !teamName.trim()) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const response = await api.post('/b2b/teams', { accountId: Number(selectedAccountId), name: teamName.trim(), members: [] });
      const created = response.data?.data as B2BTeam | undefined;
      if (!created?.id) throw new Error('Unexpected create-team response');
      setTeams(current => [created, ...current]);
      setTeamName('');
      setNotice(`Team “${created.name}” created.`);
    } catch (requestError) {
      setError(message(requestError, 'The B2B team could not be created.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="border rounded p-4">
        <h3 className="font-semibold">B2B Accounts — {accounts.length} • Teams — {teams.length}</h3>
        <form onSubmit={createAccount} className="mt-3 flex flex-wrap gap-2">
          <input aria-label="Company name" className="border rounded p-2 text-xs flex-1" placeholder="Company name" value={companyName} onChange={event => setCompanyName(event.target.value)} required maxLength={160} />
          <input aria-label="B2B contact email" type="email" className="border rounded p-2 text-xs flex-1" placeholder="Contact email" value={contactEmail} onChange={event => setContactEmail(event.target.value)} required />
          <select aria-label="Payment terms" className="border rounded p-2 text-xs" value={paymentTerms} onChange={event => setPaymentTerms(event.target.value)}>
            {['NET_30', 'NET_60', 'NET_90'].map(term => <option key={term} value={term}>{term}</option>)}
          </select>
          <button type="submit" disabled={saving} className="bg-black text-white px-3 py-1.5 rounded text-xs font-semibold disabled:opacity-50">Create B2B Account</button>
        </form>
        <form onSubmit={createTeam} className="mt-3 flex flex-wrap gap-2 border-t pt-3">
          <select aria-label="Team B2B account" className="border rounded p-2 text-xs" value={selectedAccountId} onChange={event => setSelectedAccountId(event.target.value)} required>
            <option value="">Select account</option>
            {accounts.map(account => <option key={account.id} value={account.id}>{account.company_name}</option>)}
          </select>
          <input aria-label="Team name" className="border rounded p-2 text-xs flex-1" placeholder="Team name" value={teamName} onChange={event => setTeamName(event.target.value)} required maxLength={120} />
          <button type="submit" disabled={saving || accounts.length === 0} className="bg-black text-white px-3 py-1.5 rounded text-xs font-semibold disabled:opacity-50">Create Team</button>
        </form>
        {error && <div role="alert" className="mt-2 text-xs text-red-700">{error} <button type="button" className="underline" onClick={() => void load()}>Retry</button></div>}
        {notice && <p role="status" className="mt-2 text-xs text-emerald-700">{notice}</p>}
        {loading && <p className="mt-2 text-xs text-gray-500">Loading B2B workspace…</p>}
        <div className="mt-2 space-y-2">
          {accounts.map(account => <div key={account.id} className="text-sm p-2 bg-gray-50 rounded flex flex-wrap justify-between gap-2"><span>{account.company_name} — {account.status} • {account.payment_terms} • Credit {account.credit_limit}</span><span className="text-xs text-gray-500">{account.contact_email}</span></div>)}
          {teams.map(team => <div key={team.id} className="text-xs p-2 bg-blue-50 rounded">Team: {team.name} • Account {team.account_id} • {team.members.length} members</div>)}
          {!loading && !error && accounts.length === 0 && <div className="text-xs text-gray-500">No B2B accounts have been created yet.</div>}
        </div>
      </div>
      <div className="border rounded p-4 bg-blue-50 dark:bg-blue-900/10"><h4 className="font-semibold text-sm">B2B Flow — approval via Workflow</h4><div className="text-xs text-gray-600 mt-1">Company account → team → RFQ → quote negotiation → contract pricing → credit limit check → Net terms → business catalogs → approval workflow via Workflow Automation human_approval node → PO → procurement dashboard. Reuses B2BAccount/PurchaseOrder + B2BTeam/B2BQuote.</div></div>
    </div>
  );
}
