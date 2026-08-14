/**
 * Secure / durable storage adapters for the WMPC mobile client.
 * Access + refresh tokens use expo-secure-store (Keychain / Keystore).
 * Non-sensitive caches use AsyncStorage.
 */
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CART_KEY, LOCATION_KEY, REFRESH_TOKEN_KEY, TENANT_KEY, TOKEN_KEY } from '../constants/config';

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

export async function setTokens(accessToken: string, refreshToken: string): Promise<void> {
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

export async function saveDeliveryLocation(loc: DeliveryLocation): Promise<void> {
  await AsyncStorage.setItem(LOCATION_KEY, JSON.stringify(loc));
}
