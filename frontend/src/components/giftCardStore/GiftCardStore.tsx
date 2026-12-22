'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import GiftCardVisual from './GiftCardVisual';
import { useLocalization } from '@/components/localization/LocalizationProvider';
import ProductImageLightbox from '@/components/products/ProductImageLightbox';
import MyGiftCards from './MyGiftCards';
import {
  COUNTRY_FALLBACKS,
  FALLBACK_THEMES,
  findTheme,
  formatValue,
  toMinorUnits,
  type StoreTheme,
} from './storeTheme';

// ============================================================
// WMPC Gift Card store — buyer journey.
//
//   choose country / currency → choose denomination (premium finish)
//   → personalise → pay from the WMPC Wallet → receive the complete digital
//   package (front, back, serial, order reference, QR, instructions,
//   restrictions) → reveal credentials / redeem to wallet in My Gift Cards.
//
// Credentials are never rendered here: the only place the full code and PIN
// appear is the authenticated reveal inside MyGiftCards.
// ============================================================

const API = (process.env.NEXT_PUBLIC_API_URL || '/api/v1').replace(/\/$/, '');

/**
 * A monetary amount as the server sends it: the exact integer minor units as a
 * decimal string plus a canonical major-unit string and a formatted label.
 * The storefront renders these verbatim — it never re-derives a money value
 * from a float.
 */
type Money = {
  amount: string;
  minor_units: string;
  currency: string;
  digits: number;
  formatted: string;
  symbol: string;
};

/** Provenance of the exchange rate behind a converted figure. */
type Fx = {
  from: string;
  to: string;
  rate: string;
  market_rate: string;
  markup_bps: number;
  provider: string;
  source: string;
  retrieved_at: string;
  converted_at: string;
  age_minutes: number;
  max_rate_age_minutes: number;
  via: string | null;
};

/** Face value expressed in the buyer's selected display currency. */
type DisplayValue = {
  status: 'IDENTITY' | 'CONVERTED' | 'UNAVAILABLE';
  currency: string;
  value: Money | null;
  fx: Fx | null;
  notice: string | null;
};

/** What the buyer actually pays, decomposed. */
type PriceBreakdown = {
  currency: string;
  face_value: Money;
  platform_fee: Money;
  tax: Money;
  conversion_charge: Money;
  total: Money;
  lines: Array<{ key: string; label: string; amount: Money; bps: number | null }>;
  tax_status: 'RESOLVED' | 'RESOLVED_AT_CHECKOUT';
  has_additional_charges: boolean;
  note: string;
};

/** How the denomination's face value was produced (rate + provider + when). */
type Derivation = {
  derivation: 'FX_DERIVED' | 'ADMIN_FIXED' | 'LEGACY_SEED';
  base_currency: string | null;
  base_face_value: string | null;
  tier_index: number | null;
  fx_rate: string | null;
  fx_provider: string | null;
  fx_source: string | null;
  fx_retrieved_at: string | null;
  fx_derived_at: string | null;
  note: string;
};

type Denomination = {
  id: number;
  currency: string;
  /** The card's own value in its issuing currency, as an exact decimal string. */
  face_value: string;
  /** @deprecated float copy kept for older clients; use `value.amount`. */
  face_value_number: number;
  formatted_value: string;
  value: Money;
  display: DisplayValue;
  price: PriceBreakdown;
  derivation: Derivation;
  label: string;
  region_code: string;
  /** The finish this denomination is offered in (administrator-configured). */
  theme: StoreTheme;
  default_theme_key: string;
  /** Administrator-approved alternatives that are also currently available. */
  alternate_themes: StoreTheme[];
  /** Whether the buyer may pick one of those alternatives. */
  finish_choice: boolean;
  preview_url: string;
  back_preview_url: string;
};

type Catalogue = {
  product: { name: string; tagline: string | null; description: string | null; issuer: string; support_url: string | null };
  buyer: { country: string; country_name: string; region: string; detected_currency: string; selected_currency: string; purchase_enabled: boolean; redemption_enabled: boolean };
  regions: Array<{ country_code: string; country_name: string; region: string; currency: string; purchase_enabled: boolean; redemption_enabled: boolean; restriction_note: string | null }>;
  currencies: Array<{
    code: string;
    symbol: string;
    precision: number;
    denominations: string[];
    supported: boolean;
    countries: string[];
    available: boolean;
    fx: { from: string; to: string; rate: string; provider: string; source: string; retrieved_at: string | null } | null;
  }>;
  denominations: Denomination[];
  themes: StoreTheme[];
  /** Finish availability, straight from administrator configuration. */
  design: { customer_finish_choice: boolean; unavailable_themes: string[]; note: string };
  cross_currency: { enabled_pairs: Array<{ from: string; to: string; markup_bps: number }>; policy: string };
  /** Which rate is in force, who produced it, when, and what it may change. */
  fx: {
    base_currency: string;
    display_currency: string;
    display_rate: { from: string; to: string; rate: string; provider: string; source: string; retrieved_at: string; age_minutes: number } | null;
    provider: string | null;
    cache_ttl_minutes: number;
    max_rate_age_minutes: number;
    conversion_markup_bps: number;
    platform_fee_bps: number;
    unavailable_currencies: string[];
    notice: string;
  };
  restrictions: string[];
  formatting: { sample: string; symbol: string; precision: number };
};

/** A signed price quote: the total the server promises to charge. */
type Quote = {
  value: Money;
  display: DisplayValue;
  price: PriceBreakdown;
  fx: { from: string; to: string; rate: string; provider: string; source: string; retrieved_at: string; age_minutes: number } | null;
  quote: { token: string; expires_at: string; ttl_minutes: number; revalidation: string };
  /** The finish this quote was priced for — what the card will be issued in. */
  denomination?: { theme_key: string; theme_is_default: boolean; theme: StoreTheme };
  charge: {
    currency: string;
    formatted_amount: string;
    amount_minor_units: string;
    wallet_currency: string | null;
    currency_matches_wallet: boolean;
    can_purchase: boolean;
    reason: string | null;
  };
};

type PurchaseResult = {
  status: string;
  order: { id: number; order_number: string; status: string; total_amount: number; currency: string; paid_at: string | null; receipt_url: string };
  purchase: {
    face_value: number;
    currency: string;
    formatted_value: string;
    recipient_name: string | null;
    recipient_email: string | null;
    message: string | null;
    region_code: string;
    /** The finish the card was actually issued in. */
    theme_key?: string;
    theme?: { key: string; name: string; description: string };
    theme_is_default?: boolean;
    finish_note?: string;
    /** The recorded money: card value vs amount charged, with the rate used. */
    pricing: {
      value: Money;
      charge: Money;
      charge_minor_units: string;
      components: { platform_fee: Money; tax: Money; conversion_charge: Money };
      platform_fee_bps: number;
      conversion_markup_bps: number;
      display: { currency: string; value: Money } | null;
      fx: { from: string; to: string; rate: string; provider: string | null; retrieved_at: string | null } | null;
      note: string;
    };
  };
  card: {
    card_id: number;
    serial: string | null;
    status: string;
    value: { amount: number; currency: string; formatted: string };
    balance: { amount: number; formatted: string };
    theme: { key: string; name: string; description: string };
    expiry_label: string;
    region: { code: string; name: string; restriction_note: string | null };
    order: { order_number: string | null; paid_at: string | null };
    front_image_url: string;
    back_image_url: string;
    qr: { payload: string | null; image_url: string };
    barcode: { image_url: string };
    redemption_instructions: string[];
    support_url: string;
    credentials: { reveal_required: boolean; endpoint: string; pin_required: boolean };
    gift: { recipient_name: string | null; recipient_email: string | null; sender_name: string | null; message: string | null };
  } | null;
};

function token(): string | null {
  try { return localStorage.getItem('wmpc_access_token'); } catch { return null; }
}

function authHeaders(): Record<string, string> {
  const t = token();
  return t ? { Authorization: `Bearer ${t}` } : {};
}

async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API}/gift-cards/store${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...authHeaders(), ...(init.headers as Record<string, string> | undefined) },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = body?.error?.message ?? 'Something went wrong. Please try again.';
    const code = body?.error?.code ?? 'ERROR';
    throw Object.assign(new Error(message), { code });
  }
  return body.data as T;
}

/** Authenticated images must be fetched with the session, so render as blobs. */
function AuthedImage({ src, alt, className }: { src: string; alt: string; className?: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let revoked: string | null = null;
    let active = true;
    (async () => {
      try {
        const res = await fetch(`${API}${src.replace(/^\/api\/v1/, '')}`, { headers: authHeaders() });
        if (!res.ok) throw new Error('image');
        const blob = await res.blob();
        const objectUrl = URL.createObjectURL(blob);
        revoked = objectUrl;
        if (active) setUrl(objectUrl);
      } catch {
        if (active) setFailed(true);
      }
    })();
    return () => { active = false; if (revoked) URL.revokeObjectURL(revoked); };
  }, [src]);
  if (failed) return <div className={`grid place-items-center rounded-xl border border-dashed border-slate-300 bg-slate-50 text-[11px] text-slate-500 ${className ?? ''}`}>Artwork unavailable</div>;
  if (!url) return <div className={`animate-pulse rounded-xl bg-slate-200/70 ${className ?? ''}`} />;
  // Intrinsic sizing (w-full / fixed h-w squares) and possible blob: URLs:
  // a raw img is the correct treatment here.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt={alt} className={className} />;
}

export default function GiftCardStore() {
  const [catalogue, setCatalogue] = useState<Catalogue | null>(null);
  const [themes, setThemes] = useState<StoreTheme[]>(FALLBACK_THEMES);
  // Seed from the visitor's shopping country so the page is never rendered
  // (server-side included) with someone else's regional currency.
  const localization = useLocalization();
  const [country, setCountry] = useState<string>(localization.country);
  const [currency, setCurrency] = useState<string>(localization.currency);
  /**
   * Presentation only. Values are SHOWN in this currency; the card is still
   * issued, charged and redeemed in its own currency, and the server says so
   * on every converted figure (rate, provider, timestamp).
   */
  const [displayCurrency, setDisplayCurrency] = useState<string>('');
  const [quote, setQuote] = useState<Quote | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  /**
   * The premium finish the buyer chose. `null` means "this denomination's own
   * configured default", so a new page session always starts from the current
   * administrator defaults and switching denomination never carries a finish
   * across to a card that was not offered in it.
   */
  const [finishKey, setFinishKey] = useState<string | null>(null);
  const [showBack, setShowBack] = useState(false);
  const [maximise, setMaximise] = useState<'front' | 'back' | null>(null);
  const [recipientName, setRecipientName] = useState('');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [senderName, setSenderName] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PurchaseResult | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const [wallet, setWallet] = useState<{ currency: string; balance: number } | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const loadCatalogue = useCallback(async (nextCountry?: string, nextCurrency?: string, nextDisplayCurrency?: string) => {
    try {
      const requested = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
      const params = new URLSearchParams();
      if (requested.get('country')) params.set('country', requested.get('country')!);
      if (requested.get('currency')) params.set('currency', requested.get('currency')!);
      if (nextCountry) params.set('country', nextCountry);
      const chosenCurrency = nextCurrency ?? currency;
      if (nextCurrency === '') params.delete('currency');
      else if (chosenCurrency) params.set('currency', chosenCurrency);
      if (nextDisplayCurrency ?? displayCurrency) params.set('displayCurrency', (nextDisplayCurrency ?? displayCurrency)!);
      const data = await api<Catalogue>(`/catalogue?${params.toString()}`);
      // Never let a malformed payload reach state: setCatalogue ran before
      // the buyer dereferences below, so an array-shaped body poisoned the
      // catalogue and white-screened the page (restrictions/fx are
      // dereferenced unguarded in render). Treat it as a load failure.
      if (!data || typeof data !== 'object' || Array.isArray(data) || !data.buyer || !data.fx || !Array.isArray(data.denominations) || !Array.isArray(data.restrictions)) {
        throw new Error('Gift-card catalogue is unavailable right now. Please try again.');
      }
      setCatalogue(data);
      setThemes(data.themes);
      setCountry(data.buyer.country);
      setCurrency(data.buyer.selected_currency);
      const requestedId = Number(requested.get('denominationId'));
      setSelectedId((prev) => (data.denominations.some((d) => d.id === prev) ? prev : data.denominations.some(d => d.id === requestedId) ? requestedId : data.denominations[0]?.id ?? null));
      // A withdrawn or no-longer-approved finish is dropped, not silently kept.
      setFinishKey((prev) => {
        if (!prev) return prev;
        const stillApproved = data.denominations.some(
          (d) => d.theme.key === prev || d.alternate_themes.some((t) => t.key === prev),
        );
        return stillApproved ? prev : null;
      });
    } catch (e) {
      setError((e as Error).message);
    }
  }, [currency, displayCurrency]);

  useEffect(() => {
    setSignedIn(Boolean(token()));
    void loadCatalogue();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!signedIn) return;
    (async () => {
      try {
        const res = await fetch(`${API}/wallet`, { headers: authHeaders() });
        const body = await res.json().catch(() => ({}));
        if (res.ok && body?.data) {
          setWallet({ currency: body.data.currency ?? 'NGN', balance: Number(body.data.availableBalance ?? body.data.balance ?? 0) });
        }
      } catch { /* wallet is optional context */ }
    })();
  }, [signedIn, refreshKey]);

  const denominations = useMemo(() => catalogue?.denominations ?? [], [catalogue]);
  const selected = useMemo(() => denominations.find((d) => d.id === selectedId) ?? denominations[0] ?? null, [denominations, selectedId]);

  /** Every finish this denomination may be issued in (already filtered server-side to what is available). */
  const approvedFinishes = useMemo<StoreTheme[]>(
    () => (selected ? [selected.theme, ...selected.alternate_themes.filter((t) => t.key !== selected.theme.key)] : []),
    [selected],
  );
  /** The finish currently on screen — and the one that will be issued. */
  const activeFinishKey = useMemo(() => {
    if (!selected) return null;
    return finishKey && approvedFinishes.some((t) => t.key === finishKey) ? finishKey : selected.default_theme_key;
  }, [selected, finishKey, approvedFinishes]);
  const selectedTheme = useMemo(
    () => approvedFinishes.find((t) => t.key === activeFinishKey) ?? selected?.theme ?? themes[0] ?? FALLBACK_THEMES[0],
    [approvedFinishes, activeFinishKey, selected, themes],
  );
  const finishIsDefault = !selected || activeFinishKey === selected.default_theme_key;
  /** Artwork for the finish on screen; the default keeps its clean, cacheable URL. */
  const artworkUrl = useCallback(
    (side: 'front' | 'back') => {
      if (!selected) return '';
      const base = `${API}/gift-cards/store/designs/${selected.id}/${side}.png`;
      return activeFinishKey && activeFinishKey !== selected.default_theme_key
        ? `${base}?theme=${encodeURIComponent(activeFinishKey)}`
        : base;
    },
    [selected, activeFinishKey],
  );
  /** Selecting a denomination resets to its own configured finish and front face. */
  const selectDenomination = useCallback((id: number) => {
    setSelectedId(id);
    setFinishKey(null);
    setShowBack(false);
  }, []);
  const walletMatches = !wallet || !selected ? true : wallet.currency === selected.currency;
  // The live quote is authoritative for what will be charged; the catalogue's
  // own breakdown is the fallback before a quote arrives.
  const price = quote?.price ?? selected?.price ?? null;
  const display = quote?.display ?? selected?.display ?? null;
  // Compared in integer minor units, never as floats: the button is disabled on
  // the exact figure the server will charge.
  const walletCovers = !wallet || !price
    ? true
    : toMinorUnits(wallet.balance, wallet.currency) >= toMinorUnits(price.total.amount, price.currency);

  /**
   * Ask the server for a signed quote: the exact total, the rate behind any
   * converted figure, and a token the purchase re-validates against. Fetched
   * whenever the selected card or the display currency changes, and again
   * immediately before paying, so the buyer is never charged a price they were
   * not shown.
   */
  const loadQuote = useCallback(async (denominationId: number, nextDisplayCurrency: string, nextThemeKey?: string | null) => {
    if (!signedIn) { setQuote(null); return null; }
    try {
      // The server validates the quote inputs from the JSON body (not the query string).
      // Sending them as query parameters made every quote fail with 400, so no signed
      // quote token was ever issued and the purchase went through without its price check.
      const body: Record<string, string | number> = { denominationId };
      if (country) body.country = country;
      if (nextDisplayCurrency) body.displayCurrency = nextDisplayCurrency;
      // Priced for the finish on screen, so the summary cannot drift from the preview.
      if (nextThemeKey) body.themeKey = nextThemeKey;
      const data = await api<Quote>('/quote', { method: 'POST', body: JSON.stringify(body) });
      setQuote(data);
      return data;
    } catch {
      // A quote failure is not fatal: the purchase re-computes server-side and
      // refuses to charge more than quoted. Show the catalogue price meanwhile.
      setQuote(null);
      return null;
    }
  }, [signedIn, country]);

  // Instant refresh: the quote is re-fetched the moment the denomination, the
  // display currency or the chosen finish changes — no page reload involved.
  useEffect(() => {
    if (!selected) return;
    void loadQuote(selected.id, displayCurrency, activeFinishKey);
  }, [selected?.id, displayCurrency, activeFinishKey, loadQuote]); // eslint-disable-line react-hooks/exhaustive-deps

  const changeCountry = async (code: string) => {
    setCountry(code);
    setCurrency('');
    await loadCatalogue(code, '');
  };

  const changeCurrency = async (code: string) => {
    setCurrency(code);
    await loadCatalogue(country, code);
  };

  const changeDisplayCurrency = async (code: string) => {
    setDisplayCurrency(code);
    await loadCatalogue(country, currency, code);
  };

  const purchase = async () => {
    if (!selected) return;
    setBusy(true);
    setError(null);
    try {
      const idempotencyKey = `web-${selected.id}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      // Re-quote at the moment of payment: rates move, and the buyer must pay
      // the price they are looking at, not one from an earlier fetch.
      const fresh = await loadQuote(selected.id, displayCurrency, activeFinishKey);
      const data = await api<PurchaseResult>('/purchase', {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify({
          denominationId: selected.id,
          country: country || undefined,
          recipientName: recipientName.trim() || undefined,
          recipientEmail: recipientEmail.trim() || undefined,
          senderName: senderName.trim() || undefined,
          message: message.trim() || undefined,
          idempotencyKey,
          displayCurrency: displayCurrency || undefined,
          quoteToken: fresh?.quote.token,
          expectedChargeAmount: fresh?.price.total.amount,
          // The finish on screen is the finish the card is issued in.
          themeKey: activeFinishKey ?? undefined,
        }),
      });
      setResult(data);
      setRefreshKey((k) => k + 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      const err = e as Error & { code?: string };
      if (err.code === 'UNAUTHORIZED') setError('Please sign in to buy a WMPC Gift Card.');
      else if (err.code === 'PRICE_CHANGED' || err.code === 'QUOTE_EXPIRED' || err.code === 'QUOTE_MISMATCH') {
        // The server refused to charge a price the buyer was not shown.
        setError(`${err.message} The price has been refreshed — please review it and confirm again.`);
        void loadQuote(selected.id, displayCurrency, activeFinishKey);
      } else setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (error && !catalogue) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800">
        <p className="font-bold">We could not load the gift card store.</p>
        <p className="mt-1 text-xs">{error}</p>
        <button type="button" onClick={() => { setError(null); void loadCatalogue(); }} className="mt-3 rounded-lg bg-rose-700 px-4 py-2 text-xs font-bold text-white">Retry</button>
      </div>
    );
  }

  if (result?.card) {
    return <PurchaseConfirmation result={result} onDone={() => { setResult(null); setRecipientEmail(''); setRecipientName(''); setMessage(''); }} theme={findTheme(themes, result.card.theme.key)} onChanged={() => setRefreshKey((k) => k + 1)} />;
  }

  return (
    <div className="space-y-6">
      {/* ---------------- hero ---------------- */}
      <section className="overflow-hidden rounded-3xl border border-slate-800 bg-slate-950 p-6 text-white sm:p-8">
        <div className="grid gap-6 lg:grid-cols-[1.05fr_1fr] lg:items-center">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.24em] text-amber-300">WMPC Gift Card</p>
            <h2 className="mt-2 text-2xl font-black leading-tight sm:text-3xl">Seven finishes. Every denomination. One marketplace.</h2>
            <p className="mt-3 max-w-xl text-xs leading-6 text-slate-300">
              A premium digital gift card issued by WINDELS Marketplace Community. Choose the market and currency that matches
              where the card will be spent — each card is issued in that currency and redeemable in that region only.
              Your card arrives instantly in your WMPC account once payment is confirmed.
            </p>
            <div className="mt-4 flex flex-wrap gap-2 text-[10px] font-bold">
              {['Instant delivery', 'Front & back artwork', 'Secure code reveal', 'Instant balance redemption'].map((label) => (
                <span key={label} className="rounded-full bg-white/10 px-3 py-1.5 ring-1 ring-white/20">{label}</span>
              ))}
            </div>
          </div>
          <div className="mx-auto w-full max-w-sm">
            <GiftCardVisual
              theme={selected ? selectedTheme : findTheme(themes, 'BLACK_GOLD_VIP')}
              amount={selected?.value.amount ?? ''}
              currency={selected?.currency ?? (localization.currency || '')}
              recipientName={recipientName || null}
              serial={null}
              status="PREVIEW"
            />
          </div>
        </div>
      </section>

      {/* ---------------- region + currency ---------------- */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">Where will this card be used?</h3>
            <p className="mt-1 text-[11px] text-slate-600">
              Your card is issued in the currency of the country you pick. It cannot be converted into another currency automatically.
            </p>
          </div>
          {wallet && (
            <span className="rounded-full bg-slate-100 px-3 py-1.5 text-[10px] font-bold text-slate-700">
              Wallet: {formatValue(wallet.balance, wallet.currency)}
            </span>
          )}
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="text-[11px] font-bold text-slate-700">
            Country / region
            <select
              value={country}
              onChange={(e) => void changeCountry(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900"
            >
              {(catalogue?.regions ?? COUNTRY_FALLBACKS.map((c) => ({ ...c, region: '', purchase_enabled: true, redemption_enabled: true, restriction_note: null }))).map((r) => (
                <option key={r.country_code} value={r.country_code} disabled={!r.purchase_enabled}>
                  {r.country_name} · {r.currency}{r.purchase_enabled ? '' : ' (unavailable)'}
                </option>
              ))}
            </select>
          </label>
          <label className="text-[11px] font-bold text-slate-700">
            Currency
            <select
              aria-label="Gift card currency"
              value={currency || catalogue?.buyer.selected_currency || ''}
              onChange={(e) => void changeCurrency(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900"
            >
              {(catalogue?.currencies ?? []).filter((c) => c.available).map((c) => (
                <option key={c.code} value={c.code}>{c.code} · {c.symbol}</option>
              ))}
            </select>
          </label>
          <label className="text-[11px] font-bold text-slate-700">
            Show values in <span className="font-normal text-slate-500">(display only)</span>
            <select
              value={displayCurrency || catalogue?.buyer.selected_currency || ''}
              onChange={(e) => void changeDisplayCurrency(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900"
            >
              {(catalogue?.currencies ?? []).filter((c) => c.supported).map((c) => (
                <option key={c.code} value={c.code}>{c.code} · {c.symbol}</option>
              ))}
            </select>
          </label>
        </div>
        {catalogue && (
          <ul className="mt-3 space-y-1 text-[11px] leading-5 text-slate-600">
            {catalogue.restrictions.map((line) => <li key={line}>• {line}</li>)}
            {catalogue.fx.display_rate && (
              <li>
                • Values shown in {catalogue.fx.display_currency} are converted at {catalogue.fx.display_rate.rate}{' '}
                {catalogue.fx.display_rate.to} per {catalogue.fx.display_rate.from} (source: {catalogue.fx.display_rate.provider},
                retrieved {new Date(catalogue.fx.display_rate.retrieved_at).toLocaleString()}). They are for reference only —
                your card is issued and charged in {catalogue.buyer.selected_currency}.
              </li>
            )}
            {catalogue.fx.unavailable_currencies.length > 0 && (
              <li className="font-semibold text-amber-700">• {catalogue.fx.notice}</li>
            )}
          </ul>
        )}
      </section>

      {/* ---------------- denominations ---------------- */}
      <section>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">Choose your denomination</h3>
            <p className="mt-1 text-[11px] text-slate-600">Each denomination has its own default premium finish. Administrators can approve alternatives.</p>
          </div>
          <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500">{denominations.length} available</p>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {denominations.map((d) => {
            const active = d.id === selected?.id;
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => selectDenomination(d.id)}
                aria-pressed={active}
                className={`group rounded-2xl border p-2.5 text-left transition ${active ? 'border-slate-900 bg-slate-50 shadow-md' : 'border-slate-200 bg-white hover:border-slate-400 hover:shadow-sm'}`}
              >
                <GiftCardVisual theme={d.theme} amount={d.value.amount} currency={d.currency} />
                <div className="mt-2.5 flex items-start justify-between gap-2 px-0.5">
                  <div>
                    {/* The card's own value, in the currency it is issued in. */}
                    <p className="text-xs font-extrabold text-slate-900">{d.value.formatted} — {d.theme.name}</p>
                    {d.display.status === 'CONVERTED' && d.display.value && (
                      <p className="mt-0.5 text-[10px] font-bold leading-4 text-slate-700">
                        ≈ {d.display.value.formatted}
                        <span className="font-medium text-slate-500"> in {d.display.currency}</span>
                      </p>
                    )}
                    {d.display.status === 'UNAVAILABLE' && d.display.currency !== d.currency && (
                      <p className="mt-0.5 text-[10px] font-semibold leading-4 text-amber-700">
                        {d.display.currency} value unavailable — no current rate
                      </p>
                    )}
                    <p className="mt-0.5 text-[10px] leading-4 text-slate-600">{d.theme.description}</p>
                  </div>
                  <span className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border text-[9px] font-black ${active ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 text-transparent'}`} aria-hidden="true">✓</span>
                </div>
              </button>
            );
          })}
          {denominations.length === 0 && (
            <p className="rounded-xl border border-dashed border-slate-300 p-6 text-xs text-slate-500">
              No denominations are configured for this market yet.
            </p>
          )}
        </div>
      </section>

      {/* ---------------- preview + purchase ---------------- */}
      {selected && (
        <section className="grid gap-5 lg:grid-cols-[1fr_1fr]">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900">Front &amp; back design</h3>
              <div className="flex gap-1 rounded-full bg-slate-100 p-1">
                <button type="button" onClick={() => setShowBack(false)} className={`rounded-full px-3 py-1 text-[10px] font-bold ${!showBack ? 'bg-white shadow-sm' : 'text-slate-600'}`}>Front</button>
                <button type="button" onClick={() => setShowBack(true)} className={`rounded-full px-3 py-1 text-[10px] font-bold ${showBack ? 'bg-white shadow-sm' : 'text-slate-600'}`}>Back</button>
              </div>
            </div>
            <div className="mt-3">
              {showBack
                ? <GiftCardVisual theme={selectedTheme} amount={selected.value.amount} currency={selected.currency} side="back" serial={null} />
                : <GiftCardVisual theme={selectedTheme} amount={selected.value.amount} currency={selected.currency} recipientName={recipientName || null} message={message || null} />}
            </div>
            <button type="button" onClick={() => setMaximise(showBack ? 'back' : 'front')} className="mt-3 w-full rounded-lg border border-slate-300 px-3 py-2 text-[11px] font-bold text-slate-800 hover:bg-slate-50">
              View printed artwork (PNG)
            </button>
            {/* ---- premium finish: the denomination's own default, plus any
                   administrator-approved alternative the buyer may choose ---- */}
            <div className="mt-3 border-t border-slate-200 pt-3" data-testid="finish-picker">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-[11px] font-extrabold text-slate-900">Premium finish</h4>
                <span className={`rounded-full px-2 py-0.5 text-[9px] font-black uppercase tracking-[0.12em] ${finishIsDefault ? 'bg-slate-200 text-slate-700' : 'bg-emerald-100 text-emerald-800'}`}>
                  {finishIsDefault ? 'Default' : 'Approved alternative'}
                </span>
              </div>
              <p className="mt-1 text-[10px] leading-4 text-slate-600">{selectedTheme.description}</p>
              {approvedFinishes.length > 1 ? (
                <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Premium finish">
                  {approvedFinishes.map((t) => {
                    const active = t.key === activeFinishKey;
                    const isDefault = t.key === selected.default_theme_key;
                    // Only approved, still-available finishes are offered, and only
                    // when the administrator allows the customer to choose.
                    const selectable = isDefault || selected.finish_choice;
                    return (
                      <button
                        key={t.key}
                        type="button"
                        disabled={!selectable}
                        aria-pressed={active}
                        title={selectable ? t.description : 'This alternative is not currently selectable'}
                        onClick={() => setFinishKey(isDefault ? null : t.key)}
                        className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold transition disabled:cursor-not-allowed disabled:opacity-45 ${active ? 'border-slate-900 bg-slate-900 text-white shadow-sm' : 'border-slate-300 bg-white text-slate-700 hover:border-slate-500'}`}
                      >
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-black/10"
                          style={{ background: `linear-gradient(135deg, ${t.colors.gradient[0]}, ${t.colors.gradient[1] ?? t.colors.base})` }}
                          aria-hidden="true"
                        />
                        {t.name}
                        {isDefault && <span className={`text-[9px] font-black uppercase ${active ? 'text-white/70' : 'text-slate-500'}`}>default</span>}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="mt-1.5 text-[10px] text-slate-500">
                  This denomination is issued in {selectedTheme.name}. No alternative finishes are approved for it.
                </p>
              )}
              {!selected.finish_choice && approvedFinishes.length > 1 && (
                <p className="mt-1.5 text-[10px] text-slate-500">
                  Approved alternatives exist for this denomination but customer selection is currently switched off.
                </p>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="text-sm font-extrabold text-slate-900">Personalise it</h3>
            <p className="mt-1 text-[11px] text-slate-600">Optional. Gift details appear on the card and in the recipient’s email — never the card code.</p>
            <div className="mt-3 grid gap-3">
              <label className="text-[11px] font-bold text-slate-700">
                Recipient name
                <input value={recipientName} maxLength={60} onChange={(e) => setRecipientName(e.target.value)} placeholder="e.g. Ada" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium" />
              </label>
              <label className="text-[11px] font-bold text-slate-700">
                Recipient email (to send it as a gift)
                <input value={recipientEmail} type="email" maxLength={160} onChange={(e) => setRecipientEmail(e.target.value)} placeholder="friend@example.com" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium" />
              </label>
              <label className="text-[11px] font-bold text-slate-700">
                Your name
                <input value={senderName} maxLength={60} onChange={(e) => setSenderName(e.target.value)} placeholder="Shown as the sender" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium" />
              </label>
              <label className="text-[11px] font-bold text-slate-700">
                Message <span className="font-normal text-slate-500">({message.length}/280)</span>
                <textarea value={message} maxLength={280} rows={2} onChange={(e) => setMessage(e.target.value)} placeholder="Happy birthday — enjoy something special." className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium" />
              </label>
            </div>

            <div className="mt-4 rounded-xl bg-slate-50 p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-700">{selected.value.formatted} {selected.currency} card</span>
                <span className="font-black text-slate-900">{price ? price.total.formatted : selected.value.formatted}</span>
              </div>
              {/* The finish being bought — the same one the preview is showing. */}
              <div className="mt-1.5 flex items-center justify-between text-[11px]" data-testid="finish-summary">
                <span className="font-bold text-slate-700">Premium finish</span>
                <span className="font-black text-slate-900">
                  {selectedTheme.name}
                  <span className={`ml-1.5 rounded-full px-2 py-0.5 text-[9px] font-black uppercase tracking-wide ${finishIsDefault ? 'bg-slate-200 text-slate-700' : 'bg-emerald-100 text-emerald-800'}`}>
                    {finishIsDefault ? 'default' : 'approved alternative'}
                  </span>
                </span>
              </div>

              {/* Value, fees, tax and total — each on its own line, so the amount
                  charged is never confused with the value the card holds. */}
              {price && (
                <dl className="mt-2 space-y-1 text-[10px] leading-4">
                  {price.lines.map((line) => (
                    <div key={line.key} className="flex items-center justify-between gap-2">
                      <dt className={line.key === 'FACE_VALUE' ? 'font-bold text-slate-700' : 'text-slate-600'}>
                        {line.label}
                        {line.bps ? ` · ${(line.bps / 100).toFixed(2)}%` : ''}
                      </dt>
                      <dd className={line.key === 'FACE_VALUE' ? 'font-bold text-slate-800' : 'font-semibold text-slate-700'}>
                        {line.amount.formatted}
                      </dd>
                    </div>
                  ))}
                  <div className="flex items-center justify-between gap-2 border-t border-slate-200 pt-1">
                    <dt className="font-black text-slate-900">Total charged ({price.currency})</dt>
                    <dd className="font-black text-slate-900">{price.total.formatted}</dd>
                  </div>
                </dl>
              )}
              {price?.tax_status === 'RESOLVED_AT_CHECKOUT' && (
                <p className="mt-1 text-[10px] leading-4 text-slate-600">Tax is calculated at checkout and shown before you confirm.</p>
              )}
              <p className="mt-1 text-[10px] leading-4 text-slate-600">
                Charged once from your WMPC Wallet in {selected.currency}. The card keeps its {selected.value.formatted} value
                and is issued only after payment is confirmed.
              </p>

              {/* A converted figure is labelled as one, with the rate, its source
                  and when it was retrieved — never presented as the price. */}
              {display && display.status === 'CONVERTED' && display.value && (
                <p className="mt-2 rounded-lg bg-white px-2 py-1.5 text-[10px] leading-4 text-slate-700 ring-1 ring-slate-200">
                  <span className="font-black text-slate-900">≈ {display.value.formatted}</span> in {display.currency}
                  {display.fx && (
                    <>
                      {' '}at {display.fx.rate} {display.fx.to}/{display.fx.from}
                      <span className="block text-slate-500">
                        Rate from {display.fx.provider} ({display.fx.source}), retrieved {new Date(display.fx.retrieved_at).toLocaleString()}
                        {display.fx.markup_bps > 0 ? ` · includes a disclosed ${display.fx.markup_bps / 100}% conversion charge` : ''}
                      </span>
                    </>
                  )}
                  <span className="mt-0.5 block text-slate-600">
                    Reference only — you are charged {price ? price.total.formatted : selected.value.formatted} {selected.currency}.
                  </span>
                </p>
              )}
              {display && display.status === 'UNAVAILABLE' && display.notice && (
                <p className="mt-2 rounded-lg bg-amber-50 px-2 py-1.5 text-[10px] font-semibold leading-4 text-amber-800">
                  {display.notice}
                </p>
              )}
              {quote && (
                <p className="mt-2 text-[10px] leading-4 text-slate-500">
                  Price locked until {new Date(quote.quote.expires_at).toLocaleTimeString()} — WMPC re-checks this exact total
                  when you pay and will not charge more.
                </p>
              )}
              {wallet && !walletMatches && (
                <p className="mt-2 rounded-lg bg-amber-50 px-2 py-1.5 text-[10px] font-semibold text-amber-800">
                  Your wallet is in {wallet.currency}. Choose a {wallet.currency} card, or fund a {selected.currency} wallet first.
                </p>
              )}
              {wallet && walletMatches && !walletCovers && (
                <p className="mt-2 rounded-lg bg-amber-50 px-2 py-1.5 text-[10px] font-semibold text-amber-800">
                  Wallet balance {formatValue(wallet.balance, wallet.currency)} — you need {price ? price.total.formatted : selected.value.formatted} to buy this card.
                </p>
              )}
            </div>

            {error && <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-[11px] font-semibold text-rose-800">{error}</p>}

            {signedIn ? (
              <button
                type="button"
                onClick={() => void purchase()}
                disabled={busy || !walletMatches || !walletCovers}
                className="mt-4 w-full rounded-xl bg-slate-950 px-4 py-3 text-xs font-black uppercase tracking-[0.14em] text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600"
              >
                {busy ? 'Confirming payment…' : `Buy for ${price ? price.total.formatted : selected.value.formatted}`}
              </button>
            ) : (
              <Link href="/login?next=/gift-cards" className="mt-4 block w-full rounded-xl bg-slate-950 px-4 py-3 text-center text-xs font-black uppercase tracking-[0.14em] text-white hover:bg-slate-800">
                Sign in to buy
              </Link>
            )}
            <p className="mt-2 text-center text-[10px] text-slate-500">Secure checkout · WMPC Wallet · Instant digital delivery</p>
          </div>
        </section>
      )}

      {/* The same full-size viewer every product surface uses, showing the
          real front/back artwork PNGs from the public preview endpoint — so a
          customer inspecting a finish gets the reference layout here too. */}
      {maximise && selected && (
        <ProductImageLightbox
          media={[
            { kind: 'image', src: artworkUrl('front') },
            { kind: 'image', src: artworkUrl('back') },
          ]}
          index={maximise === 'back' ? 1 : 0}
          alt={`${selected.value.formatted} ${selectedTheme.name} gift card`}
          onIndexChange={(at) => setMaximise(at === 1 ? 'back' : 'front')}
          onClose={() => setMaximise(null)}
        />
      )}

      <MyGiftCards key={refreshKey} signedIn={signedIn} themes={themes} />
    </div>
  );
}

function PurchaseConfirmation({ result, theme, onDone, onChanged }: { result: PurchaseResult; theme: StoreTheme; onDone: () => void; onChanged: () => void }) {
  const card = result.card!;
  // The money actually recorded against this purchase: card value, the amount
  // charged, the fee/tax components and the rate behind any converted figure.
  const pricing = result.purchase.pricing;
  return (
    <div className="space-y-5">
      <section className="rounded-3xl border border-emerald-200 bg-emerald-50 p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.22em] text-emerald-800">Payment confirmed</p>
            <h2 className="mt-1 text-2xl font-black text-emerald-950">Your {card.value.formatted} WMPC Gift Card is ready</h2>
            <p className="mt-1 text-xs text-emerald-900">
              Order {result.order.order_number} · serial {card.serial} · {card.expiry_label}
            </p>
          </div>
          <button type="button" onClick={onDone} className="rounded-lg bg-emerald-900 px-4 py-2 text-[11px] font-bold text-white">Buy another card</button>
        </div>
      </section>

      <section className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="text-sm font-extrabold text-slate-900">Front &amp; back artwork</h3>
          <div className="grid gap-3">
            <figure>
              <AuthedImage src={card.front_image_url} alt={`${card.value.formatted} gift card front`} className="w-full rounded-xl ring-1 ring-slate-200" />
              <figcaption className="mt-1 text-[10px] font-semibold text-slate-500">Front · {card.theme.name}</figcaption>
            </figure>
            <figure>
              <AuthedImage src={card.back_image_url} alt={`${card.value.formatted} gift card back`} className="w-full rounded-xl ring-1 ring-slate-200" />
              <figcaption className="mt-1 text-[10px] font-semibold text-slate-500">Back · code and PIN masked on the artwork</figcaption>
            </figure>
          </div>
          <div className="flex flex-wrap gap-2">
            <a href={card.front_image_url} download={`${card.serial}-front.png`} onClick={(e) => { e.preventDefault(); void download(card.front_image_url, `${card.serial}-front.png`); }} className="rounded-lg border border-slate-300 px-3 py-2 text-[11px] font-bold text-slate-800">Download front</a>
            <a href={card.back_image_url} download={`${card.serial}-back.png`} onClick={(e) => { e.preventDefault(); void download(card.back_image_url, `${card.serial}-back.png`); }} className="rounded-lg border border-slate-300 px-3 py-2 text-[11px] font-bold text-slate-800">Download back</a>
            <Link href={`/gift-cards/card/${card.serial}?id=${card.card_id}`} className="rounded-lg bg-slate-950 px-3 py-2 text-[11px] font-bold text-white">Open secure card view</Link>
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="text-sm font-extrabold text-slate-900">Card details</h3>
            <dl className="mt-3 space-y-2 text-[11px]">
              {([
                ['Value', `${card.value.formatted} ${card.value.currency}`],
                ['Amount charged', `${pricing.charge.formatted} ${pricing.charge.currency}`],
                // The finish the card was issued in, and whether the buyer kept
                // the denomination's default or chose an approved alternative.
                ['Premium finish', `${result.purchase.theme?.name ?? card.theme.name} — ${
                  result.purchase.theme_is_default === false ? 'approved alternative' : 'default for this denomination'
                }`],
                ...(pricing.components.platform_fee.minor_units !== '0'
                  ? [['Platform fee', pricing.components.platform_fee.formatted]]
                  : []),
                ...(pricing.components.tax.minor_units !== '0'
                  ? [['Tax', pricing.components.tax.formatted]]
                  : []),
                ...(pricing.components.conversion_charge.minor_units !== '0'
                  ? [['Conversion charge', pricing.components.conversion_charge.formatted]]
                  : []),
                ...(pricing.display
                  ? [['Shown as', `${pricing.display.value.formatted} (reference only)`]]
                  : []),
                ...(pricing.fx?.rate
                  ? [['Rate applied', `${pricing.fx.rate} ${pricing.fx.to}/${pricing.fx.from}${pricing.fx.provider ? ` · ${pricing.fx.provider}` : ''}`]]
                  : []),
                ['Status', card.status.replace(/_/g, ' ')],
                ['Serial number', card.serial ?? '—'],
                ['Order / receipt', result.order.order_number],
                ['Issued', card.order.paid_at ? new Date(card.order.paid_at).toLocaleString() : '—'],
                ['Expiry', card.expiry_label],
                ['Region', `${card.region.name} (${card.region.code})`],
                ['Recipient', card.gift.recipient_name ?? 'You'],
              ] as Array<[string, string]>).map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3 border-b border-slate-100 pb-1.5 last:border-0">
                  <dt className="font-semibold text-slate-500">{k}</dt>
                  <dd className="text-right font-bold text-slate-900">{v}</dd>
                </div>
              ))}
            </dl>
            {result.purchase.finish_note && (
              <p data-testid="issued-finish-note" className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-[10px] leading-4 text-slate-600">{result.purchase.finish_note}</p>
            )}
            {card.region.restriction_note && <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-[10px] leading-4 text-slate-600">{card.region.restriction_note}</p>}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="text-sm font-extrabold text-slate-900">Verify &amp; redeem</h3>
            <div className="mt-3 flex items-center gap-3">
              <AuthedImage src={card.qr.image_url} alt="Gift card verification QR code" className="h-24 w-24 rounded-lg ring-1 ring-slate-200" />
              <div className="text-[10px] leading-4 text-slate-600">
                <p className="font-bold text-slate-900">Scan to verify</p>
                <p className="mt-1">The QR opens the official WMPC verification page for this card. It contains no card code or PIN.</p>
                {card.qr.payload && <p className="mt-1 break-all text-slate-500">{card.qr.payload}</p>}
              </div>
            </div>
            <h4 className="mt-4 text-[11px] font-extrabold text-slate-900">How to redeem</h4>
            <ol className="mt-1 list-decimal space-y-1 pl-4 text-[10px] leading-4 text-slate-600">
              {card.redemption_instructions.map((line) => <li key={line}>{line}</li>)}
            </ol>
            <p className="mt-3 text-[10px] text-slate-500">
              Your card code and PIN are never shown in this summary, an email, an image or a link. Reveal them from the secure card view when you are ready to spend.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="text-sm font-extrabold text-slate-900">Gift message</h3>
            {card.gift.message || card.gift.recipient_email ? (
              <div className="mt-2 rounded-xl bg-slate-50 p-3 text-[11px] text-slate-700">
                {card.gift.recipient_name && <p className="font-bold text-slate-900">For {card.gift.recipient_name}</p>}
                {card.gift.message && <p className="mt-1 italic">“{card.gift.message}”</p>}
                {card.gift.recipient_email && <p className="mt-2 text-[10px] text-slate-500">A secure claim link was emailed to {card.gift.recipient_email}.</p>}
              </div>
            ) : (
              <p className="mt-2 text-[11px] text-slate-600">This card was bought for you. Add it to your account below and reveal the code whenever you need it.</p>
            )}
          </div>
        </div>
      </section>

      <MyGiftCards signedIn themes={[theme]} onChanged={onChanged} />
    </div>
  );
}

async function download(path: string, filename: string) {
  const res = await fetch(`${API}${path.replace(/^\/api\/v1/, '')}`, { headers: authHeaders() });
  if (!res.ok) return;
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
