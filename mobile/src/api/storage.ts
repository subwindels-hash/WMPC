/**
 * Secure / durable storage adapters for the WMPC mobile client.
 * Access + refresh tokens use expo-secure-store (Keychain / Keystore).
 * Non-sensitive caches use AsyncStorage.
 */
import * as SecureStore from "expo-secure-store";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  CART_KEY,
  LOCATION_KEY,
  REFRESH_TOKEN_KEY,
  TENANT_KEY,
  TOKEN_KEY,
} from "../constants/config";

async function secureGet(key: string): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    // Fallback for web / jest environments without secure store
    return AsyncStorage.getItem(key);
  }
}

async function secureSet(key: string, value: string): Promise<void> {
  try {
    await SecureStore.setItemAsync(key, value);
  } catch {
    await AsyncStorage.setItem(key, value);
  }
}

async function secureDelete(key: string): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(key);
  } catch {
    await AsyncStorage.removeItem(key);
  }
}

export async function getAccessToken(): Promise<string | null> {
  return secureGet(TOKEN_KEY);
}

export async function getRefreshToken(): Promise<string | null> {
  return secureGet(REFRESH_TOKEN_KEY);
}

export async function setTokens(
  accessToken: string,
  refreshToken: string,
): Promise<void> {
  await secureSet(TOKEN_KEY, accessToken);
  await secureSet(REFRESH_TOKEN_KEY, refreshToken);
}

export async function clearTokens(): Promise<void> {
  await secureDelete(TOKEN_KEY);
  await secureDelete(REFRESH_TOKEN_KEY);
}

export async function getTenantId(): Promise<string | null> {
  return AsyncStorage.getItem(TENANT_KEY);
}

export async function setTenantId(id: string): Promise<void> {
  await AsyncStorage.setItem(TENANT_KEY, id);
}

export async function loadCartJson(): Promise<string | null> {
  return AsyncStorage.getItem(CART_KEY);
}

export async function saveCartJson(json: string): Promise<void> {
  await AsyncStorage.setItem(CART_KEY, json);
}

export async function clearCartStorage(): Promise<void> {
  await AsyncStorage.removeItem(CART_KEY);
}

export interface DeliveryLocation {
  country: string;
  state?: string;
  city: string;
  addressLine?: string;
  label?: string;
}

export async function loadDeliveryLocation(): Promise<DeliveryLocation | null> {
  const raw = await AsyncStorage.getItem(LOCATION_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as DeliveryLocation;
  } catch {
    return null;
  }
}

export async function saveDeliveryLocation(
  loc: DeliveryLocation,
): Promise<void> {
  await AsyncStorage.setItem(LOCATION_KEY, JSON.stringify(loc));
}

/* ---- Checkout idempotency (mirrors frontend/src/lib/checkout.ts) ---- */

const CHECKOUT_KEY = "wmpc:checkoutKey";

export interface StoredCheckoutKey {
  signature: string;
  key: string;
}

export async function loadCheckoutKey(): Promise<StoredCheckoutKey | null> {
  try {
    const raw = await AsyncStorage.getItem(CHECKOUT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredCheckoutKey;
    return parsed && typeof parsed.key === "string" ? parsed : null;
  } catch {
    return null;
  }
}

export async function saveCheckoutKey(value: StoredCheckoutKey): Promise<void> {
  try {
    await AsyncStorage.setItem(CHECKOUT_KEY, JSON.stringify(value));
  } catch {
    /* storage unavailable — the server idempotency column still guards us */
  }
}

export async function clearCheckoutKeyStorage(): Promise<void> {
  try {
    await AsyncStorage.removeItem(CHECKOUT_KEY);
  } catch {
    /* ignored */
  }
}

/* ---- Display preferences (currency / language) ---- */

const PREFS_KEY = "wmpc:display_prefs";

export interface DisplayPrefs {
  currency: string;
  locale: string;
  /** ISO 3166-1 alpha-2 flag override (null = auto-detect). */
  countryCode?: string | null;
  /** True while currency/language/country still follow device detection. */
  followingDevice?: boolean;
}

export async function loadDisplayPrefs(): Promise<DisplayPrefs | null> {
  try {
    const raw = await AsyncStorage.getItem(PREFS_KEY);
    return raw ? (JSON.parse(raw) as DisplayPrefs) : null;
  } catch {
    return null;
  }
}

export async function saveDisplayPrefs(prefs: DisplayPrefs): Promise<void> {
  try {
    await AsyncStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    /* ignored */
  }
}

/* ---- Consented device history + account-backed recently viewed ---- */

const RECENT_KEY = "wmpc:browsing-history:v1";
const RECENT_CONSENT_KEY = "wmpc:browsing-history-consent:v1";
const RECENT_LIMIT = 24;

export type BrowsingHistoryConsent = "unknown" | "granted" | "denied";

export async function loadBrowsingHistoryConsent(): Promise<BrowsingHistoryConsent> {
  try {
    const value = await AsyncStorage.getItem(RECENT_CONSENT_KEY);
    return value === "granted" || value === "denied" ? value : "unknown";
  } catch {
    return "unknown";
  }
}

export async function saveBrowsingHistoryConsent(
  consent: Exclude<BrowsingHistoryConsent, "unknown">,
): Promise<void> {
  await AsyncStorage.setItem(RECENT_CONSENT_KEY, consent);
  if (consent === "denied") await AsyncStorage.removeItem(RECENT_KEY);
}

export async function loadRecentlyViewed(): Promise<number[]> {
  if ((await loadBrowsingHistoryConsent()) !== "granted") return [];
  try {
    const raw = await AsyncStorage.getItem(RECENT_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? [...new Set(parsed.map(Number).filter((id) => Number.isSafeInteger(id) && id > 0))].slice(0, RECENT_LIMIT)
      : [];
  } catch {
    return [];
  }
}

export async function rememberProductView(productId: number): Promise<void> {
  if (!Number.isSafeInteger(productId) || productId <= 0) return;
  if ((await loadBrowsingHistoryConsent()) !== "granted") return;
  try {
    const ids = await loadRecentlyViewed();
    const next = [productId, ...ids.filter((id) => id !== productId)].slice(0, RECENT_LIMIT);
    await AsyncStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    /* ignored */
  }
}

export async function clearRecentlyViewed(): Promise<void> {
  try {
    await AsyncStorage.removeItem(RECENT_KEY);
  } catch {
    /* ignored */
  }
}

/* ---- Checkout address (mobile convenience cache only) ---- */

const CHECKOUT_ADDRESS_KEY = "wmpc:checkoutAddress";

export interface CachedCheckoutAddress {
  fullName: string;
  address: string;
  city: string;
  state: string;
  country: string;
  phone: string;
}

export async function loadCheckoutAddress(): Promise<CachedCheckoutAddress | null> {
  try {
    const raw = await AsyncStorage.getItem(CHECKOUT_ADDRESS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedCheckoutAddress;
    return parsed && typeof parsed.address === "string" ? parsed : null;
  } catch {
    return null;
  }
}

export async function saveCheckoutAddress(
  value: CachedCheckoutAddress,
): Promise<void> {
  try {
    await AsyncStorage.setItem(CHECKOUT_ADDRESS_KEY, JSON.stringify(value));
  } catch {
    /* non-fatal: the order still carries the address to the backend */
  }
}

export async function clearCheckoutAddress(): Promise<void> {
  try {
    await AsyncStorage.removeItem(CHECKOUT_ADDRESS_KEY);
  } catch {
    /* ignored */
  }
}

/* ---- RFQ guest drafts (device-local, mirrors the web B2B RFQ form) ---- */

const RFQ_DRAFT_KEY = "wmpc:rfq_drafts";
const RFQ_DRAFT_LIMIT = 20;

export interface RfqDraft {
  id: string;
  productName: string;
  description: string;
  quantity: string;
  targetPrice: string;
  location: string;
  specs: string;
  deadline: string;
  createdAt: string;
}

export async function loadRfqDrafts(): Promise<RfqDraft[]> {
  try {
    const raw = await AsyncStorage.getItem(RFQ_DRAFT_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as RfqDraft[]) : [];
  } catch {
    return [];
  }
}

/** Saves a draft on this device only — it is never posted automatically. */
export async function saveRfqDraft(draft: RfqDraft): Promise<void> {
  try {
    const drafts = await loadRfqDrafts();
    const next = [draft, ...drafts].slice(0, RFQ_DRAFT_LIMIT);
    await AsyncStorage.setItem(RFQ_DRAFT_KEY, JSON.stringify(next));
  } catch {
    /* ignored */
  }
}
