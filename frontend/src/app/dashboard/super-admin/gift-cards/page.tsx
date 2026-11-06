'use client';

import { useEffect, useState, FormEvent } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Loading from '@/components/ui/Loading';
import api from '@/lib/api';
import toast from 'react-hot-toast';

// ============================================================
// WMPC — Super Admin Gift Card Console (STEP 8 / Part XXII)
// Generation, bulk creation, redemption monitoring, delivery
// queue and fraud checks — backed by /api/v1/gift-cards/admin/*.
// ============================================================

interface Summary {
  cardsByStatus: Record<string, number>;
  totalCards: number;
  issuedValue: number;
  redeemedValue: number;
  outstandingBalance: number;
  redemptionCount: number;
  redemptionRatePct: number;
  queuedDistributions: number;
  batchCount: number;
}

interface Template { id: number; name: string; slug: string; currency: string; denominations: number[] | null; }
interface Batch { id: number; batch_number: string; quantity: number; status: string; created_at: string; }
interface GiftCardRow { id: number; code: string; amount: number; status: string; recipient_email: string | null; created_at: string; }
interface Redemption { id: number; card_id: number; order_id: number | null; amount: number; balance_after: number; status: string; created_at: string; }
interface Distribution { id: number; card_id: number; channel: string; recipient: string | null; status: string; sent_at: string | null; created_at: string; }
interface SecurityCheck { id: number; card_id: number; check_type: string; risk_score: number; action: string; created_at: string; }
interface Transfer { id: number; card_id: number; from_user_id: number; to_user_id: number; message: string | null; status: string; created_at: string; }
interface Attempt { id: number; card_id: number; user_id: number | null; success: boolean; failure_reason: string | null; created_at: string; }
interface WalletRedemption { id: number; card_id: number; user_id: number; amount: number; currency: string; status: string; reference: string; reversal_of_id: number | null; created_at: string; }
interface Issuance { id: number; program_id: number; card_id: number | null; amount: number; recipient_email: string | null; status: string; requested_by: number; created_at: string; }
interface Breakage { period: string; total_outstanding: number; expected_redemptions: number; forecast_breakage: number; card_count: number; created_at: string; }

const STATUS_STYLE: Record<string, string> = {
  ACTIVE: 'bg-green-100 text-green-800',
  UNACTIVATED: 'bg-gray-100 text-gray-700',
  REDEEMED: 'bg-blue-100 text-blue-800',
  EXPIRED: 'bg-amber-100 text-amber-800',
  REVOKED: 'bg-red-100 text-red-800',
  SUSPENDED: 'bg-red-100 text-red-800',
  READY: 'bg-green-100 text-green-800',
  GENERATING: 'bg-amber-100 text-amber-800',
  QUEUED: 'bg-amber-100 text-amber-800',
  SENT: 'bg-blue-100 text-blue-800',
  DELIVERED: 'bg-green-100 text-green-800',
  FAILED: 'bg-red-100 text-red-800',
  COMPLETED: 'bg-green-100 text-green-800',
  PARTIAL: 'bg-blue-100 text-blue-800',
  PENDING: 'bg-amber-100 text-amber-800',
  ALLOW: 'bg-green-100 text-green-800',
  FLAG: 'bg-amber-100 text-amber-800',
  BLOCK: 'bg-red-100 text-red-800',
};

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-medium ${STATUS_STYLE[status] ?? 'bg-gray-100 text-gray-700'}`}>
      {status}
    </span>
  );
}

function fmtMoney(n: number | string | null | undefined) {
  const v = Number(n ?? 0);
  return new Intl.NumberFormat(undefined, { style: 'currency', currency: 'NGN' }).format(v);
}

function GiftCardConsole() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [cards, setCards] = useState<GiftCardRow[]>([]);
  const [redemptions, setRedemptions] = useState<Redemption[]>([]);
  const [distributions, setDistributions] = useState<Distribution[]>([]);
  const [checks, setChecks] = useState<SecurityCheck[]>([]);
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [walletRedemptions, setWalletRedemptions] = useState<WalletRedemption[]>([]);
  const [reconReport, setReconReport] = useState<{ settlements_checked: number; mismatches: unknown[]; balanced: boolean } | null>(null);
  const [policy, setPolicy] = useState<{ expiration_months: number | null; allow_no_expiration: boolean } | null>(null);
  const [policyDraft, setPolicyDraft] = useState({ expirationMonths: '12', allowNone: false });
  const [issuances, setIssuances] = useState<Issuance[]>([]);
  const [issuanceForm, setIssuanceForm] = useState({ program_id: '', amount: '', recipient_email: '' });
  const [breakage, setBreakage] = useState<Breakage | null>(null);
  const [loading, setLoading] = useState(true);
  const [cardsFilter, setCardsFilter] = useState('');
  const [cardSearch, setCardSearch] = useState('');

  // generation form
  const [tpl, setTpl] = useState({ name: '', slug: '', denominations: '', currency: 'NGN' });
  const [bulk, setBulk] = useState({ templateId: '', quantity: '10', denominations: '1000' });

  async function load() {
    setLoading(true);
    try {
      const [s, t, b, c, r, d, sc, tr, at, wr, pol] = await Promise.all([
        api.get('/gift-cards/admin/summary'),
        api.get('/gift-cards/admin/templates'),
        api.get('/gift-cards/admin/batches'),
        api.get('/gift-cards/admin/cards'),
        api.get('/gift-cards/admin/redemptions'),
        api.get('/gift-cards/admin/distributions'),
        api.get('/gift-cards/admin/security-checks'),
        api.get('/gift-cards/admin/transfers'),
        api.get('/gift-cards/admin/attempts'),
        api.get('/gift-cards/admin/wallet-redemptions'),
        api.get('/gift-cards/admin/policy'),
      ]);
      // Normalize every feed to its expected shape: arrays for lists, an
      // object for the summary/policy. A degraded payload must empty the
      // panel, never crash the console (Object.entries of undefined did).
      const asList = (v: unknown) => (Array.isArray(v) ? v : []);
      const summaryPayload = s.data?.data;
      setSummary(summaryPayload && typeof summaryPayload === 'object' && !Array.isArray(summaryPayload) ? summaryPayload : null);
      setTemplates(asList(t.data?.data));
      setBatches(asList(b.data?.data));
      setCards(asList(c.data?.data));
      setRedemptions(asList(r.data?.data));
      setDistributions(asList(d.data?.data));
      setChecks(asList(sc.data?.data));
      setTransfers(asList(tr.data?.data));
      setAttempts(asList(at.data?.data));
      setWalletRedemptions(asList(wr.data?.data));
      const polData = pol.data?.data;
      if (polData && typeof polData === 'object' && !Array.isArray(polData)) {
        setPolicy({ expiration_months: polData.expiration_months, allow_no_expiration: polData.allow_no_expiration });
        setPolicyDraft({ expirationMonths: polData.expiration_months === null ? '' : String(polData.expiration_months), allowNone: Boolean(polData.allow_no_expiration) });
      }
    } catch {
      toast.error('Failed to load gift card console');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); loadIssuances(); }, []);

  async function createTemplate(e: FormEvent) {
    e.preventDefault();
    if (!tpl.name.trim() || !tpl.slug.trim()) { toast.error('Name and slug are required'); return; }
    try {
      await api.post('/gift-cards/admin/templates', {
        name: tpl.name.trim(),
        slug: tpl.slug.trim(),
        currency: tpl.currency.trim() || 'NGN',
        denominations: tpl.denominations.split(',').map((v) => Number(v.trim())).filter((v) => Number.isFinite(v) && v > 0),
      });
      toast.success('Template created');
      setTpl({ name: '', slug: '', denominations: '', currency: 'NGN' });
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || err?.response?.data?.message || 'Failed to create template');
    }
  }

  async function createBatch(e: FormEvent) {
    e.preventDefault();
    const quantity = Number(bulk.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 5000) { toast.error('Quantity must be 1–5000'); return; }
    try {
      await api.post('/gift-cards/admin/batches', {
        templateId: bulk.templateId ? Number(bulk.templateId) : undefined,
        quantity,
        denominations: bulk.denominations.split(',').map((v) => Number(v.trim())).filter((v) => Number.isFinite(v) && v > 0),
      });
      toast.success(`Batch of ${quantity} cards generated`);
      setBulk({ templateId: '', quantity: '10', denominations: '1000' });
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || err?.response?.data?.message || 'Failed to generate batch');
    }
  }

  async function processQueue() {
    try {
      const res = await api.post('/gift-cards/admin/distributions/process');
      toast.success(res.data?.message || 'Distribution queue processed');
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || err?.response?.data?.message || 'Queue processing failed');
    }
  }

  async function cardAction(cardId: number, action: 'lock' | 'unlock' | 'cancel') {
    const labels = { lock: 'Lock card?', unlock: 'Unlock card?', cancel: 'Cancel card? Outstanding balance is refunded to the owner wallet.' } as const;
    if (!window.confirm(labels[action])) return;
    try {
      await api.post(`/gift-cards/admin/cards/${cardId}/${action}`, { reason: `Admin ${action} from gift card console` });
      toast.success(`Card ${action === 'cancel' ? 'cancelled' : action + 'ed'}`);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || err?.response?.data?.message || `Failed to ${action} card`);
    }
  }

  async function reconcileWallet() {
    try {
      const res = await api.get('/gift-cards/admin/wallet-redemptions/reconcile');
      setReconReport(res.data?.data ?? null);
      toast.success(res.data?.data?.balanced ? 'Gift-card ↔ wallet ledgers balance' : 'Reconciliation found mismatches');
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Reconciliation failed');
    }
  }

  async function reverseWalletRedemption(id: number) {
    if (!window.confirm('Reverse this wallet redemption? The wallet is debited and the gift card balance is restored (compensating transaction).')) return;
    try {
      await api.post(`/gift-cards/admin/wallet-redemptions/${id}/reverse`, { reason: 'Admin reversal from gift card console' });
      toast.success('Wallet redemption reversed');
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Reversal failed');
    }
  }

  async function savePolicy() {
    const months = policyDraft.expirationMonths === '' ? null : Number(policyDraft.expirationMonths);
    if (months !== null && (!Number.isInteger(months) || months < 1 || months > 240)) {
      toast.error('Expiration months must be 1–240, or empty for no expiration');
      return;
    }
    try {
      await api.post('/gift-cards/admin/policy', {
        expiration_months: months,
        allow_no_expiration: policyDraft.allowNone,
      });
      toast.success('Gift card policy saved');
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Failed to save policy');
    }
  }

  async function loadIssuances() {
    try {
      const res = await api.get('/gift-cards/admin/corporate-issuances');
      setIssuances(res.data?.data ?? []);
    } catch { setIssuances([]); }
  }
  async function requestIssuance() {
    if (!issuanceForm.program_id || !Number(issuanceForm.amount) || Number(issuanceForm.amount) <= 0) { toast.error('Program ID and a positive amount are required'); return; }
    try {
      await api.post('/gift-cards/admin/corporate-issuances', { program_id: Number(issuanceForm.program_id), amount: Number(issuanceForm.amount), recipient_email: issuanceForm.recipient_email || undefined });
      toast.success('Corporate issuance requested');
      setIssuanceForm({ program_id: '', amount: '', recipient_email: '' });
      loadIssuances();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Issuance request failed');
    }
  }
  async function issuanceAction(id: number, action: 'approve' | 'reject') {
    try {
      await api.post(`/gift-cards/admin/corporate-issuances/${id}/${action}`, {});
      toast.success(action === 'approve' ? 'Issuance approved — card minted' : 'Issuance rejected');
      loadIssuances();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || `Failed to ${action}`);
    }
  }
  async function runBreakage() {
    try {
      const res = await api.post('/gift-cards/admin/breakage/forecast');
      setBreakage(res.data?.data ?? null);
      toast.success('Breakage forecast computed');
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Breakage forecast failed');
    }
  }
  async function resetPin(id: number) {
    try {
      const res = await api.post(`/gift-cards/admin/cards/${id}/pin/reset`, {});
      toast.success(`New PIN: ${res.data?.data?.pin} (shown once — store it securely)`);
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'PIN reset failed');
    }
  }

  async function searchCards() {
    setLoading(true);
    try {
      const res = await api.get('/gift-cards/admin/cards', { params: { search: cardSearch || undefined } });
      setCards(res.data?.data ?? []);
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Search failed');
    } finally {
      setLoading(false);
    }
  }

  const filteredCards = cardsFilter ? cards.filter((c) => c.status === cardsFilter) : cards;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Gift Card Console</h1>
          <p className="text-sm text-gray-500">Generation · bulk creation · redemption monitoring · delivery queue (Super Admin controlled)</p>
        </div>
        <Button onClick={() => load()} variant="secondary">Refresh</Button>
      </div>

      {loading && !summary ? <Loading /> : (
        <>
          {/* ---- Summary ---- */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Card className="p-4">
              <p className="text-xs text-gray-500">Total cards</p>
              <p className="text-2xl font-bold">{summary?.totalCards ?? 0}</p>
              <p className="text-[11px] text-gray-400">{summary ? Object.entries(summary.cardsByStatus ?? {}).map(([k, v]) => `${k} ${v}`).join(' · ') : ''}</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-gray-500">Outstanding balance</p>
              <p className="text-2xl font-bold">{fmtMoney(summary?.outstandingBalance)}</p>
              <p className="text-[11px] text-gray-400">issued {fmtMoney(summary?.issuedValue)} · redeemed {fmtMoney(summary?.redeemedValue)}</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-gray-500">Redemption rate</p>
              <p className="text-2xl font-bold">{summary?.redemptionRatePct ?? 0}%</p>
              <p className="text-[11px] text-gray-400">{summary?.redemptionCount ?? 0} redemptions · {summary?.batchCount ?? 0} batches</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs text-gray-500">Queued deliveries</p>
              <p className="text-2xl font-bold">{summary?.queuedDistributions ?? 0}</p>
              <Button onClick={processQueue} size="sm" className="mt-1">Process queue</Button>
            </Card>
          </div>

          {/* ---- Generation ---- */}
          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="p-4">
              <h2 className="mb-3 font-semibold">Create template</h2>
              <form onSubmit={createTemplate} className="space-y-2">
                <Input placeholder="Template name (e.g. Birthday Classic)" value={tpl.name} onChange={(e) => setTpl({ ...tpl, name: e.target.value })} />
                <Input placeholder="Slug (e.g. birthday-classic)" value={tpl.slug} onChange={(e) => setTpl({ ...tpl, slug: e.target.value })} />
                <Input placeholder="Denominations CSV (e.g. 1000,5000,10000)" value={tpl.denominations} onChange={(e) => setTpl({ ...tpl, denominations: e.target.value })} />
                <Input placeholder="Currency (NGN)" value={tpl.currency} onChange={(e) => setTpl({ ...tpl, currency: e.target.value })} />
                <Button type="submit">Save template</Button>
              </form>
              <div className="mt-4 space-y-1">
                {templates.slice(0, 6).map((t) => (
                  <div key={t.id} className="flex items-center justify-between rounded border border-gray-100 px-2 py-1 text-sm">
                    <span>{t.name} <span className="text-gray-400">· {t.currency}</span></span>
                    <span className="text-xs text-gray-400">{(t.denominations ?? []).map(String).join(', ')}</span>
                  </div>
                ))}
              </div>
            </Card>

            <Card className="p-4">
              <h2 className="mb-3 font-semibold">Bulk generation</h2>
              <form onSubmit={createBatch} className="space-y-2">
                <Input placeholder="Template ID (optional)" value={bulk.templateId} onChange={(e) => setBulk({ ...bulk, templateId: e.target.value })} />
                <Input placeholder="Quantity (1–5000)" value={bulk.quantity} onChange={(e) => setBulk({ ...bulk, quantity: e.target.value })} />
                <Input placeholder="Denominations CSV (e.g. 1000,5000)" value={bulk.denominations} onChange={(e) => setBulk({ ...bulk, denominations: e.target.value })} />
                <Button type="submit">Generate batch</Button>
              </form>
              <div className="mt-4 max-h-40 space-y-1 overflow-auto">
                {batches.map((b) => (
                  <div key={b.id} className="flex items-center justify-between rounded border border-gray-100 px-2 py-1 text-sm">
                    <span className="font-mono text-xs">{b.batch_number}</span>
                    <span>{b.quantity} cards</span>
                    <StatusBadge status={b.status} />
                  </div>
                ))}
              </div>
            </Card>
          </div>

          {/* ---- Redemption monitoring ---- */}
          <Card className="p-4">
            <h2 className="mb-3 font-semibold">Redemption monitoring</h2>
            <div className="max-h-80 overflow-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase text-gray-400">
                  <tr><th className="py-1">ID</th><th>Card</th><th>Order</th><th>Amount</th><th>Balance after</th><th>Status</th><th>When</th></tr>
                </thead>
                <tbody>
                  {redemptions.slice(0, 50).map((r) => (
                    <tr key={r.id} className="border-t border-gray-100">
                      <td className="py-1">{r.id}</td>
                      <td className="font-mono text-xs">#{r.card_id}</td>
                      <td>{r.order_id ?? '—'}</td>
                      <td>{fmtMoney(r.amount)}</td>
                      <td>{fmtMoney(r.balance_after)}</td>
                      <td><StatusBadge status={r.status} /></td>
                      <td className="text-xs text-gray-400">{new Date(r.created_at).toLocaleString()}</td>
                    </tr>
                  ))}
                  {redemptions.length === 0 && <tr><td colSpan={7} className="py-3 text-center text-gray-400">No redemptions yet</td></tr>}
                </tbody>
              </table>
            </div>
          </Card>

          {/* ---- Cards + distributions + security ---- */}
          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="p-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-semibold">Cards</h2>
                <div className="flex flex-wrap items-center gap-2">
                  <select value={cardsFilter} onChange={(e) => setCardsFilter(e.target.value)} className="rounded border border-gray-200 px-2 py-1 text-xs">
                    <option value="">All statuses</option>
                    {['UNACTIVATED', 'ACTIVE', 'REDEEMED', 'EXPIRED', 'REVOKED', 'SUSPENDED'].map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                  <div className="flex gap-1">
                    <input
                      value={cardSearch}
                      onChange={(e) => setCardSearch(e.target.value)}
                      placeholder="Search code / recipient…"
                      className="w-40 rounded border border-gray-200 px-2 py-1 text-xs"
                    />
                    <button onClick={searchCards} className="rounded border border-gray-200 bg-gray-100 px-2 py-1 text-xs">Search</button>
                  </div>
                </div>
              </div>
              <div className="max-h-72 overflow-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-xs uppercase text-gray-400">
                    <tr><th className="py-1">Code</th><th>Amount</th><th>Status</th><th>Recipient</th><th>Actions</th></tr>
                  </thead>
                  <tbody>
                    {filteredCards.slice(0, 40).map((c) => (
                      <tr key={c.id} className="border-t border-gray-100">
                        <td className="py-1 font-mono text-xs">{c.code}</td>
                        <td>{fmtMoney(c.amount)}</td>
                        <td><StatusBadge status={c.status} /></td>
                        <td className="text-xs text-gray-500">{c.recipient_email ?? '—'}</td>
                        <td className="whitespace-nowrap">
                          {c.status === 'ACTIVE' && (
                            <button onClick={() => cardAction(c.id, 'lock')} className="mr-1 rounded border border-amber-300 px-1.5 py-0.5 text-[10px] text-amber-700">Lock</button>
                          )}
                          {c.status === 'SUSPENDED' && (
                            <>
                              <button onClick={() => cardAction(c.id, 'unlock')} className="mr-1 rounded border border-green-300 px-1.5 py-0.5 text-[10px] text-green-700">Unlock</button>
                              <button onClick={() => cardAction(c.id, 'cancel')} className="rounded border border-red-300 px-1.5 py-0.5 text-[10px] text-red-700">Cancel</button>
                            </>
                          )}
                          {(c.status === 'ACTIVE' || c.status === 'UNACTIVATED') && (
                            <button onClick={() => cardAction(c.id, 'cancel')} className="rounded border border-red-300 px-1.5 py-0.5 text-[10px] text-red-700">Cancel</button>
                          )}
                          {['ACTIVE', 'SUSPENDED'].includes(c.status) && (
                            <button onClick={() => resetPin(c.id)} className="ml-1 rounded border border-gray-300 px-1.5 py-0.5 text-[10px] text-gray-600">Reset PIN</button>
                          )}
                        </td>
                      </tr>
                    ))}
                    {filteredCards.length === 0 && <tr><td colSpan={5} className="py-3 text-center text-gray-400">No cards</td></tr>}
                  </tbody>
                </table>
              </div>
            </Card>

            <Card className="p-4">
              <h2 className="mb-2 font-semibold">Deliveries, transfers & security</h2>
              <div className="max-h-72 overflow-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-xs uppercase text-gray-400">
                    <tr><th className="py-1">Type</th><th>Ref</th><th>Detail</th><th>Status</th></tr>
                  </thead>
                  <tbody>
                    {distributions.slice(0, 10).map((d) => (
                      <tr key={`d-${d.id}`} className="border-t border-gray-100">
                        <td>Delivery</td>
                        <td className="font-mono text-xs">card #{d.card_id}</td>
                        <td className="text-xs text-gray-500">{d.channel}{d.recipient ? ` → ${d.recipient}` : ''}</td>
                        <td><StatusBadge status={d.status} /></td>
                      </tr>
                    ))}
                    {transfers.slice(0, 10).map((tr) => (
                      <tr key={`t-${tr.id}`} className="border-t border-gray-100">
                        <td>Transfer</td>
                        <td className="font-mono text-xs">card #{tr.card_id}</td>
                        <td className="text-xs text-gray-500">user {tr.from_user_id} → {tr.to_user_id}{tr.message ? ` — "${tr.message.slice(0, 24)}"` : ''}</td>
                        <td><StatusBadge status={tr.status} /></td>
                      </tr>
                    ))}
                    {checks.slice(0, 10).map((sc) => (
                      <tr key={`s-${sc.id}`} className="border-t border-gray-100">
                        <td>Security</td>
                        <td className="font-mono text-xs">card #{sc.card_id}</td>
                        <td className="text-xs text-gray-500">{sc.check_type} · risk {sc.risk_score}</td>
                        <td><StatusBadge status={sc.action} /></td>
                      </tr>
                    ))}
                    {attempts.slice(0, 10).map((at) => (
                      <tr key={`a-${at.id}`} className="border-t border-gray-100">
                        <td>Attempt</td>
                        <td className="font-mono text-xs">card #{at.card_id}</td>
                        <td className="text-xs text-gray-500">{at.success ? 'success' : `failed — ${at.failure_reason ?? 'unknown'}`}</td>
                        <td><StatusBadge status={at.success ? 'COMPLETED' : 'FAILED'} /></td>
                      </tr>
                    ))}
                    {distributions.length === 0 && transfers.length === 0 && checks.length === 0 && attempts.length === 0 && (
                      <tr><td colSpan={4} className="py-3 text-center text-gray-400">No activity yet</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>

          {/* ---- Expiration & terms policy (§8) ---- */}
          <Card className="p-4">
            <div className="mb-2 flex items-center justify-between">
              <div>
                <h2 className="font-semibold">Expiration policy</h2>
                <p className="text-xs text-gray-500">Every generated card receives an expiration date per this policy; the backend enforces it across checkout, wallet redemption, transfers and the external merchant API.</p>
              </div>
              {policy && (
                <span className="text-xs text-gray-500">Current: {policy.expiration_months === null ? 'no expiration (special policy)' : `${policy.expiration_months} months`}</span>
              )}
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label htmlFor="expiration-period-months" className="block text-xs text-gray-500">Expiration period (months)</label>
                <select id="expiration-period-months"
                  value={policyDraft.expirationMonths}
                  onChange={(e) => setPolicyDraft({ ...policyDraft, expirationMonths: e.target.value })}
                  className="rounded border border-gray-200 px-2 py-1.5 text-sm"
                >
                  <option value="3">3 months</option>
                  <option value="6">6 months</option>
                  <option value="12">12 months</option>
                  <option value="24">24 months</option>
                  <option value="">No expiration (special policy)</option>
                </select>
              </div>
              <label htmlFor="setpolicydraft-policydraft-allownone-e-t" className="flex items-center gap-2 text-sm">
                <input id="setpolicydraft-policydraft-allownone-e-t"
                  type="checkbox"
                  checked={policyDraft.allowNone}
                  onChange={(e) => setPolicyDraft({ ...policyDraft, allowNone: e.target.checked })}
                />
                Allow the no-expiration policy
              </label>
              <Button onClick={savePolicy} size="sm">Save policy</Button>
            </div>
          </Card>

          {/* ---- Corporate issuance approval + breakage (session 35) ---- */}
          <Card className="p-4">
            <div className="mb-2 flex items-center justify-between">
              <div>
                <h2 className="font-semibold">Corporate program issuances</h2>
                <p className="text-xs text-gray-500">Approval workflow with guarded budget claims + AML/KYC threshold enforcement.</p>
              </div>
              <Button onClick={runBreakage} variant="secondary" size="sm">Run breakage forecast</Button>
            </div>
            {breakage && (
              <div className="mb-3 grid grid-cols-2 gap-2 rounded border border-[#A8B0BA] bg-[#E5E7EB] p-3 text-sm lg:grid-cols-4">
                <div><p className="text-xs text-gray-500">Outstanding</p><b>{fmtMoney(breakage.total_outstanding)}</b></div>
                <div><p className="text-xs text-gray-500">Expected redemptions</p><b>{fmtMoney(breakage.expected_redemptions)}</b></div>
                <div><p className="text-xs text-gray-500">Forecast breakage</p><b>{fmtMoney(breakage.forecast_breakage)}</b></div>
                <div><p className="text-xs text-gray-500">Cards · period</p><b>{breakage.card_count} · {breakage.period}</b></div>
              </div>
            )}
            <div className="mb-3 flex flex-wrap items-end gap-2">
              <input placeholder="Program ID" value={issuanceForm.program_id} onChange={(e) => setIssuanceForm({ ...issuanceForm, program_id: e.target.value })} className="rounded border border-gray-200 px-2 py-1.5 text-sm" />
              <input placeholder="Amount (NGN)" value={issuanceForm.amount} onChange={(e) => setIssuanceForm({ ...issuanceForm, amount: e.target.value })} className="rounded border border-gray-200 px-2 py-1.5 text-sm" />
              <input placeholder="Recipient email (optional)" value={issuanceForm.recipient_email} onChange={(e) => setIssuanceForm({ ...issuanceForm, recipient_email: e.target.value })} className="rounded border border-gray-200 px-2 py-1.5 text-sm" />
              <Button onClick={requestIssuance} size="sm">Request issuance</Button>
            </div>
            <div className="max-h-56 overflow-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase text-gray-400"><tr><th className="py-1">ID</th><th>Program</th><th>Amount</th><th>Recipient</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  {issuances.slice(0, 30).map((i) => (
                    <tr key={i.id} className="border-t border-gray-100">
                      <td className="py-1 font-mono text-xs">{i.id}</td>
                      <td className="font-mono text-xs">#{i.program_id}</td>
                      <td>{fmtMoney(i.amount)}</td>
                      <td className="text-xs text-gray-500">{i.recipient_email ?? '—'}</td>
                      <td><StatusBadge status={i.status} /></td>
                      <td>
                        {i.status === 'PENDING_APPROVAL' && (
                          <>
                            <button onClick={() => issuanceAction(i.id, 'approve')} className="mr-1 rounded border border-green-300 px-1.5 py-0.5 text-[10px] text-green-700">Approve</button>
                            <button onClick={() => issuanceAction(i.id, 'reject')} className="rounded border border-red-300 px-1.5 py-0.5 text-[10px] text-red-700">Reject</button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                  {issuances.length === 0 && <tr><td colSpan={6} className="py-3 text-center text-gray-400">No issuance requests yet</td></tr>}
                </tbody>
              </table>
            </div>
          </Card>

          {/* ---- Gift Card → Wallet settlements (§18 audit) ---- */}
          <Card className="p-4">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="font-semibold">Gift Card → Wallet settlements</h2>
              <div className="flex items-center gap-2">
                {reconReport && (
                  <span className={`text-xs font-medium ${reconReport.balanced ? 'text-green-700' : 'text-red-700'}`}>
                    {reconReport.balanced ? '✅ ledgers balance' : `⚠️ ${reconReport.mismatches.length} mismatch(es)`} ({reconReport.settlements_checked} checked)
                  </span>
                )}
                <button onClick={reconcileWallet} className="rounded border border-gray-200 bg-gray-100 px-2 py-1 text-xs">Reconcile ledgers</button>
              </div>
            </div>
            <div className="max-h-64 overflow-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase text-gray-400">
                  <tr><th className="py-1">Reference</th><th>Card</th><th>Owner</th><th>Amount</th><th>Status</th><th>Action</th></tr>
                </thead>
                <tbody>
                  {walletRedemptions.slice(0, 30).map((w) => (
                    <tr key={w.id} className="border-t border-gray-100">
                      <td className="py-1 font-mono text-xs">{w.reference}</td>
                      <td className="font-mono text-xs">#{w.card_id}</td>
                      <td className="font-mono text-xs">user #{w.user_id}</td>
                      <td>{fmtMoney(w.amount)}</td>
                      <td><StatusBadge status={w.status} /></td>
                      <td>
                        {w.status === 'COMPLETED' && (
                          <button onClick={() => reverseWalletRedemption(w.id)} className="rounded border border-red-300 px-1.5 py-0.5 text-[10px] text-red-700">Reverse</button>
                        )}
                        {w.reversal_of_id != null && <span className="text-[10px] text-gray-400">of #{w.reversal_of_id}</span>}
                      </td>
                    </tr>
                  ))}
                  {walletRedemptions.length === 0 && <tr><td colSpan={6} className="py-3 text-center text-gray-400">No wallet settlements yet</td></tr>}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}

export default function GiftCardAdminPage() {
  return (
    <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <GiftCardConsole />
      </DashboardLayout>
    </ProtectedRoute>
  );
}
