import { formatMoney as formatSelectedCurrency, loadCurrency } from '@/components/sourcing-home/preferences';

export function formatMoney(value: number | string, currency = 'NGN'): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return 'Price unavailable';
  const selected = loadCurrency();
  if (currency === 'NGN' && selected && selected !== 'NGN') {
    return formatSelectedCurrency(amount, selected);
  }
  try { return new Intl.NumberFormat('en-NG', { style: 'currency', currency, maximumFractionDigits: 2 }).format(amount); }
  catch { return `${currency} ${amount.toLocaleString('en-NG')}`; }
}
