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

import { formatMoney as formatLocalizedMoney } from '@/lib/money';

export const API_URL = process.env.NEXT_PUBLIC_API_URL || '/api/v1';

/**
 * Formats an amount recorded in NGN **for the visitor's own currency**.
 *
 * This is the single funnel the storefront uses for money, so strict currency
 * isolation holds everywhere: a UK shopper sees `£…`, a US shopper `$…`, a
 * Nigerian shopper `₦…`, and the listing currency never leaks into a customer
 * surface. The conversion itself happens in the central engine
 * (`lib/money`), which renders from a server-resolved rate snapshot — there is
 * no rate table and no arithmetic in the components.
 *
 * The name is kept for the ~70 existing call sites; treat it as
 * "format this NGN amount for the visitor".
 */
export function formatNaira(amount: number): string {
  // API-backed optional fields can be absent even where the static contract
  // says `number`; never throw during rendering or turn missing money into 0.
  if (!Number.isFinite(amount)) return 'Price unavailable';
  return formatLocalizedMoney(amount, { sourceCurrency: 'NGN' }) as string;
}

/**
 * Render an amount that is recorded in a given currency for the visitor.
 * `formatNaira` is the NGN shorthand; use this when the stored currency is
 * dynamic (order rows, gift cards, vendor payouts).
 */
export function formatPrice(amount: unknown, sourceCurrency: string | null | undefined): string {
  const numeric = typeof amount === 'number' ? amount : Number(amount);
  if (!Number.isFinite(numeric)) return 'Price unavailable';
  return formatLocalizedMoney(numeric, { sourceCurrency: (sourceCurrency ?? 'NGN').toUpperCase() }) as string;
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}
