'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import axios from 'axios';
import { useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import api from '@/lib/api';
import type { RootState } from '@/store';

interface Provider { id: number | null; apiUrl: string; enabled: boolean; hasApiKey: boolean; agreementReference: string | null; timeoutMs: number }
interface Price { id: number; message_type: string; user_id: number | null; min_monthly_segments: number; retail_kobo: number; wholesale_kobo: number; cost_reference: string; is_active: boolean; below_cost_reason: string | null }
interface SmsAccountReview { id: number; user_id: number; status: string; created_at: string }
interface Sender { id: number; user_id: number; name: string; status: string; created_at: string }
interface Operations { statuses: Array<{ status: string; count: number; reservedKobo: number }>; refundedKobo: number; uncostedMessages: number; actualGrossMarginKobo: number | null }
interface FinanceEstimate { reservedKobo: number | null; refundedKobo: number | null; estimatedNetRetailKobo: number | null; estimatedWholesaleCommitmentKobo: number | null; estimatedContributionKobo: number | null; actualGrossMarginKobo: null }
interface Issue { id: number; user_id: number; campaign_id: number; recipient: string; status: string; provider_request_id: string | null; provider_status: string | null; refunded_at: string | null }
const box = 'rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6';
const label = 'mb-1.5 block text-sm font-semibold text-slate-700';
const field = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100';
const button = 'rounded-lg bg-indigo-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-indigo-800 disabled:opacity-50';
const secondary = 'rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50';
const money = (kobo: number) => `₦${(kobo / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
function message(error: unknown) { return axios.isAxiosError(error) ? error.response?.data?.error?.message ?? 'Request failed.' : error instanceof Error ? error.message : 'Request failed.'; }

export default function SmsAdmin() {
  const role = useSelector((state: RootState) => state.auth.user?.roleName);
  const superAdmin = role === 'SUPER_ADMIN';
  const [provider, setProvider] = useState<Provider | null>(null);
  const [prices, setPrices] = useState<Price[]>([]);
  const [senders, setSenders] = useState<Sender[]>([]);
  const [accounts, setAccounts] = useState<SmsAccountReview[]>([]);
  const [accountEvidence, setAccountEvidence] = useState('');
  const [operations, setOperations] = useState<Operations | null>(null);
  const [finance, setFinance] = useState<FinanceEstimate | null>(null);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [error, setError] = useState('');
  const [url, setUrl] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [agreement, setAgreement] = useState('');
  const [enabled, setEnabled] = useState(false);
  const [type, setType] = useState('TRANSACTIONAL');
  const [retail, setRetail] = useState('');
  const [wholesale, setWholesale] = useState('');
  const [costReference, setCostReference] = useState('');
  const [minVolume, setMinVolume] = useState('0');
  const [customerId, setCustomerId] = useState('');
  const [belowCost, setBelowCost] = useState(false);
  const [priceReason, setPriceReason] = useState('');
  const [senderEvidence, setSenderEvidence] = useState('');
  const [refundId, setRefundId] = useState('');
  const [refundEvidence, setRefundEvidence] = useState('');
  const [refundConfirmed, setRefundConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const requests = ['/sms/admin/sender-ids', '/sms/admin/operations', '/sms/admin/issues', '/sms/admin/accounts', ...(superAdmin ? ['/sms/admin/provider', '/sms/admin/prices', '/sms/admin/finance-estimate'] : [])];
    const result = await Promise.allSettled(requests.map((path) => api.get(path)));
    if (result[0].status === 'fulfilled') setSenders(result[0].value.data.data);
    if (result[1].status === 'fulfilled') setOperations(result[1].value.data.data);
    if (result[2].status === 'fulfilled') setIssues(result[2].value.data.data);
    if (result[3].status === 'fulfilled') setAccounts(result[3].value.data.data);
    if (superAdmin && result[4]?.status === 'fulfilled') {
      const saved: Provider = result[4].value.data.data;
      setProvider(saved); setUrl(saved.apiUrl); setAgreement(saved.agreementReference ?? ''); setEnabled(saved.enabled);
    }
    if (superAdmin && result[5]?.status === 'fulfilled') setPrices(result[5].value.data.data);
    if (superAdmin && result[6]?.status === 'fulfilled') setFinance(result[6].value.data.data);
    const failed = result.find((entry) => entry.status === 'rejected');
    setError(failed?.status === 'rejected' ? message(failed.reason) : '');
  }, [superAdmin]);
  useEffect(() => { void load(); }, [load]);

  async function saveProvider(event: React.FormEvent) {
    event.preventDefault(); setBusy(true);
    try {
      await api.put('/sms/admin/provider', { apiUrl: url, agreementReference: agreement, enabled, ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}) });
      setApiKey(''); toast.success('Provider configuration saved.'); await load();
    } catch (cause) { toast.error(message(cause)); } finally { setBusy(false); }
  }
  async function savePrice(event: React.FormEvent) {
    event.preventDefault();
    const retailKobo = Math.round(Number(retail) * 100); const wholesaleKobo = Math.round(Number(wholesale) * 100);
    setBusy(true);
    try {
      await api.post('/sms/admin/prices', { messageType: type, retailKobo, wholesaleKobo, costReference, minMonthlySegments: Number(minVolume),
        ...(customerId ? { userId: Number(customerId) } : {}), allowBelowCost: belowCost, ...(priceReason ? { reason: priceReason } : {}) });
      setRetail(''); setWholesale(''); setCostReference(''); setPriceReason(''); setBelowCost(false);
      toast.success('New pricing rule recorded. Existing campaign prices are unchanged.'); await load();
    } catch (cause) { toast.error(message(cause)); } finally { setBusy(false); }
  }
  async function deactivate(id: number) {
    if (!window.confirm('Deactivate this rule for future campaign quotes? Past campaign prices will remain unchanged.')) return;
    try { await api.post(`/sms/admin/prices/${id}/deactivate`); toast.success('Price deactivated.'); await load(); }
    catch (cause) { toast.error(message(cause)); }
  }
  async function reviewAccount(id: number, status: 'APPROVED' | 'REJECTED' | 'SUSPENDED') {
    if (accountEvidence.trim().length < 10) { toast.error('Enter an identity or use-case review reference first.'); return; }
    try { await api.post(`/sms/admin/accounts/${id}/review`, { status, evidence: accountEvidence }); toast.success(`SMS account ${status.toLowerCase()}.`); setAccountEvidence(''); await load(); }
    catch (cause) { toast.error(message(cause)); }
  }
  async function review(id: number, status: 'APPROVED' | 'REJECTED') {
    if (senderEvidence.trim().length < 10) { toast.error('Enter the provider approval or review evidence first.'); return; }
    try { await api.post(`/sms/admin/sender-ids/${id}/review`, { status, evidence: senderEvidence }); toast.success(`Sender ${status.toLowerCase()}.`); setSenderEvidence(''); await load(); }
    catch (cause) { toast.error(message(cause)); }
  }
  async function refund(event: React.FormEvent) {
    event.preventDefault();
    if (!refundConfirmed || !window.confirm('Confirm the provider verified this message was not billed. Issue the wallet refund?')) return;
    setBusy(true);
    try {
      const response = await api.post(`/sms/admin/messages/${Number(refundId)}/refund`, { evidence: refundEvidence, providerConfirmedUnbilled: true });
      toast.success(response.data.data.refunded ? 'Refund recorded.' : 'No refund issued: the message was already refunded or is ineligible.');
      setRefundId(''); setRefundEvidence(''); setRefundConfirmed(false); await load();
    } catch (cause) { toast.error(message(cause)); } finally { setBusy(false); }
  }

  return <div className="mx-auto max-w-7xl space-y-6 text-slate-900">
    <div className="rounded-2xl bg-slate-950 p-6 text-white sm:p-8"><p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-300">WMPC operations</p><h1 className="mt-2 text-3xl font-black">Bulk SMS control</h1><p className="mt-2 max-w-3xl text-sm leading-6 text-slate-300">Review sender approvals and message outcomes. Provider credentials and prices are restricted to Super Admin.</p><Link href="/dashboard/sms" className="mt-4 inline-block text-sm font-bold text-indigo-300">Open customer workspace →</Link></div>
    <div role="note" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900"><strong>Not cleared for production:</strong> provider contracts, costs, technical behavior, opt-out operations, and authorized live delivery must be verified before enabling the service. An agreement reference is an operator assertion, not provider verification by WMPC.</div>
    {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">{error} <button type="button" className="font-bold underline" onClick={() => void load()}>Retry</button></div>}
    <section className={box}><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-extrabold">Operations overview</h2><p className="mt-1 text-sm text-slate-500">Counts reflect recorded provider states, not inferred delivery.</p></div><button type="button" className={secondary} onClick={() => void load()}>Refresh</button></div>
      <div className="mt-4 grid gap-3 sm:grid-cols-3"><div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">Refunded reservations</p><strong className="mt-1 block text-xl">{operations ? money(operations.refundedKobo) : '—'}</strong></div><div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">Messages without actual cost</p><strong className="mt-1 block text-xl">{operations?.uncostedMessages ?? '—'}</strong></div><div className="rounded-xl bg-slate-50 p-4"><p className="text-xs text-slate-500">Actual gross margin</p><strong className="mt-1 block text-xl">Not available</strong><span className="text-xs text-slate-500">Provider cost reconciliation is required.</span></div></div>
      <div className="mt-4 flex flex-wrap gap-2">{operations?.statuses.map((item) => <span key={item.status} className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold">{item.status}: {item.count}</span>)}{operations?.statuses.length === 0 && <p className="text-sm text-slate-500">No SMS messages recorded.</p>}</div>
    </section>
    {superAdmin && <section className={box}><h2 className="text-xl font-extrabold">Financial estimate</h2><p className="mt-1 text-sm text-slate-500">All-time estimate from reserved retail and saved cost snapshots, not provider invoices or actual profit. Includes queued and unknown messages; estimated cost includes every non-rejected message, even if refunded. Taxes, payment fees and operating costs are excluded.</p><div className="mt-4 grid gap-3 sm:grid-cols-3"><div><p className="text-xs text-slate-500">Net retail reservations after refunds</p><strong>{finance?.estimatedNetRetailKobo != null ? money(finance.estimatedNetRetailKobo) : '—'}</strong></div><div><p className="text-xs text-slate-500">Estimated upstream commitment</p><strong>{finance?.estimatedWholesaleCommitmentKobo != null ? money(finance.estimatedWholesaleCommitmentKobo) : '—'}</strong></div><div><p className="text-xs text-slate-500">Estimated contribution</p><strong>{finance?.estimatedContributionKobo != null ? money(finance.estimatedContributionKobo) : '—'}</strong></div></div></section>}
    {superAdmin && <div className="grid items-start gap-6 xl:grid-cols-2">
      <section className={box}><h2 className="text-xl font-extrabold">Provider configuration</h2><p className="mt-1 text-sm leading-6 text-slate-500">Eudor is the technical candidate, not a final commercial selection. The API host must be allowlisted in the server environment. Credentials are encrypted in the WMPC secret vault and never returned.</p>
        <form onSubmit={saveProvider} className="mt-4 space-y-4"><div><label htmlFor="provider-url" className={label}>Provider-issued HTTPS origin</label><input id="provider-url" className={field} type="url" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://provider-host.example" required /></div>
          <div><label htmlFor="provider-secret" className={label}>API key {provider?.hasApiKey ? '(stored; leave blank to keep)' : ''}</label><input id="provider-secret" className={field} type="password" autoComplete="new-password" value={apiKey} onChange={(event) => setApiKey(event.target.value)} /></div>
          <div><label htmlFor="provider-agreement" className={label}>Reseller agreement reference</label><input id="provider-agreement" className={field} value={agreement} onChange={(event) => setAgreement(event.target.value)} placeholder="Contract or approval reference" /><p className="mt-1 text-xs text-slate-500">Record verified commercial permission and billing terms before enabling.</p></div>
          <label className="flex items-start gap-2 text-sm"><input className="mt-1" type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} /><span>Enable this provider after commercial and technical review</span></label><button className={button} type="submit" disabled={busy}>Save provider settings</button>
        </form><p className="mt-4 text-xs text-slate-500">A separate deployment and worker release switch must also be enabled. No live test is performed here.</p>
      </section>
      <section className={box}><h2 className="text-xl font-extrabold">Retail pricing</h2><p className="mt-1 text-sm text-slate-500">Create a new rule using a verified cost reference. Prices are NGN per billable segment; customer-specific rules take precedence, then the highest eligible monthly tier.</p>
        <form onSubmit={savePrice} className="mt-4 grid gap-3 sm:grid-cols-2"><div><label htmlFor="price-type" className={label}>Message type</label><select id="price-type" className={field} value={type} onChange={(event) => setType(event.target.value)}><option value="TRANSACTIONAL">Transactional</option><option value="PROMOTIONAL">Promotional</option><option value="OTP">OTP</option></select></div><div><label htmlFor="price-volume" className={label}>Minimum monthly segments</label><input id="price-volume" className={field} type="number" min="0" step="1" value={minVolume} onChange={(event) => setMinVolume(event.target.value)} required /></div>
          <div><label htmlFor="price-cost" className={label}>Quoted wholesale cost (₦)</label><input id="price-cost" className={field} type="number" min="0.01" step="0.01" value={wholesale} onChange={(event) => setWholesale(event.target.value)} required /></div><div><label htmlFor="price-retail" className={label}>Retail price (₦)</label><input id="price-retail" className={field} type="number" min="0.01" step="0.01" value={retail} onChange={(event) => setRetail(event.target.value)} required /></div>
          <div className="sm:col-span-2"><label htmlFor="price-reference" className={label}>Verified cost / contract reference</label><input id="price-reference" className={field} value={costReference} onChange={(event) => setCostReference(event.target.value)} minLength={10} required /></div>
          <div className="sm:col-span-2"><label htmlFor="price-customer" className={label}>Customer ID (optional)</label><input id="price-customer" className={field} type="number" min="1" step="1" value={customerId} onChange={(event) => setCustomerId(event.target.value)} /></div>
          {retail && wholesale && Number(retail) < Number(wholesale) && <div className="space-y-2 rounded-lg bg-amber-50 p-3 sm:col-span-2"><label className="flex items-center gap-2 text-sm text-amber-900"><input type="checkbox" checked={belowCost} onChange={(event) => setBelowCost(event.target.checked)} /> Approve this below-cost price</label><label htmlFor="price-reason" className="sr-only">Below-cost approval reason</label><input id="price-reason" className={field} value={priceReason} onChange={(event) => setPriceReason(event.target.value)} placeholder="Reason (at least 10 characters)" /></div>}
          <div className="sm:col-span-2"><button className={button} type="submit" disabled={busy}>Create price rule</button></div></form>
      </section>
    </div>}
    {superAdmin && <section className={box}><h2 className="text-lg font-extrabold">Price rules</h2><div className="mt-3 overflow-x-auto"><table className="w-full min-w-[750px] text-left text-sm"><thead className="text-xs uppercase text-slate-500"><tr><th className="py-2">Type / customer</th><th>Monthly threshold</th><th>Retail</th><th>Quoted cost</th><th>Estimated difference</th><th>Status</th><th><span className="sr-only">Action</span></th></tr></thead><tbody className="divide-y divide-slate-100">{prices.map((price) => <tr key={price.id}><td className="py-3">{price.message_type}<span className="block text-xs text-slate-500">{price.user_id ? `Customer ${price.user_id}` : 'All customers'}</span></td><td>{price.min_monthly_segments}</td><td>{money(price.retail_kobo)}</td><td>{money(price.wholesale_kobo)}</td><td>{money(price.retail_kobo - price.wholesale_kobo)}</td><td>{price.is_active ? 'Active' : 'Inactive'}</td><td>{price.is_active && <button type="button" className="font-bold text-rose-700 underline" onClick={() => void deactivate(price.id)}>Deactivate</button>}</td></tr>)}</tbody></table>{prices.length === 0 && <p className="py-3 text-sm text-slate-500">No prices configured.</p>}</div><p className="mt-2 text-xs text-slate-500">Estimated differences are not actual gross margin and exclude taxes, payment fees and operating costs.</p></section>}
    <section className={box}><h2 className="text-xl font-extrabold">SMS account reviews</h2><p className="mt-1 text-sm text-slate-500">Review identity and legitimate use through a trusted channel before approving. WMPC password registration does not verify email ownership. A reviewer cannot approve their own account. The review reference is retained in the audit log.</p><label htmlFor="account-evidence" className={`${label} mt-4`}>Identity / use-case review reference</label><input id="account-evidence" className={field} value={accountEvidence} onChange={(event) => setAccountEvidence(event.target.value)} placeholder="Verified review reference or reason" /><div className="mt-3 divide-y divide-slate-100">{accounts.map((account) => <div key={account.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"><span><strong>Customer {account.user_id}</strong><span className="block text-xs text-slate-500">{account.status}</span></span><span className="flex flex-wrap gap-2"><button type="button" className={secondary} onClick={() => void reviewAccount(account.id, 'APPROVED')}>Approve</button><button type="button" className={secondary} onClick={() => void reviewAccount(account.id, 'REJECTED')}>Reject</button><button type="button" className={secondary} onClick={() => void reviewAccount(account.id, 'SUSPENDED')}>Suspend</button></span></div>)}{accounts.length === 0 && <p className="py-3 text-sm text-slate-500">No SMS account requests.</p>}</div></section>
    <section className={box}><h2 className="text-xl font-extrabold">Sender ID reviews</h2><p className="mt-1 text-sm text-slate-500">Approve only after the provider and relevant networks have approved the customer’s sender ID. A reviewer cannot approve their own sender. The evidence reference is retained in the audit log.</p><label htmlFor="sender-evidence" className={`${label} mt-4`}>Review evidence / reason</label><input id="sender-evidence" className={field} value={senderEvidence} onChange={(event) => setSenderEvidence(event.target.value)} placeholder="Provider approval reference or rejection reason" /><div className="mt-3 divide-y divide-slate-100">{senders.map((sender) => <div key={sender.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"><span><strong>{sender.name}</strong> · Customer {sender.user_id}<span className="block text-xs text-slate-500">{sender.status}</span></span><span className="flex gap-2"><button type="button" className={secondary} onClick={() => void review(sender.id, 'APPROVED')}>Approve</button><button type="button" className={secondary} onClick={() => void review(sender.id, 'REJECTED')}>Reject</button></span></div>)}{senders.length === 0 && <p className="py-3 text-sm text-slate-500">No sender requests.</p>}</div></section>
    <section className={box}><h2 className="text-xl font-extrabold">Messages needing reconciliation</h2><p className="mt-1 text-sm text-slate-500">Unknown messages must not be resent blindly. Failed does not establish whether the provider charged; verify before issuing a refund. Refunded messages later accepted or delivered need renewed financial review.</p><div className="mt-4 overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead className="text-xs uppercase text-slate-500"><tr><th className="py-2">Message</th><th>Customer / campaign</th><th>Recipient</th><th>Status</th><th>Provider request</th></tr></thead><tbody className="divide-y divide-slate-100">{issues.map((issue) => <tr key={issue.id}><td className="py-3">#{issue.id}</td><td>{issue.user_id} / {issue.campaign_id}</td><td>{issue.recipient}</td><td>{issue.status}{issue.refunded_at ? ' · refunded' : ''}</td><td>{issue.provider_request_id ?? 'Unknown'}</td></tr>)}</tbody></table>{issues.length === 0 && <p className="py-3 text-sm text-slate-500">No unresolved messages.</p>}</div>
      {superAdmin && <form onSubmit={refund} className="mt-5 grid gap-3 border-t border-slate-100 pt-5 sm:grid-cols-2"><div><label htmlFor="refund-id" className={label}>Message ID</label><input id="refund-id" className={field} type="number" min="1" step="1" value={refundId} onChange={(event) => setRefundId(event.target.value)} required /></div><div><label htmlFor="refund-evidence" className={label}>Provider non-billing evidence</label><input id="refund-evidence" className={field} minLength={20} value={refundEvidence} onChange={(event) => setRefundEvidence(event.target.value)} required /></div><label className="flex items-start gap-2 text-sm sm:col-span-2"><input className="mt-1" type="checkbox" checked={refundConfirmed} onChange={(event) => setRefundConfirmed(event.target.checked)} /><span>I verified with the provider that this message was not billed.</span></label><div className="sm:col-span-2"><button className={button} disabled={busy || !refundConfirmed} type="submit">Issue verified refund</button></div></form>}
    </section>
  </div>;
}
