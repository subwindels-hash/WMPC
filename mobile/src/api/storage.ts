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
  // Discard checkout PII on sign-out and failed refresh. Never clear the
  // checkout retry key here: doing so could duplicate a partially paid cart.
  await clearCheckoutAddress();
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
    if (raw === null) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") throw new Error("Invalid checkout state");
    const { key, signature } = parsed as Partial<StoredCheckoutKey>;
    if (typeof key !== "string" || key.length < 8 || typeof signature !== "string" || !signature) {
      throw new Error("Invalid checkout state");
    }
    return { key, signature };
  } catch {
    throw new Error("Checkout retry state is unavailable. Review your order history before retrying or contact support.");
  }
}

export async function saveCheckoutKey(value: StoredCheckoutKey): Promise<void> {
  try {
    await AsyncStorage.setItem(CHECKOUT_KEY, JSON.stringify(value));
  } catch {
    throw new Error("Checkout retry state could not be saved. Review your order history before retrying or contact support.");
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

/* ---- Checkout address (best-effort private device cache) ---- */

const LEGACY_CHECKOUT_ADDRESS_KEY = "wmpc:checkoutAddress";
const PRIVATE_CHECKOUT_ADDRESS_KEY = "wmpc.checkoutAddress.v2";

export interface CachedCheckoutAddress {
  fullName: string;
  address: string;
  city: string;
  state: string;
  country: string;
  phone: string;
}

interface StoredCheckoutAddress {
  userId: number;
  tenantId: string | null;
  address: CachedCheckoutAddress;
}

// Do not migrate the old address: it has no owner or tenant attribution.
async function discardLegacyCheckoutAddress(): Promise<void> {
  try { await AsyncStorage.removeItem(LEGACY_CHECKOUT_ADDRESS_KEY); } catch { /* never read it */ }
}

export async function loadCheckoutAddress(userId: number | null | undefined): Promise<CachedCheckoutAddress | null> {
  await discardLegacyCheckoutAddress();
  if (!Number.isSafeInteger(userId) || !userId || userId < 1) return null;
  try {
    const tenantId = await getTenantId();
    // SecureStore only: never fall back to plaintext storage for PII.
    const raw = await SecureStore.getItemAsync(PRIVATE_CHECKOUT_ADDRESS_KEY);
    if (!raw) return null;
    const stored = JSON.parse(raw) as StoredCheckoutAddress;
    if (stored.userId !== userId || stored.tenantId !== tenantId || typeof stored.address?.address !== "string") return null;
    return stored.address;
  } catch {
    return null;
  }
}

export async function saveCheckoutAddress(
  value: CachedCheckoutAddress,
  userId: number | null | undefined,
): Promise<void> {
  await discardLegacyCheckoutAddress();
  if (!Number.isSafeInteger(userId) || !userId || userId < 1) return;
  try {
    const tenantId = await getTenantId();
    await SecureStore.setItemAsync(PRIVATE_CHECKOUT_ADDRESS_KEY, JSON.stringify({ userId, tenantId, address: value }));
  } catch {
    // Private storage unavailable: do not fall back to AsyncStorage.
  }
}

export async function clearCheckoutAddress(): Promise<void> {
  await discardLegacyCheckoutAddress();
  try { await SecureStore.deleteItemAsync(PRIVATE_CHECKOUT_ADDRESS_KEY); } catch { /* ignored */ }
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
