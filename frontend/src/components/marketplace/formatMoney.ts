export function formatMoney(value: number | string, currency = 'NGN'): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return 'Price unavailable';
  try { return new Intl.NumberFormat('en-NG', { style: 'currency', currency, maximumFractionDigits: 2 }).format(amount); }
  catch { return `${currency} ${amount.toLocaleString('en-NG')}`; }
}
