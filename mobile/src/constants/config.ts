import Constants from 'expo-constants';

/**
 * Runtime config for the WMPC mobile client.
 * Always points at the SAME backend as web / Telegram / WhatsApp.
 */
const extra = (Constants.expoConfig?.extra ?? {}) as Record<string, string>;

export const API_URL =
  process.env.EXPO_PUBLIC_API_URL ||
  extra.apiUrl ||
  'http://localhost:5000/api/v1';

export const WEB_BASE_URL =
  process.env.EXPO_PUBLIC_WEB_BASE_URL ||
  extra.webBaseUrl ||
  'http://localhost:3000';

/**
 * Demo mode. OFF unless explicitly switched on for a showcase build.
 *
 * The bundled DEMO_* catalogue contains invented products, prices, stock
 * levels, ratings and vendors. It must never stand in for real data in a
 * normal build: a customer who sees a fabricated product can try to buy
 * something that does not exist.
 */
export const DEMO_MODE =
  (process.env.EXPO_PUBLIC_DEMO_MODE || extra.demoMode || '').toString().toLowerCase() === 'true';

export const WS_URL = process.env.EXPO_PUBLIC_WS_URL || 'http://localhost:5000';

export const DEEP_LINK_SCHEME = 'wmpc';
export const TOKEN_KEY = 'wmpc_access_token';
export const REFRESH_TOKEN_KEY = 'wmpc_refresh_token';
export const TENANT_KEY = 'wmpc_tenant_id';
export const CART_KEY = 'wmpc_cart_v1';
export const LOCATION_KEY = 'wmpc_delivery_location';
export const FEATURES_CACHE_KEY = 'wmpc_platform_features';
export const FEATURES_CACHE_TTL_MS = 60_000;

export const PAYMENT_METHODS = [
  { value: 'WALLET', label: 'Wallet', icon: '💰' },
  { value: 'PAYSTACK', label: 'Paystack', icon: '💳' },
  { value: 'FLUTTERWAVE', label: 'Flutterwave', icon: '🏦' },
  { value: 'STRIPE', label: 'Stripe', icon: '💜' },
  { value: 'BANK_TRANSFER', label: 'Bank Transfer', icon: '🏧' },
] as const;
