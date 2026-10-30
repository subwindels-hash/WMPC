'use client';

import { formatValue, gradientCss, type StoreTheme } from './storeTheme';

// ============================================================
// CSS-rendered premium gift card face.
//
// Renders the EXACT theme tokens the issued artwork uses (metallic gradient,
// specular sheen, bevelled edge, foil accents) so the storefront preview and the
// delivered PNG are the same design. The face never shows a real code: values
// come from the masked identifiers the API returns (or the serial only).
// ============================================================

export interface GiftCardVisualProps {
  theme: StoreTheme;
  /**
   * Face value to print on the card. Pass the exact decimal string from the API
   * (`value.amount`); a `number` is accepted for legacy callers but the string
   * form is what keeps a converted or high-precision value pixel-exact.
   */
  amount: number | string;
  currency: string;
  productName?: string;
  serial?: string | null;
  recipientName?: string | null;
  message?: string | null;
  status?: string;
  side?: 'front' | 'back';
  className?: string;
}

export default function GiftCardVisual({
  theme,
  amount,
  currency,
  productName = 'WMPC Gift Card',
  serial,
  recipientName,
  message,
  status,
  side = 'front',
  className = '',
}: GiftCardVisualProps) {
  const c = theme.colors;
  const isVip = theme.key === 'BLACK_GOLD_VIP';
  const value = formatValue(amount, currency);

  return (
    <div
      className={`relative isolate overflow-hidden rounded-[22px] shadow-[0_18px_40px_-18px_rgba(15,23,42,0.65)] ring-1 ring-black/20 ${className}`}
      style={{ background: c.base, aspectRatio: '5 / 3' }}
      data-theme={theme.key}
      data-side={side}
    >
      {/* metal */}
      <div className="absolute inset-0" style={{ backgroundImage: gradientCss(theme) }} aria-hidden="true" />
      {/* specular sweep */}
      <div
        className="absolute inset-0 opacity-80"
        style={{ background: `linear-gradient(64deg, transparent 0%, ${c.sheen} 42%, transparent 62%, ${c.sheen.replace(/[\d.]+\)$/, '0.12)')} 78%, transparent 100%)` }}
        aria-hidden="true"
      />
      {/* bevel + inner rule */}
      <div className="absolute inset-[3px] rounded-[19px] ring-1" style={{ borderColor: c.edge, boxShadow: `inset 0 0 0 1px ${c.edge}55` }} aria-hidden="true" />
      {isVip && (
        <>
          <div className="absolute inset-x-[3px] top-[3px] h-[3px] rounded-full" style={{ background: `linear-gradient(90deg, transparent, ${c.accent}, ${c.accentAlt}, transparent)` }} aria-hidden="true" />
          <div className="absolute inset-x-[3px] bottom-[3px] h-[3px] rounded-full opacity-80" style={{ background: `linear-gradient(90deg, transparent, ${c.accent}, ${c.accentAlt}, transparent)` }} aria-hidden="true" />
        </>
      )}

      <div className="relative flex h-full flex-col justify-between p-4 sm:p-5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className="grid h-8 w-8 place-items-center rounded-lg text-[13px] font-black"
              style={{ color: c.ink, border: `1px solid ${c.accent}`, background: `${c.accent}22` }}
              aria-hidden="true"
            >
              W
            </span>
            <span className="leading-none">
              <span className="block text-[11px] font-black tracking-[0.24em]" style={{ color: c.ink }}>WMPC</span>
              <span className="mt-1 block text-[7px] font-semibold tracking-[0.18em]" style={{ color: c.mutedInk }}>
                WINDELS MARKETPLACE
              </span>
            </span>
          </div>
          <span
            className="rounded-full px-2 py-1 text-[7px] font-bold tracking-[0.16em]"
            style={{ color: c.ink, border: `1px solid ${c.accent}66`, background: `${c.accent}1f` }}
          >
            {side === 'front' ? 'DIGITAL GIFT CARD' : theme.name.toUpperCase()}
          </span>
        </div>

        {side === 'front' ? (
          <div>
            <p className="text-[8px] font-semibold tracking-[0.22em]" style={{ color: c.mutedInk }}>{productName.toUpperCase()}</p>
            <p className="mt-1 text-3xl font-black leading-none tracking-tight sm:text-4xl" style={{ color: c.ink }}>{value}</p>
            <p className="mt-1 text-[8px] font-semibold tracking-[0.2em]" style={{ color: c.mutedInk }}>
              {theme.name.toUpperCase()} · {currency}
            </p>
            <div className="mt-2 h-[2px] w-16 rounded-full" style={{ background: `linear-gradient(90deg, ${c.accent}, ${c.accentAlt})` }} aria-hidden="true" />
          </div>
        ) : (
          // The back mirrors the printed artwork: masked code, then the PIN and
          // serial a buyer needs. Panel ink used to be `panelInk` (near-black,
          // meant for print on a light plate), which rendered the text almost
          // invisible on every dark finish — it now uses the face ink tokens.
          <div className="space-y-1.5">
            <div className="rounded-lg px-2.5 py-2" style={{ background: `${c.edge}2b`, border: `1px solid ${c.edge}80` }}>
              <p className="text-[7px] font-semibold tracking-[0.2em]" style={{ color: c.mutedInk }}>GIFT CARD CODE (MASKED)</p>
              <p className="mt-0.5 text-[12px] font-black tracking-[0.14em]" style={{ color: c.ink }}>WMPC-••••-••••-••••</p>
              <p className="mt-0.5 text-[7px]" style={{ color: c.mutedInk }}>Revealed only in your secure WMPC account.</p>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <div className="rounded-lg px-2 py-1.5" style={{ background: `${c.edge}2b`, border: `1px solid ${c.edge}80` }}>
                <p className="text-[7px] font-semibold tracking-[0.18em]" style={{ color: c.mutedInk }}>PIN / SECURITY CODE</p>
                <p className="mt-0.5 text-[10px] font-black tracking-[0.3em]" style={{ color: c.ink }}>••••</p>
              </div>
              <div className="min-w-0 rounded-lg px-2 py-1.5" style={{ background: `${c.edge}2b`, border: `1px solid ${c.edge}80` }}>
                <p className="text-[7px] font-semibold tracking-[0.18em]" style={{ color: c.mutedInk }}>SERIAL NUMBER</p>
                <p className="mt-0.5 truncate text-[9px] font-bold tracking-[0.06em]" style={{ color: c.ink }}>{serial ?? 'WMPC-GC-••••••••'}</p>
              </div>
            </div>
          </div>
        )}

        <div className="flex items-end justify-between gap-2">
          <p className="text-[8px] font-semibold tracking-[0.14em]" style={{ color: c.mutedInk }}>
            {recipientName ? `FOR ${recipientName.toUpperCase()}` : 'REDEEMABLE ON THE WMPC MARKETPLACE'}
          </p>
          <div className="text-right">
            {status && <p className="text-[7px] font-bold tracking-[0.16em]" style={{ color: c.accent }}>{status.replace(/_/g, ' ')}</p>}
            <p className="mt-0.5 text-[7px] tracking-[0.12em]" style={{ color: c.mutedInk }}>{serial ?? 'WMPC-GC-••••••••'}</p>
          </div>
        </div>
        {message && side === 'front' && (
          <p className="mt-1 line-clamp-1 text-[8px] italic" style={{ color: c.mutedInk }}>{message}</p>
        )}
      </div>
    </div>
  );
}
