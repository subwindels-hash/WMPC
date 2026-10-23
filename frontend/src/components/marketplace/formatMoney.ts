import { formatAmountIn, formatListingPrice } from '@/components/sourcing-home/preferences';

/**
 * Payment-truthful money label: the amount formatted IN ITS OWN recorded
 * currency, never converted. Used on payment-bound labels (buy buttons,
 * cart/checkout payable lines, savings math) so the number shown is exactly
 * the amount and currency that will be charged.
 */
export function formatMoney(value: number | string, currency = 'NGN'): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return 'Price unavailable';
  try {
    return new Intl.NumberFormat('en-NG', { style: 'currency', currency, maximumFractionDigits: 2 }).format(amount);
  } catch {
    return formatAmountIn(amount, currency);
  }
}

/**
 * Display label for listing/order prices: the seller's original amount is
 * ALWAYS shown in its own currency, with a converted equivalent in the
 * viewer's display currency appended as a hint (server-recorded conversion
 * when available, else the shared display-only rate table). Converted values
 * are display-only — checkout and payments never read them.
 */
export function formatMoneyDisplay(value: number | string, currency = 'NGN'): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return 'Price unavailable';
  const view = formatListingPrice({ originalAmount: amount, originalCurrency: currency });
  return view.converted ? `${view.original} (≈ ${view.converted})` : view.original;
}
