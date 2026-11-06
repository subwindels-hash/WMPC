'use client';

import { useLocalization } from '@/components/localization/LocalizationProvider';
import { formatLocalizedAmount } from '@/components/localization/LocalizationProvider';

/**
 * Checkout disclosure: the amount and currency that will actually be charged.
 *
 * Shown next to — never instead of — the converted estimate. When the payment
 * provider does not settle the visitor's display currency, this is the only
 * figure that can be charged, and it says so explicitly.
 */
export default function ChargeCurrencyNotice({
  amount,
  currency = 'NGN',
  className = '',
  compact = false,
}: {
  amount: number;
  currency?: string;
  className?: string;
  compact?: boolean;
}) {
  const context = useLocalization();
  const charge = formatLocalizedAmount(amount, currency, context.locale, 2);
  const sameCurrency = context.currency === currency;
  const estimateCurrency = context.currency;

  return (
    <div
      className={`rounded-lg border px-3 py-2 text-xs leading-5 ${
        compact ? '' : 'bg-amber-50'
      } border-amber-200 text-amber-900 ${className}`.trim()}
      data-testid="charge-currency-notice"
    >
      <p className="font-semibold">
        You will be charged {charge} {currency}
      </p>
      {!sameCurrency && (
        <p className="mt-0.5 text-amber-800">
          Your card or wallet settles in {currency}. The {estimateCurrency} prices shown are estimates for
          comparison and may differ slightly at the moment of payment.
        </p>
      )}
      {sameCurrency && context.rates?.degraded && (
        <p className="mt-0.5 text-amber-800">
          Estimated prices currently use a published reference rate; the amount above is the final charge.
        </p>
      )}
    </div>
  );
}
