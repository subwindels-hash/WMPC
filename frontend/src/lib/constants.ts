export const APP_NAME = 'WINDELS';
export const APP_FULL_NAME = 'WINDELS MarketPlace Community';

export const ROLE_LABELS: Record<string, string> = {
  SUPER_ADMIN: 'Super Admin',
  ADMIN: 'Admin',
  CONTROL_ADMIN: 'Control Admin',
  LOGISTICS_COUNTRY_ADMIN: 'Logistics Country Admin',
  VENDOR: 'Vendor',
  CUSTOMER: 'Customer',
  DELIVERY: 'Delivery',
};

export const VENDOR_TYPE_LABELS: Record<string, string> = {
  GENERAL: 'General',
  FOOD: 'Food',
  DIGITAL: 'Digital',
  SERVICE: 'Service',
};

export const DASHBOARD_ROUTES: Record<string, string> = {
  SUPER_ADMIN: '/dashboard/super-admin',
  ADMIN: '/dashboard/admin',
  CONTROL_ADMIN: '/dashboard/control-admin',
  LOGISTICS_COUNTRY_ADMIN: '/admin/global-logistics',
  VENDOR: '/dashboard/vendor',
  CUSTOMER: '/dashboard',
  DELIVERY: '/dashboard/delivery',
};

export const PORTAL_ROUTES: Record<string, string> = {
  SUPER_ADMIN: '/super-admin',
  ADMIN: '/admin',
  CONTROL_ADMIN: '/control-admin',
  VENDOR: '/vendor',
  CUSTOMER: '/customer',
  DELIVERY: '/delivery',
};

export const PAYMENT_METHODS = [
  { value: 'WALLET', label: 'Wallet', icon: '💰' },
  { value: 'PAYSTACK', label: 'Paystack', icon: '💳' },
  { value: 'FLUTTERWAVE', label: 'Flutterwave', icon: '🏦' },
  { value: 'STRIPE', label: 'Stripe', icon: '💜' },
] as const;

import { formatMoney as formatSelectedCurrency, loadCurrency } from '@/components/sourcing-home/preferences';

export const API_URL = process.env.NEXT_PUBLIC_API_URL || '/api/v1';

export function formatNaira(amount: number): string {
  // API-backed optional fields can be absent even where the static contract
  // says `number`; never throw during rendering or turn missing money into 0.
  if (!Number.isFinite(amount)) return 'Price unavailable';
  const selected = loadCurrency();
  if (selected && selected !== 'NGN') {
    return formatSelectedCurrency(amount, selected);
  }
  return `₦${amount.toLocaleString('en-NG', { maximumFractionDigits: 2 })}`;
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' });
}
