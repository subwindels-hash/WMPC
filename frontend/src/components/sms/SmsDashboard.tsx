'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import axios from 'axios';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import toast from 'react-hot-toast';
import api from '@/lib/api';
import { parseSmsContactCsv } from '@/lib/smsCsv';

type MessageType = 'TRANSACTIONAL' | 'PROMOTIONAL' | 'OTP';
interface Wallet { availableBalance: number; currency: string; isFrozen: boolean }
interface Sender { id: number; name: string; status: string }
interface Contact { id: number; phone: string; display_name: string | null; consent_at: string | null; opted_out_at: string | null }
interface Quote { recipientCount: number; duplicatesRemoved: number; encoding: string; characterUnits: number; segmentsPerRecipient: number; billableSegments: number; pricePerSegmentKobo: number; estimatedTotalKobo: number; missingPromotionalConsent: number; restrictions: string[] }
interface CampaignPayload { senderId: number; body: string; recipients: string[]; messageType: MessageType; scheduledAt?: string }
interface PendingSubmission { storageKey: string; key: string }
interface Campaign { id: number; message_type: string; recipient_count: number; billable_segments: number; total_kobo: number; created_at: string; sender: { name: string }; statuses: Record<string, number>; refundedCount: number }
interface CampaignDetail { id: number; body: string; sender: string; messages: Array<{ id: number; recipient: string; status: string; retail_kobo: number; refunded_at: string | null }> }
interface Transaction { id: number; type: string; amount: string; description: string; created_at: string }

const panel = 'rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6';
const label = 'mb-1.5 block text-sm font-semibold text-slate-700';
const field = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100';
const button = 'inline-flex items-center justify-center rounded-lg bg-indigo-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-indigo-800 disabled:cursor-not-allowed disabled:opacity-50';
const secondary = 'inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50';
const money = (kobo: number) => `₦${(kobo / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
function walletMoney(wallet: Wallet): string {
  // The platform's default display locale (en-NG, same as the money
  // fallback + localization provider): a USD balance renders with the
  // unambiguous dollar-family marker (US$50.00), never a bare "$" that
  // could read as any dollar currency.
  try { return new Intl.NumberFormat('en-NG', { style: 'currency', currency: wallet.currency }).format(wallet.availableBalance); }
  catch { return `${wallet.currency} ${wallet.availableBalance.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`; }
}
const date = (value: string) => new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
function errorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) return error.response?.data?.error?.message ?? 'The SMS service could not be reached.';
  return error instanceof Error ? error.message : 'Something went wrong.';
}
function parseRecipients(input: string): string[] { return input.split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean); }

// Match the server's recipient normalization for recovery even if the same
// recipient list is pasted in a different order or format after a timeout.
function canonicalCampaign(input: CampaignPayload) {
  const recipients = input.recipients.map((value) => {
    const clean = value.trim().replace(/[\s().-]/g, '');
    const match = /^(?:\+234|234|0)([789]\d{9})$/.exec(clean);
    return match ? `+234${match[1]}` : clean;
  });
  return { senderId: input.senderId, body: input.body, recipients: [...new Set(recipients)].sort(),
    messageType: input.messageType, scheduledAt: input.scheduledAt ?? null };
}
async function digest(input: string): Promise<string> {
  if (!globalThis.crypto?.subtle || !globalThis.crypto.randomUUID) throw new Error('A secure browser connection is required to reserve SMS campaigns.');
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');
}
const isKey = (value: string) => /^[A-Za-z0-9._:-]{8,128}$/.test(value);


export default function SmsDashboard() {
  const userId = useSelector((state: RootState) => state.auth.user?.id);
  const [accountStatus, setAccountStatus] = useState<string | null>(null);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [senders, setSenders] = useState<Sender[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [detail, setDetail] = useState<CampaignDetail | null>(null);
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(true);
  const [senderId, setSenderId] = useState('');
  const [senderName, setSenderName] = useState('');
  const [recipients, setRecipients] = useState('');
  const [body, setBody] = useState('');
  const [messageType, setMessageType] = useState<MessageType>('TRANSACTIONAL');
  const [scheduledAt, setScheduledAt] = useState('');
  const [quote, setQuote] = useState<Quote | null>(null);
  const [busy, setBusy] = useState(false);
  const [consentConfirmed, setConsentConfirmed] = useState(false);
  const [contactPhone, setContactPhone] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactSource, setContactSource] = useState('');
  const [csvName, setCsvName] = useState('');
  const [csvText, setCsvText] = useState('');
  const [csvConsent, setCsvConsent] = useState(false);
  const [importing, setImporting] = useState(false);
  const [pending, setPending] = useState<PendingSubmission[]>([]);
  const [recoveryInfo, setRecoveryInfo] = useState('');
  const key = useRef('');
  const fingerprint = useRef('');
  const quotedPayload = useRef<CampaignPayload | null>(null);
  const revision = useRef(0);
  const quotedRevision = useRef(-1);
  const inFlight = useRef(false);
  const userRef = useRef(userId);
  userRef.current = userId;
  const loadVersion = useRef(0);
  const csvReadVersion = useRef(0);
  const csvInput = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const version = ++loadVersion.current;
    const paths = ['/sms/balance', '/sms/sender-ids', '/sms/contacts', '/sms/campaigns', '/sms/transactions', '/sms/account'];
    const results = await Promise.allSettled(paths.map((path) => api.get(path)));
    if (version !== loadVersion.current || userRef.current !== userId) return;
    if (results[0].status === 'fulfilled') setWallet(results[0].value.data.data);
    if (results[1].status === 'fulfilled') setSenders(results[1].value.data.data);
    if (results[2].status === 'fulfilled') setContacts(results[2].value.data.data);
    if (results[3].status === 'fulfilled') setCampaigns(results[3].value.data.data);
    if (results[4].status === 'fulfilled') setTransactions(results[4].value.data.data);
    if (results[5].status === 'fulfilled') setAccountStatus(results[5].value.data.data.status);
    const failed = results.find((result) => result.status === 'rejected');
    setLoadError(failed?.status === 'rejected' ? errorMessage(failed.reason) : '');
    setLoading(false);
  }, [userId]);
  useEffect(() => {
    setWallet(null); setSenders([]); setContacts([]); setCampaigns([]); setTransactions([]); setDetail(null);
    setAccountStatus(null); setLoadError(''); setLoading(true);
    revision.current += 1; key.current = ''; fingerprint.current = ''; quotedPayload.current = null;
    setQuote(null); setBody(''); setRecipients(''); setSenderId(''); setConsentConfirmed(false);
    void load();
    return () => { loadVersion.current += 1; };
  }, [load]);

  const refreshPending = useCallback(() => {
    if (!userId) { setPending([]); return; }
    try {
      const prefix = `wmpc-sms-pending:${userId}:`;
      const items: PendingSubmission[] = [];
      for (let i = 0; i < localStorage.length; i += 1) {
        const storageKey = localStorage.key(i);
        if (!storageKey?.startsWith(prefix)) continue;
        const value = localStorage.getItem(storageKey);
        if (value && isKey(value)) items.push({ storageKey, key: value });
      }
      setPending(items.sort((a, b) => a.storageKey.localeCompare(b.storageKey)));
    } catch { setPending([]); }
  }, [userId]);
  useEffect(() => { setRecoveryInfo(''); refreshPending(); }, [refreshPending]);

  function invalidateEstimate() {
    revision.current += 1;
    setQuote(null); setConsentConfirmed(false);
    key.current = ''; fingerprint.current = ''; quotedPayload.current = null; quotedRevision.current = -1;
  }

  function payload(): CampaignPayload {
    const when = scheduledAt ? new Date(scheduledAt) : null;
    if (when && !Number.isFinite(when.getTime())) throw new Error('Enter a valid scheduled date and time.');
    return { senderId: Number(senderId), body, recipients: parseRecipients(recipients), messageType,
      ...(when ? { scheduledAt: when.toISOString() } : {}) };
  }
  async function estimate(event: React.FormEvent) {
    event.preventDefault();
    if (inFlight.current) return;
    inFlight.current = true; setBusy(true);
    const requestRevision = revision.current;
    const requestUser = userId;
    try {
      if (!requestUser) throw new Error('Your session is not ready. Sign in again before sending.');
      const request = payload();
      const response = await api.post('/sms/quote', request);
      // Persist only a fingerprint and idempotency key, never the message or
      // recipient list. Recognize fingerprints from the earlier UI as well.
      const [hash, legacyHash] = await Promise.all([
        digest(JSON.stringify(canonicalCampaign(request))), digest(JSON.stringify(request)),
      ]);
      if (revision.current !== requestRevision || userRef.current !== requestUser) return;
      const storageKey = `wmpc-sms-pending:${requestUser}:${hash}`;
      const legacyStorageKey = `wmpc-sms-pending:${requestUser}:${legacyHash}`;
      const canonicalKey = localStorage.getItem(storageKey);
      const legacyKey = localStorage.getItem(legacyStorageKey);
      const existing = canonicalKey ?? legacyKey;
      if (existing !== null && !isKey(existing)) throw new Error('A saved pending SMS key is invalid. Contact support before retrying.');
      fingerprint.current = canonicalKey !== null ? storageKey : legacyKey !== null ? legacyStorageKey : storageKey;
      key.current = existing ?? crypto.randomUUID();
      quotedPayload.current = request; quotedRevision.current = requestRevision;
      setQuote(response.data.data);
    } catch (error) { if (revision.current === requestRevision) { setQuote(null); toast.error(errorMessage(error)); } }
    finally { inFlight.current = false; setBusy(false); }
  }
  async function submit() {
    const request = quotedPayload.current;
    const submissionKey = key.current;
    const storageKey = fingerprint.current;
    const requestRevision = quotedRevision.current;
    const requestUser = userId;
    if (inFlight.current || !quote || !request || !submissionKey || !storageKey || !requestUser ||
        requestRevision !== revision.current || (request.messageType === 'PROMOTIONAL' && !consentConfirmed)) return;
    const retrying = pending.some((item) => item.storageKey === storageKey);
    const prompt = retrying
      ? `Recover or retry this pending campaign with the same key. If already reserved, no additional debit will be made; otherwise reserve ${money(quote.estimatedTotalKobo)} for ${quote.recipientCount} recipient(s). Provider acceptance is not delivery.`
      : `Reserve ${money(quote.estimatedTotalKobo)} from your WMPC wallet for ${quote.recipientCount} recipient(s)? Provider acceptance is not delivery.`;
    if (!window.confirm(prompt)) return;
    inFlight.current = true; setBusy(true);
    try {
      // Fail closed if this browser cannot persist the key before the request.
      // Otherwise a lost response and page reload could create a second debit.
      let storedKey: string | null;
      try { storedKey = localStorage.getItem(storageKey); }
      catch { throw new Error('Browser storage is unavailable. No SMS campaign was submitted.'); }
      if (storedKey !== null && storedKey !== submissionKey) {
        refreshPending();
        throw new Error('A pending SMS key changed in another tab. Check pending submissions before retrying.');
      }
      try { localStorage.setItem(storageKey, submissionKey); }
      catch { throw new Error('Browser storage is unavailable. No SMS campaign was submitted.'); }
      refreshPending();
      const response = await api.post('/sms/campaigns', { ...request, expectedTotalKobo: quote.estimatedTotalKobo }, { headers: { 'Idempotency-Key': submissionKey } });
      if (userRef.current !== requestUser) return;
      const recoveredTotal = response.data.data.totalKobo;
      toast.success(response.data.data.replayed
        ? `Existing campaign recovered${typeof recoveredTotal === 'number' ? ` (${money(recoveredTotal)} originally reserved)` : ''}.`
        : 'Campaign reserved and queued. Delivery is not yet confirmed.');
      try { localStorage.removeItem(storageKey); } catch { /* A saved key is safe to recover again. */ }
      refreshPending();
      // Do not erase a different campaign typed while this request was in flight.
      if (revision.current === requestRevision) {
        invalidateEstimate(); setBody(''); setRecipients('');
      }
      await load();
    } catch (error) {
      if (userRef.current === requestUser) toast.error(errorMessage(error));
    } finally { inFlight.current = false; setBusy(false); }
  }
  async function recover(item: PendingSubmission) {
    if (inFlight.current || !userId) return;
    const requestUser = userId;
    inFlight.current = true; setBusy(true); setRecoveryInfo('');
    try {
      const response = await api.get('/sms/campaigns/lookup', { headers: { 'Idempotency-Key': item.key } });
      if (userRef.current !== requestUser) return;
      if (!response.data.data.found) {
        setRecoveryInfo('No reservation found yet. The earlier request could still arrive; retry the same campaign using its existing key or contact support. Do not create a new submission for it.');
        return;
      }
      try { localStorage.removeItem(item.storageKey); } catch { /* Safe to check the same key again. */ }
      refreshPending();
      setRecoveryInfo(`Campaign #${response.data.data.id} was found. Review its current status below.`);
      await load();
      await openCampaign(response.data.data.id);
    } catch (error) { if (userRef.current === requestUser) toast.error(errorMessage(error)); }
    finally { inFlight.current = false; setBusy(false); }
  }
  async function requestAccess() {
    try { await api.post('/sms/account'); toast.success('SMS access request recorded for review.'); await load(); }
    catch (error) { toast.error(errorMessage(error)); }
  }
  async function requestSender(event: React.FormEvent) {
    event.preventDefault();
    try { await api.post('/sms/sender-ids', { name: senderName }); setSenderName(''); toast.success('Sender ID submitted for review.'); await load(); }
    catch (error) { toast.error(errorMessage(error)); }
  }
  async function addContact(event: React.FormEvent) {
    event.preventDefault();
    try {
      await api.post('/sms/contacts', { contacts: [{ phone: contactPhone, ...(contactName ? { name: contactName } : {}), ...(contactSource ? { consentSource: contactSource } : {}) }] });
      setContactPhone(''); setContactName(''); setContactSource(''); toast.success('Contact saved.'); await load();
    } catch (error) { toast.error(errorMessage(error)); }
  }
  async function selectCsv(event: React.ChangeEvent<HTMLInputElement>) {
    const version = ++csvReadVersion.current;
    const input = event.currentTarget;
    const file = input.files?.[0];
    setCsvName(''); setCsvText(''); setCsvConsent(false);
    if (!file) return;
    if (file.size > 256000) { input.value = ''; toast.error('CSV must be smaller than 256 KB.'); return; }
    try {
      const text = await file.text();
      if (version !== csvReadVersion.current) return;
      setCsvName(file.name); setCsvText(text);
    } catch { if (version === csvReadVersion.current) { input.value = ''; toast.error('The CSV file could not be read.'); } }
  }
  async function importContacts() {
    if (importing) return;
    const version = csvReadVersion.current;
    setImporting(true);
    try {
      const parsed = parseSmsContactCsv(csvText);
      if (parsed.some((contact) => contact.consentSource) && !csvConsent) throw new Error('Confirm that the consent sources in the file are accurate.');
      await api.post('/sms/contacts', { contacts: parsed });
      if (version === csvReadVersion.current) {
        setCsvText(''); setCsvName(''); setCsvConsent(false);
        if (csvInput.current) csvInput.current.value = '';
      }
      toast.success(`${parsed.length} contacts imported.`); await load();
    } catch (error) { toast.error(errorMessage(error)); }
    finally { setImporting(false); }
  }
  async function optOut(phone: string) {
    if (!window.confirm(`Record a promotional opt-out for ${phone}? It cannot be undone through an import.`)) return;
    try { await api.post('/sms/contacts/opt-out', { phone }); toast.success('Opt-out recorded.'); await load(); }
    catch (error) { toast.error(errorMessage(error)); }
  }
  async function openCampaign(id: number) {
    try { setDetail((await api.get(`/sms/campaigns/${id}`)).data.data); }
    catch (error) { toast.error(errorMessage(error)); }
  }
  async function cancel(id: number) {
    if (!window.confirm('Cancel only messages that have not yet been claimed for submission? Those messages will be refunded.')) return;
    try { const response = await api.post(`/sms/campaigns/${id}/cancel`); toast.success(`${response.data.data.cancelled} queued message(s) cancelled.`); await load(); await openCampaign(id); }
    catch (error) { toast.error(errorMessage(error)); }
  }

  return <div className="mx-auto max-w-7xl space-y-6 text-slate-900">
    <div className="overflow-hidden rounded-2xl bg-slate-950 p-6 text-white sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div><p className="text-xs font-bold uppercase tracking-[0.18em] text-indigo-300">WMPC communications</p>
          <h1 className="mt-2 text-3xl font-black tracking-tight">Bulk SMS workspace</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300">Send consent-based messages, review costs before reserving funds, and track each recipient without exposing your provider credentials.</p></div>
        <Link href="/developer/sms" className="rounded-lg border border-slate-600 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800">Developer guide ↗</Link>
      </div>
    </div>
    {loadError && <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">{loadError} <button onClick={() => void load()} className="ml-2 font-bold underline">Retry</button></div>}
    {(pending.length > 0 || recoveryInfo) && <section className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950" aria-label="Pending SMS submissions">
      {pending.length > 0 && <><p className="font-bold">A previous SMS submission may need recovery.</p><p className="mt-1">Check its status before starting another campaign. No message content or recipients are stored in this browser.</p>
        <div className="mt-3 flex flex-wrap gap-2">{pending.map((item, index) => <button key={item.storageKey} type="button" className={secondary} disabled={busy} onClick={() => void recover(item)}>Check pending submission {index + 1}</button>)}</div></>}
      {recoveryInfo && <p role="status" className="mt-3">{recoveryInfo}</p>}
    </section>}
    <section className={panel}><div className="flex flex-wrap items-center justify-between gap-4"><div><h2 className="text-lg font-extrabold">SMS access</h2><p className="mt-1 text-sm text-slate-600">Status: <strong>{accountStatus?.replace('_', ' ') ?? 'Loading…'}</strong>. Operators must review your account and legitimate use before you can reserve campaigns.</p></div>{accountStatus === 'NOT_REQUESTED' && <button type="button" className={button} onClick={() => void requestAccess()}>Request SMS access</button>}</div>{accountStatus === 'SUSPENDED' || accountStatus === 'REJECTED' ? <p className="mt-2 text-sm text-slate-600">Contact WMPC support about this review.</p> : null}</section>
    <div className="grid gap-4 md:grid-cols-3">
      <div className={panel}><p className="text-sm text-slate-500">Available WMPC wallet</p><p className="mt-2 text-2xl font-black">{wallet ? walletMoney(wallet) : loading ? 'Loading…' : '—'}</p><p className="mt-1 text-xs text-slate-500">{wallet?.isFrozen ? 'Wallet is frozen.' : wallet && wallet.currency !== 'NGN' ? 'SMS reservations require an NGN wallet.' : 'SMS reservations use your existing NGN wallet.'}</p><Link href="/wallet" className="mt-4 inline-block text-sm font-bold text-indigo-700">Fund wallet →</Link></div>
      <div className={panel}><p className="text-sm text-slate-500">Approved sender IDs</p><p className="mt-2 text-2xl font-black">{senders.filter((sender) => sender.status === 'APPROVED').length}</p><p className="mt-1 text-xs text-slate-500">A sender must be approved before submission.</p></div>
      <div className={panel}><p className="text-sm text-slate-500">Recent campaigns</p><p className="mt-2 text-2xl font-black">{campaigns.length}</p><p className="mt-1 text-xs text-slate-500">The latest 50 campaigns are shown below.</p></div>
    </div>
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(300px,0.85fr)]">
      <section className={panel} aria-labelledby="compose-heading">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 id="compose-heading" className="text-xl font-extrabold">Compose a campaign</h2><p className="mt-1 text-sm text-slate-500">One or many Nigerian mobile numbers; duplicates are removed.</p></div><span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">Preview before sending</span></div>
        <form onSubmit={estimate} className="mt-5 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2"><div><label className={label} htmlFor="sms-sender">Approved sender ID</label><select id="sms-sender" className={field} value={senderId} onChange={(event) => { invalidateEstimate(); setSenderId(event.target.value); }} required><option value="">Choose a sender</option>{senders.filter((sender) => sender.status === 'APPROVED').map((sender) => <option key={sender.id} value={sender.id}>{sender.name}</option>)}</select></div>
            <div><label className={label} htmlFor="sms-type">Message type</label><select id="sms-type" className={field} value={messageType} onChange={(event) => { invalidateEstimate(); setMessageType(event.target.value as MessageType); }}><option value="TRANSACTIONAL">Transactional</option><option value="PROMOTIONAL">Promotional</option><option value="OTP">OTP</option></select></div></div>
          <div><label className={label} htmlFor="sms-recipients">Recipients</label><textarea id="sms-recipients" className={field} rows={4} value={recipients} onChange={(event) => { invalidateEstimate(); setRecipients(event.target.value); }} placeholder="08012345678, +2349012345678" required /><p className="mt-1 text-xs text-slate-500">Separate numbers with commas or new lines. Maximum 500 per campaign.</p></div>
          <div><label className={label} htmlFor="sms-body">Message</label><textarea id="sms-body" className={field} rows={5} maxLength={1600} value={body} onChange={(event) => { invalidateEstimate(); setBody(event.target.value); }} placeholder="Write your message" required /><p className="mt-1 text-xs text-slate-500">{body.length} / 1,600 UTF-16 units. The server calculates GSM-7 or Unicode segments in the estimate.</p></div>
          <div><label className={label} htmlFor="sms-schedule">Schedule (optional, your local time)</label><input id="sms-schedule" className={field} type="datetime-local" value={scheduledAt} onChange={(event) => { invalidateEstimate(); setScheduledAt(event.target.value); }} /><p className="mt-1 text-xs text-slate-500">Promotional sends are held until 08:00–20:00 WAT.</p></div>
          {messageType === 'PROMOTIONAL' && <label className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900"><input className="mt-1" type="checkbox" checked={consentConfirmed} onChange={(event) => setConsentConfirmed(event.target.checked)} /><span>I confirm that every recipient consented to this promotional message. Record each recipient’s consent below; opt-outs are never re-subscribed by CSV import.</span></label>}
          <button className={secondary} type="submit" disabled={busy}>Calculate estimate</button>
        </form>
        {quote && <div className="mt-5 rounded-xl border border-indigo-200 bg-indigo-50 p-4" aria-live="polite"><div className="flex flex-wrap items-start justify-between gap-4"><div><h3 className="font-extrabold text-indigo-950">Campaign estimate</h3><p className="mt-1 text-sm text-indigo-900">{quote.recipientCount} recipients · {quote.segmentsPerRecipient} segment(s) each · {quote.billableSegments} total segments</p><p className="mt-1 text-xs text-indigo-800">{quote.encoding} · {quote.characterUnits} encoding units · {quote.duplicatesRemoved} duplicates removed</p></div><div className="text-right"><p className="text-xs text-indigo-700">Wallet reservation</p><p className="text-2xl font-black text-indigo-950">{money(quote.estimatedTotalKobo)}</p></div></div>
          {quote.missingPromotionalConsent > 0 && <p role="alert" className="mt-3 text-sm font-bold text-rose-800">Consent missing for {quote.missingPromotionalConsent} recipient(s). Record consent before sending.</p>}
          {pending.some((item) => item.storageKey === fingerprint.current) && <p className="mt-3 text-sm font-semibold text-amber-900">A matching submission is pending. Check its status first; an existing reservation may have a different original total.</p>}
          <ul className="mt-3 space-y-1 text-xs text-indigo-900">{quote.restrictions.map((restriction) => <li key={restriction}>• {restriction}</li>)}</ul>
          <button type="button" className={`${button} mt-4`} onClick={() => void submit()} disabled={busy || quote.missingPromotionalConsent > 0 || Boolean(wallet?.isFrozen) || Boolean(wallet && wallet.currency !== 'NGN') || (messageType === 'PROMOTIONAL' && !consentConfirmed)}>Reserve and queue campaign</button>
        </div>}
      </section>
      <div className="space-y-6">
        <section className={panel}><h2 className="text-lg font-extrabold">Sender IDs</h2><p className="mt-1 text-sm text-slate-500">Request a brand name of up to 11 characters. Approval depends on provider and network verification.</p>
          <form onSubmit={requestSender} className="mt-4 flex gap-2"><label htmlFor="sms-sender-request" className="sr-only">Sender ID</label><input id="sms-sender-request" className={field} maxLength={11} value={senderName} onChange={(event) => setSenderName(event.target.value)} placeholder="Brand name" required /><button className={secondary} type="submit">Request</button></form>
          <ul className="mt-4 divide-y divide-slate-100 text-sm">{senders.map((sender) => <li key={sender.id} className="flex justify-between py-2"><span className="font-semibold">{sender.name}</span><span className="text-xs font-bold text-slate-500">{sender.status}</span></li>)}{senders.length === 0 && <li className="py-2 text-slate-500">No sender IDs requested yet.</li>}</ul>
        </section>
        <section className={panel}><h2 className="text-lg font-extrabold">Contacts & consent</h2><p className="mt-1 text-sm text-slate-500">Promotional SMS requires recorded opt-in for every recipient. Do not send spam, phishing, or unauthorized messages.</p>
          <form onSubmit={addContact} className="mt-4 space-y-2"><label className="sr-only" htmlFor="contact-phone">Phone number</label><input id="contact-phone" className={field} value={contactPhone} onChange={(event) => setContactPhone(event.target.value)} placeholder="Phone number" required /><label className="sr-only" htmlFor="contact-name">Contact name</label><input id="contact-name" className={field} value={contactName} onChange={(event) => setContactName(event.target.value)} placeholder="Name (optional)" /><label className="sr-only" htmlFor="contact-consent">Consent evidence</label><input id="contact-consent" className={field} value={contactSource} onChange={(event) => setContactSource(event.target.value)} placeholder="Consent source and date (optional)" /><button className={secondary} type="submit">Save contact</button></form>
          <div className="mt-5 border-t border-slate-100 pt-4"><label className={label} htmlFor="sms-csv">Import CSV</label><input id="sms-csv" ref={csvInput} className="block w-full text-sm text-slate-600" type="file" accept=".csv,text/csv" onChange={(event) => void selectCsv(event)} /><p className="mt-1 text-xs text-slate-500">Headers: phone, name, consent_source. Up to 500 contacts.</p>
            {csvText && <div className="mt-3 space-y-2"><p className="text-xs font-semibold text-slate-700">Selected: {csvName}</p><label className="flex items-start gap-2 text-xs text-slate-600"><input type="checkbox" checked={csvConsent} onChange={(event) => setCsvConsent(event.target.checked)} /><span>I confirm any consent sources in this file are accurate.</span></label><button className={secondary} type="button" disabled={importing} onClick={() => void importContacts()}>Import contacts</button></div>}</div>
          <ul className="mt-4 max-h-56 divide-y divide-slate-100 overflow-auto text-sm">{contacts.map((contact) => <li key={contact.id} className="flex flex-wrap items-center justify-between gap-2 py-2"><span><strong>{contact.display_name || contact.phone}</strong><span className="block text-xs text-slate-500">{contact.phone} · {contact.opted_out_at ? 'Opted out' : contact.consent_at ? 'Consent recorded' : 'No consent'}</span></span>{!contact.opted_out_at && <button type="button" onClick={() => void optOut(contact.phone)} className="text-xs font-bold text-rose-700 underline">Opt out</button>}</li>)}{contacts.length === 0 && <li className="py-2 text-slate-500">No contacts saved.</li>}</ul>
        </section>
      </div>
    </div>
    <section className={panel}><div className="flex items-center justify-between gap-3"><div><h2 className="text-xl font-extrabold">Campaign history</h2><p className="mt-1 text-sm text-slate-500">Queued, accepted, sent, delivered, failed, rejected and unknown are distinct states.</p></div><button className={secondary} onClick={() => void load()} type="button">Refresh</button></div>
      <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead className="text-xs uppercase tracking-wide text-slate-500"><tr><th className="py-2">Campaign</th><th>Recipients / segments</th><th>Reserved</th><th>Statuses</th><th><span className="sr-only">Details</span></th></tr></thead><tbody className="divide-y divide-slate-100">{campaigns.map((campaign) => <tr key={campaign.id}><td className="py-3"><strong>#{campaign.id} · {campaign.sender.name}</strong><span className="block text-xs text-slate-500">{date(campaign.created_at)}</span></td><td>{campaign.recipient_count} / {campaign.billable_segments}</td><td>{money(campaign.total_kobo)}</td><td className="text-xs">{Object.entries(campaign.statuses).map(([status, count]) => `${status}: ${count}`).join(' · ')}</td><td><button type="button" className="font-bold text-indigo-700 underline" onClick={() => void openCampaign(campaign.id)}>View</button></td></tr>)}</tbody></table>{campaigns.length === 0 && <p className="py-4 text-sm text-slate-500">No campaigns yet.</p>}</div>
      {detail && <div className="mt-5 rounded-xl border border-slate-200 p-4"><div className="flex flex-wrap items-center justify-between gap-3"><h3 className="font-extrabold">Campaign #{detail.id} · {detail.sender}</h3><div className="flex gap-2"><button type="button" className={secondary} onClick={() => void cancel(detail.id)}>Cancel unsent</button><button type="button" className={secondary} onClick={() => setDetail(null)}>Close</button></div></div><p className="mt-3 whitespace-pre-wrap text-sm text-slate-700">{detail.body}</p><ul className="mt-3 max-h-56 divide-y overflow-auto text-sm">{detail.messages.map((message) => <li key={message.id} className="flex justify-between gap-4 py-2"><span>{message.recipient}</span><span className="font-semibold">{message.status}{message.refunded_at ? ' · refunded' : ''}</span></li>)}</ul></div>}
    </section>
    <section className={panel}><h2 className="text-xl font-extrabold">SMS wallet transactions</h2><p className="mt-1 text-sm text-slate-500">Reservations and refunds are recorded in the existing wallet ledger. Pending or unknown outcomes are not automatically refunded.</p><ul className="mt-3 divide-y divide-slate-100 text-sm">{transactions.map((transaction) => <li key={transaction.id} className="flex flex-wrap justify-between gap-3 py-3"><span>{transaction.description}<span className="block text-xs text-slate-500">{date(transaction.created_at)}</span></span><strong>{transaction.type === 'CREDIT' ? '+' : '−'}{money(Number(transaction.amount) * 100)}</strong></li>)}{transactions.length === 0 && <li className="py-3 text-slate-500">No SMS transactions yet.</li>}</ul><Link href="/wallet" className="mt-3 inline-block text-sm font-bold text-indigo-700">All wallet activity →</Link></section>
  </div>;
}
