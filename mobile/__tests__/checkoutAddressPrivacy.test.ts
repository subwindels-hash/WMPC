import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { clearTokens, loadCheckoutAddress, saveCheckoutAddress, setTenantId } from "../src/api/storage";
import { logout } from "../src/services/auth.service";

const address = { fullName: "Test User", address: "1 Test Lane", city: "Test City", state: "Test State", country: "NG", phone: "000" };
let secure: Record<string, string>;

beforeEach(async () => {
  await AsyncStorage.clear();
  secure = {};
  jest.spyOn(SecureStore, "getItemAsync").mockImplementation(async (key) => secure[key] ?? null);
  jest.spyOn(SecureStore, "setItemAsync").mockImplementation(async (key, value) => { secure[key] = value; });
  jest.spyOn(SecureStore, "deleteItemAsync").mockImplementation(async (key) => { delete secure[key]; });
});
afterEach(() => jest.restoreAllMocks());

it("keeps the address in secure storage, scoped to account and tenant", async () => {
  await setTenantId("tenant-a");
  await saveCheckoutAddress(address, 1);
  expect(await loadCheckoutAddress(1)).toEqual(address);
  expect(await loadCheckoutAddress(2)).toBeNull();
  expect(await loadCheckoutAddress(null)).toBeNull();
  await setTenantId("tenant-b");
  expect(await loadCheckoutAddress(1)).toBeNull();
  expect(await AsyncStorage.getItem("wmpc:checkoutAddress")).toBeNull();
});

it("discards unattributed legacy addresses instead of exposing or migrating them", async () => {
  await AsyncStorage.setItem("wmpc:checkoutAddress", JSON.stringify(address));
  expect(await loadCheckoutAddress(1)).toBeNull();
  expect(await AsyncStorage.getItem("wmpc:checkoutAddress")).toBeNull();
});

it("clears private address on token clearing without erasing retry state", async () => {
  await AsyncStorage.setItem("wmpc:checkoutKey", "retry-key");
  await saveCheckoutAddress(address, 1);
  await clearTokens();
  expect(await loadCheckoutAddress(1)).toBeNull();
  expect(await AsyncStorage.getItem("wmpc:checkoutKey")).toBe("retry-key");
});

it("fails closed when private storage or tenant lookup is unavailable", async () => {
  jest.spyOn(SecureStore, "setItemAsync").mockRejectedValue(new Error("unavailable"));
  await saveCheckoutAddress(address, 1);
  expect(await AsyncStorage.getItem("wmpc:checkoutAddress")).toBeNull();
  expect(await loadCheckoutAddress(1)).toBeNull();
  jest.spyOn(AsyncStorage, "getItem").mockRejectedValue(new Error("unavailable"));
  expect(await loadCheckoutAddress(1)).toBeNull();
});

it("logout without an access token still clears the address", async () => {
  await saveCheckoutAddress(address, 1);
  await logout();
  expect(await loadCheckoutAddress(1)).toBeNull();
});
