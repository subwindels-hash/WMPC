'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import api from '@/lib/api';
import { formatNaira } from '@/lib/constants';
import PreviousPayoutAccountVerification, { type PreviousPayoutAccountGrant } from '@/components/payout/PreviousPayoutAccountVerification';

type Product = {
  id: number;
  brand: string;
  name: string;
  country: string;
  currency: string;
  cardType: string;
  cardFormat: string;
  minValue: string;
  maxValue: string;
  exchangeRate: string | null;
  rateUpdatedAt: string | null;
  rateSource: string;
  requiresCode: boolean;
  requiresPin: boolean;
  requiresImage: boolean;
  requiresReceipt: boolean;
  issuerTermsSummary: string | null;
  submissionInstructions: string | null;
  serviceFeeType: string;
  serviceFeePercent: string;
  serviceFeeFlatNgn: string;
};

type Quote = {
  id: number;
  quoteUid: string;
  productId: number;
  cardAmount: string;
  exchangeRate: string;
  grossAmountNgn: string;
  feesNgn: string;
  netPayoutNgn: string;
  expiresAt: string;
  snapshot: Record<string, unknown>;
};

type Redemption = {
  id: number;
  redemptionId: string;
  status: string;
  providerStatus: string | null;
  requestedCardAmount: string;
  approvedCardAmount: string | null;
  grossAmountNgn: string;
  feeAmountNgn: string;
  quotedNetPayoutNgn: string;
  confirmedSettlementNgn: string | null;
  rejectionReason: string | null;
  resubmissionAllowed: boolean;
  resubmissionInstructions: string | null;
  createdAt: string;
};

type Bank = { code: string; name: string; country: string; currency: string };
type BankAccount = { id: number; bank_name: string; masked_account_number: string; account_name: string; verification_status: string; payout_status?: string; is_default: boolean };
type WithdrawalStatusDetail = { stage: string; message: string; delayed: boolean; awaitingReview: boolean };
type Withdrawal = {
  withdrawalId: string;
  reference: string;
  amountNgn: string;
  feeNgn: string;
  totalDebitNgn: string;
  status: string;
  providerStatus: string | null;
  reviewStatus: string;
  reviewReason: string | null;
  failureReason: string | null;
  initiatedAt: string;
  completedAt: string | null;
  statusDetail?: WithdrawalStatusDetail;
  bankAccount?: { bankName: string; maskedAccountNumber: string; accountName: string };
};
/**
 * Session 39 — the wallet's *real* withdrawable figure. `withdrawableNgn` is
 * the only number the withdraw form trusts: it already excludes reserved funds
 * and redemption holds (settlement window, risk review, dispute).
 */
type WithdrawalPolicyView = {
  enabled: boolean;
  paused: boolean;
  pauseReason: string | null;
  minWithdrawalNgn: string;
  maxWithdrawalNgn: string | null;
  dailyLimitNgn: string | null;
  dailyCountLimit: number;
  feeType: string;
  feeFlatNgn: string;
  feePercent: number;
  feeMinNgn: string;
  feeMaxNgn: string | null;
  feeBearer: string;
  settlementHoldMinutes: number;
  payoutGateways: string[];
  processingTargetSeconds: number;
  providerConfirmationTargetSeconds: number;
  policyVersion: number;
};
type Withdrawability = {
  ledgerBalanceNgn: string;
  reservedNgn: string;
  holdsNgn: string;
  withdrawableNgn: string;
  walletFrozen: boolean;
  currency: string;
  holds: Array<{ redemptionUid: string; amountNgn: string; reason: string; releasesAt: string | null; explanation: string }>;
  lastCreditedAt: string | null;
  policy: WithdrawalPolicyView;
};

const money = (value?: string | number | null) => value == null ? '—' : formatNaira(Number(value));
const errorMessage = (error: unknown) => {
  const e = error as { response?: { data?: { error?: { message?: string } } } };
  return e?.response?.data?.error?.message ?? 'Request failed. Please try again.';
};
/**
 * Capability gates arrive as a 5xx, whose message the API intentionally masks
 * as "An internal error occurred". The machine-readable code is not masked, so
 * translate it into something a customer can act on.
 */
const payoutMessage = (error: unknown) => {
  const e = error as { response?: { data?: { error?: { code?: string } } } };
  if (e?.response?.data?.error?.code === 'GIFT_CARD_TRADING_DISABLED') {
    return 'payouts are not enabled for this environment yet';
  }
  return errorMessage(error);
};

function CustomerGiftCardTrading() {
  const [products, setProducts] = useState<Product[]>([]);
  const [redemptions, setRedemptions] = useState<Redemption[]>([]);
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [withdrawability, setWithdrawability] = useState<Withdrawability | null>(null);
  const [banks, setBanks] = useState<Bank[]>([]);
  const [accounts, setAccounts] = useState<BankAccount[]>([]);
  const [productId, setProductId] = useState('');
  const [cardAmount, setCardAmount] = useState('');
  const [quote, setQuote] = useState<Quote | null>(null);
  const [cardCode, setCardCode] = useState('');
  const [cardPin, setCardPin] = useState('');
  const [cardImageUrl, setCardImageUrl] = useState('');
  const [receiptUrl, setReceiptUrl] = useState('');
  const [purchaseReference, setPurchaseReference] = useState('');
  const [authorized, setAuthorized] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [selectedAccount, setSelectedAccount] = useState('');
  const [bankCode, setBankCode] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [gateway, setGateway] = useState<'PAYSTACK' | 'FLUTTERWAVE'>('PAYSTACK');
  const [previousGrant, setPreviousGrant] = useState<PreviousPayoutAccountGrant | null>(null);
  const [previousVerificationRequired, setPreviousVerificationRequired] = useState<boolean | null>(null);
  const [previousGrantResetKey, setPreviousGrantResetKey] = useState(0);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  // The bank list can be unavailable while card trading itself still works
  // (payout capability is provisioned separately). Falling back to an empty
  // list without saying why left the "Choose bank" select permanently empty
  // and the verification button permanently disabled, with no explanation.
  const [bankListNotice, setBankListNotice] = useState('');

  const selectedProduct = useMemo(() => products.find((p) => String(p.id) === productId), [products, productId]);

  /**
   * Preview only: the server recomputes the fee from the same policy and a
   * client-supplied fee is rejected, so this can never become the source of
   * truth for how much leaves the wallet.
   */
  const feePreview = useMemo(() => {
    const policy = withdrawability?.policy;
    const amount = Number(withdrawAmount);
    if (!policy || !Number.isFinite(amount) || amount <= 0) return null;
    let fee = 0;
    if (policy.feeType === 'FLAT') fee = Number(policy.feeFlatNgn);
    else if (policy.feeType === 'PERCENT') fee = (amount * policy.feePercent) / 100;
    if (policy.feeType !== 'NONE') {
      fee = Math.max(fee, Number(policy.feeMinNgn));
      if (policy.feeMaxNgn) fee = Math.min(fee, Number(policy.feeMaxNgn));
    }
    const total = policy.feeBearer === 'PLATFORM' ? amount : amount + fee;
    return { fee, total };
  }, [withdrawAmount, withdrawability]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    setBankListNotice('');
    try {
      // Payout-provider bank discovery is the one leg that may legitimately be
      // switched off in an environment (503 GIFT_CARD_TRADING_DISABLED). It is
      // caught separately so trading still loads, but the reason is kept and
      // shown next to the bank form instead of being discarded.
      const [catalog, mine, withdrawalRows, bankRows, bankList, availability] = await Promise.all([
        api.get('/gift-card-trading/products'),
        api.get('/gift-card-trading/redemptions'),
        api.get('/gift-card-trading/payouts/withdrawals'),
        api.get('/gift-card-trading/payouts/bank-accounts'),
        api.get(`/gift-card-trading/payouts/banks?gateway=${gateway}`).catch((e) => {
          setBankListNotice(payoutMessage(e));
          return { data: { data: [] } };
        }),
        api.get('/gift-card-trading/payouts/withdrawability').catch((e) => {
          setBankListNotice(payoutMessage(e));
          return { data: { data: null } };
        }),
      ]);
      // `?? []` only covers null and undefined. An empty-success payload such as
      // `{ data: {} }` is neither, so the state became a non-array and the first
      // `.map`/`.filter` below threw during render. This is the same guard the
      // auctions and control-admin dashboards already use.
      setProducts(Array.isArray(catalog.data?.data) ? catalog.data.data : []);
      setRedemptions(Array.isArray(mine.data?.data) ? mine.data.data : []);
      setWithdrawals(Array.isArray(withdrawalRows.data?.data) ? withdrawalRows.data.data : []);
      setAccounts(Array.isArray(bankRows.data?.data) ? bankRows.data.data : []);
      setBanks(Array.isArray(bankList.data?.data) ? bankList.data.data : []);
      // The cast used to accept ANY payload, so `{}` became a `Withdrawability`
      // with no `policy` and the render threw on `withdrawability.policy.paused`
      // — which took the whole page down, not just this section. A payload
      // without the policy every guard below reads is no data at all, so it stays
      // null: the page then shows nothing it cannot support rather than claiming
      // withdrawals are paused or switched off when it does not actually know.
      const availabilityPayload = availability.data?.data as Withdrawability | null | undefined;
      setWithdrawability(availabilityPayload?.policy ? availabilityPayload : null);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }, [gateway]);

  useEffect(() => { void loadAll(); }, [loadAll]);

  const requestQuote = async () => {
    setBusy(true); setError(''); setMessage(''); setQuote(null);
    try {
      const response = await api.post('/gift-card-trading/quotes', { productId: Number(productId), cardAmount });
      setQuote(response.data?.data as Quote);
    } catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  };

  const submitCard = async () => {
    if (!quote) return;
    setBusy(true); setError(''); setMessage('');
    try {
      const body: Record<string, unknown> = { quoteUid: quote.quoteUid, authorizedConfirmed: authorized };
      if (cardCode) body.code = cardCode;
      if (cardPin) body.pin = cardPin;
      if (cardImageUrl) body.imageUrl = cardImageUrl;
      if (receiptUrl) body.receiptUrl = receiptUrl;
      if (purchaseReference) body.purchaseReference = purchaseReference;
      await api.post('/gift-card-trading/redemptions', body, { headers: { 'Idempotency-Key': `wmpc-gctrade-${crypto.randomUUID()}` } });
      setCardCode(''); setCardPin(''); setCardImageUrl(''); setReceiptUrl(''); setPurchaseReference(''); setAuthorized(false); setQuote(null);
      setMessage('Submission recorded. Your card remains processing until the provider verifies it and confirms financial settlement.');
      await loadAll();
    } catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  };

  const resetPreviousGrant = () => {
    setPreviousGrant(null);
    setPreviousVerificationRequired(null);
    setPreviousGrantResetKey((key) => key + 1);
  };

  const addBank = async () => {
    if (previousVerificationRequired === null) {
      setError('Previous payout account verification is still loading. Please try again.');
      return;
    }
    if (previousVerificationRequired === true && !previousGrant?.token) {
      setError('Verify your previous bank account before requesting a change');
      return;
    }
    setBusy(true); setError(''); setMessage('');
    try {
      const response = await api.post('/gift-card-trading/payouts/bank-accounts', {
        gateway,
        bankCode,
        bankName: banks.find((b) => b.code === bankCode)?.name,
        accountNumber,
        makeDefault: accounts.length === 0,
        ...(previousGrant?.token ? {
          previousAccountVerificationToken: previousGrant.token,
          stepUpToken: previousGrant.stepUpToken,
        } : {}),
      });
      setAccountNumber('');
      resetPreviousGrant();
      setMessage(response.data?.data?.message ?? 'Bank beneficiary submitted. Check its payout status before withdrawing.');
      await loadAll();
    } catch (e) { resetPreviousGrant(); setError(errorMessage(e)); }
    finally { setBusy(false); }
  };

  const withdraw = async () => {
    const selectedIsEligible = accounts.some((account) =>
      String(account.id) === selectedAccount
      && account.verification_status === 'VERIFIED'
      && account.payout_status === 'VERIFIED'
    );
    if (!selectedIsEligible) {
      setError('Choose a currently approved bank beneficiary');
      return;
    }
    setBusy(true); setError(''); setMessage('');
    try {
      const response = await api.post('/gift-card-trading/payouts/withdrawals', {
        bankAccountId: Number(selectedAccount), amountNgn: withdrawAmount, gateway,
      }, { headers: { 'Idempotency-Key': `wmpc-withdraw-${crypto.randomUUID()}` } });
      const created = response.data?.data as Withdrawal | undefined;
      setWithdrawAmount('');
      setMessage(created?.statusDetail?.message
        ?? 'Withdrawal request recorded. Funds remain reserved until the payout provider confirms its final outcome.');
      await loadAll();
    } catch (e) { setError(payoutMessage(e)); }
    finally { setBusy(false); }
  };

  const pollWithdrawal = async (id: string) => {
    setBusy(true); setError('');
    try { await api.post(`/gift-card-trading/payouts/withdrawals/${encodeURIComponent(id)}/verify`); await loadAll(); }
    catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <header className="rounded-3xl bg-slate-950 px-6 py-8 text-white sm:px-9">
        <p className="text-xs font-bold uppercase tracking-[0.22em] text-emerald-300">WMPC Gift Card Trading</p>
        <h1 className="mt-2 text-3xl font-black">Redeem supported cards</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-300">Only provider-supported card types and live or auditable rates appear here. A card is not credited to your wallet until a provider-confirmed financial settlement is verified.</p>
        <p className="mt-3 text-xs text-slate-400">Never submit Apple, Amazon, Steam, Google, Xbox, or other account passwords. WMPC only requests card redemption details when the selected product specifically requires them.</p>
      </header>

      {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>}
      {message && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">{message}</div>}

      <section className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-lg font-extrabold text-slate-900">Get a quote</h2>
          <p className="mt-1 text-sm text-slate-600">Quote terms are immutable and expire. Request a fresh quote if it expires.</p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-semibold text-slate-700 sm:col-span-2">Supported card type
              <select value={productId} onChange={(e) => { setProductId(e.target.value); setQuote(null); }} className="mt-1 block w-full rounded-lg border border-slate-300 p-3">
                <option value="">Choose provider-supported product</option>
                {products.map((p) => <option key={p.id} value={p.id}>{p.brand} · {p.country} · {p.currency} · {p.cardType} ({p.cardFormat})</option>)}
              </select>
            </label>
            <label className="text-sm font-semibold text-slate-700 sm:col-span-2">Card denomination ({selectedProduct?.currency ?? 'card currency'})
              <input value={cardAmount} onChange={(e) => { setCardAmount(e.target.value); setQuote(null); }} inputMode="decimal" placeholder="e.g. 50.00" className="mt-1 block w-full rounded-lg border border-slate-300 p-3" />
              {selectedProduct && <span className="mt-1 block text-xs font-normal text-slate-500">Minimum {selectedProduct.minValue} · maximum {selectedProduct.maxValue}</span>}
            </label>
          </div>
          <button disabled={busy || !productId || !cardAmount} onClick={() => void requestQuote()} className="mt-4 rounded-lg bg-emerald-700 px-5 py-3 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Working…' : 'Get current quote'}</button>

          {quote && <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
            <div className="flex items-center justify-between gap-3"><h3 className="font-bold text-emerald-950">Quote breakdown</h3><span className="text-xs text-emerald-800">Expires {new Date(quote.expiresAt).toLocaleTimeString()}</span></div>
            <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
              <dt className="text-slate-600">Card value</dt><dd className="text-right font-semibold">{quote.cardAmount} {selectedProduct?.currency}</dd>
              <dt className="text-slate-600">Rate</dt><dd className="text-right font-semibold">{quote.exchangeRate} NGN per unit</dd>
              <dt className="text-slate-600">Gross NGN</dt><dd className="text-right font-semibold">{money(quote.grossAmountNgn)}</dd>
              <dt className="text-slate-600">Service fee</dt><dd className="text-right font-semibold">{money(quote.feesNgn)}</dd>
              <dt className="font-bold text-slate-900">Estimated net</dt><dd className="text-right font-black text-emerald-800">{money(quote.netPayoutNgn)}</dd>
            </dl>
            {selectedProduct && <p className="mt-3 text-xs text-slate-600">{selectedProduct.issuerTermsSummary} {selectedProduct.submissionInstructions}</p>}
          </div>}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-lg font-extrabold text-slate-900">Submit your card</h2>
          <p className="mt-1 text-sm text-slate-600">Sensitive card data is encrypted and shared only with the configured provider.</p>
          <div className="mt-5 space-y-4">
            {selectedProduct?.requiresCode && <label className="block text-sm font-semibold text-slate-700">Gift card code
              <input type="password" autoComplete="off" value={cardCode} onChange={(e) => setCardCode(e.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 p-3" />
            </label>}
            {selectedProduct?.requiresPin && <label className="block text-sm font-semibold text-slate-700">Card PIN
              <input type="password" autoComplete="off" value={cardPin} onChange={(e) => setCardPin(e.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 p-3" />
            </label>}
            {selectedProduct?.requiresImage && <label className="block text-sm font-semibold text-slate-700">Card image evidence URL
              <input type="url" value={cardImageUrl} onChange={(e) => setCardImageUrl(e.target.value)} placeholder="Use a WMPC private uploaded-file URL" className="mt-1 block w-full rounded-lg border border-slate-300 p-3" />
            </label>}
            {selectedProduct?.requiresReceipt && <label className="block text-sm font-semibold text-slate-700">Purchase receipt URL
              <input type="url" value={receiptUrl} onChange={(e) => setReceiptUrl(e.target.value)} placeholder="Use a WMPC private uploaded-file URL" className="mt-1 block w-full rounded-lg border border-slate-300 p-3" />
            </label>}
            <label className="block text-sm font-semibold text-slate-700">Purchase reference <span className="font-normal text-slate-400">(optional)</span>
              <input value={purchaseReference} onChange={(e) => setPurchaseReference(e.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 p-3" />
            </label>
            <label className="flex items-start gap-2 text-sm text-slate-700"><input type="checkbox" checked={authorized} onChange={(e) => setAuthorized(e.target.checked)} className="mt-1" /><span>I own this card or am authorized by its owner to submit it for redemption.</span></label>
            <button disabled={busy || !quote || !authorized} onClick={() => void submitCard()} className="w-full rounded-lg bg-slate-950 px-5 py-3 text-sm font-bold text-white disabled:opacity-50">Confirm quote and submit</button>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-lg font-extrabold">My submissions</h2><p className="mt-1 text-sm text-slate-600">Status changes are provider-confirmed; submitted or verified cards are not yet available to withdraw.</p></div><button onClick={() => void loadAll()} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold">Refresh</button></div>
        {loading ? <p className="py-8 text-center text-slate-500">Loading your records…</p> : redemptions.length === 0 ? <p className="py-8 text-center text-slate-500">No gift card submissions yet.</p> : <div className="mt-4 space-y-3">{redemptions.map((r) => <article key={r.redemptionId} className="rounded-xl border border-slate-200 p-4">
          <div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-bold text-slate-900">{r.redemptionId}</h3><p className="mt-1 text-xs text-slate-500">{new Date(r.createdAt).toLocaleString()} · Requested value {r.requestedCardAmount}</p></div><span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-800">{r.status.replaceAll('_', ' ')}</span></div>
          <p className="mt-3 text-sm text-slate-700">Gross {money(r.grossAmountNgn)} · Fee {money(r.feeAmountNgn)} · Quoted net {money(r.quotedNetPayoutNgn)}{r.confirmedSettlementNgn ? ` · Confirmed settlement ${money(r.confirmedSettlementNgn)}` : ''}</p>
          {r.rejectionReason && <p className="mt-2 text-sm text-rose-800">{r.rejectionReason}{r.resubmissionAllowed && r.resubmissionInstructions ? ` ${r.resubmissionInstructions}` : ''}</p>}
        </article>)}</div>}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold">Your withdrawable balance</h2>
            <p className="mt-1 text-sm text-slate-600">Only provider-confirmed settlement proceeds become withdrawable. Held funds stay in your wallet and are released automatically.</p>
          </div>
          <button onClick={() => void loadAll()} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold">Refresh</button>
        </div>
        {withdrawability?.policy.paused && (
          <p role="status" className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            Withdrawals are temporarily paused{withdrawability.policy.pauseReason ? `: ${withdrawability.policy.pauseReason}` : ''}. Existing requests keep their real status.
          </p>
        )}
        {withdrawability && !withdrawability.policy.enabled && (
          <p role="status" className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            Instant withdrawals are switched off for this environment. Your balance stays available and you can withdraw once finance enables payouts.
          </p>
        )}
        <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl bg-slate-50 p-4"><dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Wallet balance</dt><dd className="mt-1 text-xl font-black text-slate-900">{withdrawability ? money(withdrawability.ledgerBalanceNgn) : '—'}</dd></div>
          <div className="rounded-xl bg-slate-50 p-4"><dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Reserved by requests</dt><dd className="mt-1 text-xl font-black text-slate-900">{withdrawability ? money(withdrawability.reservedNgn) : '—'}</dd></div>
          <div className="rounded-xl bg-slate-50 p-4"><dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Held (not yet withdrawable)</dt><dd className="mt-1 text-xl font-black text-slate-900">{withdrawability ? money(withdrawability.holdsNgn) : '—'}</dd></div>
          <div className="rounded-xl bg-emerald-50 p-4"><dt className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Withdrawable now</dt><dd className="mt-1 text-xl font-black text-emerald-900">{withdrawability ? money(withdrawability.withdrawableNgn) : '—'}</dd></div>
        </dl>
        {withdrawability && withdrawability.holds.length > 0 && (
          <ul className="mt-4 space-y-2">
            {withdrawability.holds.map((hold) => (
              <li key={hold.redemptionUid} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
                <span className="font-semibold">{money(hold.amountNgn)}</span> · {hold.reason.replaceAll('_', ' ')} · {hold.redemptionUid}
                <span className="block text-xs text-slate-500">{hold.explanation}</span>
              </li>
            ))}
          </ul>
        )}
        {withdrawability && (
          <p className="mt-3 text-xs text-slate-500">
            Limits: minimum {money(withdrawability.policy.minWithdrawalNgn)}{withdrawability.policy.maxWithdrawalNgn ? `, maximum ${money(withdrawability.policy.maxWithdrawalNgn)}` : ''}{withdrawability.policy.dailyLimitNgn ? `, daily ${money(withdrawability.policy.dailyLimitNgn)}` : ''} · {withdrawability.policy.dailyCountLimit} withdrawals/day · fee {withdrawability.policy.feeType === 'NONE' ? 'none' : withdrawability.policy.feeType === 'FLAT' ? money(withdrawability.policy.feeFlatNgn) : `${withdrawability.policy.feePercent}%`} paid by {withdrawability.policy.feeBearer.toLowerCase()}
          </p>
        )}
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-lg font-extrabold">Verified bank accounts</h2>
          <p className="mt-1 text-sm text-slate-600">Beneficiary name and account number are verified with the selected payout provider.</p>
          {bankListNotice && <p role="status" className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">Bank verification is unavailable right now: {bankListNotice}</p>}
          <div className="mt-4">
            <PreviousPayoutAccountVerification
              accountType="CUSTOMER"
              onVerified={(grant) => setPreviousGrant(grant.token ? grant : null)}
              onContextChange={setPreviousVerificationRequired}
              disabled={busy}
              resetKey={previousGrantResetKey}
            />
          </div>
          <label className="mt-4 block text-sm font-semibold">Payout provider
            <select value={gateway} onChange={(e) => setGateway(e.target.value as typeof gateway)} className="mt-1 block w-full rounded-lg border border-slate-300 p-3"><option value="PAYSTACK">Paystack</option><option value="FLUTTERWAVE">Flutterwave</option></select>
          </label>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-semibold">Bank<select value={bankCode} onChange={(e) => setBankCode(e.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 p-3"><option value="">Choose bank</option>{banks.map((bank) => <option key={bank.code} value={bank.code}>{bank.name}</option>)}</select></label>
            <label className="text-sm font-semibold">10-digit account number<input type="password" autoComplete="off" inputMode="numeric" maxLength={10} value={accountNumber} onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, '').slice(0, 10))} className="mt-1 block w-full rounded-lg border border-slate-300 p-3" /></label>
          </div>
          <button disabled={busy || !bankCode || accountNumber.length !== 10 || previousVerificationRequired === null || (previousVerificationRequired === true && !previousGrant?.token)} onClick={() => void addBank()} className="mt-4 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-bold disabled:opacity-50">Verify and submit bank account</button>
          <ul className="mt-4 space-y-2">{accounts.map((account) => <li key={account.id} className="flex items-center justify-between rounded-lg bg-slate-50 p-3 text-sm"><span>{account.bank_name} · {account.masked_account_number}<small className="block text-slate-500">{account.account_name}</small></span><span className="text-xs font-semibold text-emerald-700">{account.payout_status ?? account.verification_status}{account.is_default ? ' · Default' : ''}</span></li>)}</ul>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-lg font-extrabold">Withdraw available wallet funds</h2>
          <p className="mt-1 text-sm text-slate-600">WMPC debits through the authoritative wallet ledger only after the provider confirms transfer. Pending funds are reserved.</p>
          <div className="mt-4 space-y-3">
            <label className="block text-sm font-semibold">Verified beneficiary<select value={selectedAccount} onChange={(e) => setSelectedAccount(e.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 p-3"><option value="">Choose beneficiary</option>{accounts.filter((a) => a.verification_status === 'VERIFIED' && a.payout_status === 'VERIFIED').map((account) => <option key={account.id} value={account.id}>{account.bank_name} · {account.masked_account_number}</option>)}</select></label>
            <label className="block text-sm font-semibold">Withdrawal amount (NGN)<input inputMode="decimal" value={withdrawAmount} onChange={(e) => setWithdrawAmount(e.target.value)} placeholder="0.00" className="mt-1 block w-full rounded-lg border border-slate-300 p-3" />
              {withdrawability && <span className="mt-1 block text-xs font-normal text-slate-500">Available now {money(withdrawability.withdrawableNgn)} · minimum {money(withdrawability.policy.minWithdrawalNgn)}{withdrawability.policy.maxWithdrawalNgn ? ` · maximum ${money(withdrawability.policy.maxWithdrawalNgn)}` : ''}</span>}
            </label>
            {feePreview && (
              <dl className="rounded-lg bg-slate-50 p-3 text-sm">
                <div className="flex justify-between"><dt className="text-slate-600">Service fee</dt><dd className="font-semibold">{money(feePreview.fee)}</dd></div>
                <div className="mt-1 flex justify-between"><dt className="text-slate-600">Total debited from wallet</dt><dd className="font-black">{money(feePreview.total)}</dd></div>
              </dl>
            )}
            <button disabled={busy || !selectedAccount || !withdrawAmount} onClick={() => void withdraw()} className="rounded-lg bg-slate-950 px-5 py-3 text-sm font-bold text-white disabled:opacity-50">Request withdrawal</button>
            <p className="text-xs text-slate-500">Eligible requests are submitted to the payout provider automatically — no manual approval. If your bank or the provider cannot confirm quickly, the status below shows the real state; WMPC will never show a transfer as completed before the provider confirms it.</p>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-lg font-extrabold">Withdrawal history</h2>
        {withdrawals.length === 0 ? <p className="py-6 text-center text-sm text-slate-500">No withdrawals yet.</p> : <ul className="mt-4 divide-y divide-slate-100">{withdrawals.map((w) => <li key={w.withdrawalId} className="py-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="font-semibold">{w.withdrawalId} · {money(w.amountNgn)}{Number(w.feeNgn) > 0 ? ` + ${money(w.feeNgn)} fee` : ''}</p>
              <p className="text-xs text-slate-500">{w.bankAccount?.bankName} · {w.bankAccount?.maskedAccountNumber} · ref {w.reference}</p>
              <p className="text-xs text-slate-500">Requested {new Date(w.initiatedAt).toLocaleString()}{w.completedAt ? ` · confirmed ${new Date(w.completedAt).toLocaleString()}` : ''}</p>
              {w.statusDetail && <p className={`mt-1 text-xs ${w.statusDetail.delayed ? 'text-amber-800' : 'text-slate-600'}`}>{w.statusDetail.message}</p>}
              {!w.statusDetail && w.failureReason && <p className="mt-1 text-xs text-rose-700">{w.failureReason}</p>}
              {w.reviewStatus === 'PENDING' && <p className="mt-1 text-xs text-amber-800">Risk review in progress{w.reviewReason ? `: ${w.reviewReason}` : ''}. Your funds stay reserved.</p>}
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold">{w.status.replaceAll('_', ' ')}</span>
              {['PENDING', 'PROCESSING'].includes(w.status) && <button disabled={busy} onClick={() => void pollWithdrawal(w.withdrawalId)} className="rounded-md border px-3 py-1.5 text-xs font-semibold">Check status</button>}
            </div>
          </div>
        </li>)}</ul>}
      </section>
    </div>
  );
}

export default function Page() {
  return <ProtectedRoute allowedRoles={['CUSTOMER', 'VENDOR', 'ADMIN', 'SUPER_ADMIN']}><DashboardLayout><CustomerGiftCardTrading /></DashboardLayout></ProtectedRoute>;
}
