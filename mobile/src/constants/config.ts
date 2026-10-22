import { Platform } from "react-native";
import Constants from "expo-constants";

/**
 * Runtime config for the WMPC mobile client.
 * Always points at the SAME backend as web / Telegram / WhatsApp.
 *
 * On web the app is served by whatever host publishes the bundle (the Expo dev
 * server, the design-preview server, or the built web export), so the default
 * must be SAME-ORIGIN `/api/v1`. A hard-coded `http://localhost:5000` made the
 * browser call the visitor's own machine: every request failed with "You
 * appear to be offline" whenever the page was not opened from localhost.
 * Native builds keep the absolute dev default and use EXPO_PUBLIC_API_URL in
 * every deployed environment.
 */
const extra = (Constants.expoConfig?.extra ?? {}) as Record<string, string>;
const isWeb = Platform.OS === "web";
const webOrigin =
  isWeb && typeof window !== "undefined" && window.location?.origin
    ? window.location.origin
    : "";

export const API_URL = process.env.EXPO_PUBLIC_API_URL
  ? process.env.EXPO_PUBLIC_API_URL
  : isWeb
    ? "/api/v1"
    : extra.apiUrl || "http://localhost:5000/api/v1";

export const WEB_BASE_URL = process.env.EXPO_PUBLIC_WEB_BASE_URL
  ? process.env.EXPO_PUBLIC_WEB_BASE_URL
  : isWeb && webOrigin
    ? webOrigin
    : extra.webBaseUrl || "http://localhost:3000";

export const WS_URL = process.env.EXPO_PUBLIC_WS_URL
  ? process.env.EXPO_PUBLIC_WS_URL
  : isWeb && webOrigin
    ? webOrigin
    : "http://localhost:5000";

export const DEEP_LINK_SCHEME = "wmpc";
export const TOKEN_KEY = "wmpc_access_token";
export const REFRESH_TOKEN_KEY = "wmpc_refresh_token";
export const TENANT_KEY = "wmpc_tenant_id";
export const CART_KEY = "wmpc_cart_v1";
export const LOCATION_KEY = "wmpc_delivery_location";
export const FEATURES_CACHE_KEY = "wmpc_platform_features";
export const FEATURES_CACHE_TTL_MS = 60_000;

export const PAYMENT_METHODS = [
  { value: "WALLET", label: "Wallet", icon: "💰" },
  { value: "PAYSTACK", label: "Paystack", icon: "💳" },
  { value: "FLUTTERWAVE", label: "Flutterwave", icon: "🏦" },
  { value: "STRIPE", label: "Stripe", icon: "💜" },
  { value: "BANK_TRANSFER", label: "Bank Transfer", icon: "🏧" },
] as const;
