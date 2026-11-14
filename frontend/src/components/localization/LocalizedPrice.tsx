'use client';

import { formatOriginalAmount, rateDisclosure } from '@/lib/money';
import { useMoney, useMoneySnapshot } from '@/lib/money/client';
import { useLocalizedPrice } from '@/components/localization/LocalizationProvider';

/**
 * Renders a price for the visitor — and only in the visitor's currency.
 *
 * The listing price an amount is recorded in is *not* shopping information, so
 * it is never printed next to the converted value: a UK shopper sees `£12.35`,
 * full stop. The original amount is still available through `variant="full"`,
 * which exists solely for vendor/admin screens where the seller's own money is
 * the subject.
 *
 * Conversion is delegated to the central money engine (server-resolved rate,
 * ISO 4217 precision, decimal arithmetic). If no rate exists the component says
 * so; it never falls back to printing another country's currency.
 */
export default function LocalizedPrice({
  amount,
  currency = 'NGN',
  className = '',
  secondaryClassName = 'text-[11px] font-normal text-slate-500',
  layout = 'inline',
  showCurrencyCode = false,
  variant = 'isolated',
}: {
  amount: number | string | null | undefined;
  /** Currency the amount is recorded in (the seller's listing currency). */
  currency?: string;
  className?: string;
  secondaryClassName?: string;
  layout?: 'inline' | 'stacked';
  /** Append the ISO code after the amount (used where symbols are ambiguous). */
  showCurrencyCode?: boolean;
  /**
   * `isolated` (default, every customer surface) — visitor currency only.
   * `full` — converted plus the seller's original; vendor/admin only.
   */
  variant?: 'isolated' | 'full';
}) {
  const money = useMoney();
  const snapshot = useMoneySnapshot();
  const sourceCurrency = (currency || 'NGN').toUpperCase();
  const converted = sourceCurrency !== snapshot.to;
  // The platform snapshot handles NGN ↔ visitor currency without another
  // request. A third listing currency (for example USD → GBP) uses the
  // server-batched arbitrary-pair conversion instead of becoming unavailable.
  const needsPairConversion = sourceCurrency !== snapshot.from && sourceCurrency !== snapshot.to;
  const pairPrice = useLocalizedPrice(amount ?? '', sourceCurrency, needsPairConversion);
  // Contract (LocalizationProvider): when the server cannot produce a pair
  // rate, show the seller's original amount — never invent a number, never
  // label a foreign amount in the visitor's currency.
  const primary = needsPairConversion ? (pairPrice.converted ?? pairPrice.original) : money(amount, sourceCurrency);
  const disclosure = converted
    ? needsPairConversion
      ? pairPrice.status === 'UNAVAILABLE' || !pairPrice.converted
        ? 'Converted price unavailable'
        : pairPrice.approximate
          ? 'Estimated conversion'
          : null
      : rateDisclosure(snapshot)
    : null;
  const title = converted
    ? `Converted from the listing price at ${(needsPairConversion ? pairPrice.rateProvider : snapshot.provider) ?? 'the platform rate'}${disclosure ? ` (${disclosure.toLowerCase()})` : ''}`
    : undefined;

  if (variant === 'full') {
    const original = formatOriginalAmount(amount, sourceCurrency, snapshot.locale);
    return (
      <span
        className="inline-flex max-w-full flex-col leading-tight"
        title={title}
        data-price-currency={snapshot.to}
      >
        <span className={className || undefined}>
          {primary}
          {showCurrencyCode && <span className="ml-1 text-[0.75em] font-normal text-slate-500">{snapshot.to}</span>}
        </span>
        {converted && (
          <span
            className={secondaryClassName || 'text-[11px] font-normal text-slate-500'}
            style={layout === 'inline' ? { display: 'inline' } : undefined}
          >
            listed {original}
          </span>
        )}
      </span>
    );
  }

  return (
    <span className={className || undefined} title={title} data-price-currency={snapshot.to}>
      {primary}
      {showCurrencyCode && <span className="ml-1 text-[0.75em] font-normal text-slate-500">{snapshot.to}</span>}
      {converted && disclosure && (
        <span className="ml-1 text-[0.75em] font-normal text-slate-500">{disclosure.toLowerCase()}</span>
      )}
    </span>
  );
}
