import AsyncStorage from "@react-native-async-storage/async-storage";
import api from "../src/api/client";
import { checkoutSignature, resolveCheckoutKey, placeOrders, initializeOrderPayment } from "../src/services/orders.service";

const keyName = "wmpc:checkoutKey";
const signature = (variationId: number) => checkoutSignature([
  { vendorId: 10, items: [{ productId: 20, quantity: 1, options: { variationId } }] },
], "", "WALLET");

beforeEach(async () => { await AsyncStorage.clear(); });
afterEach(() => { jest.restoreAllMocks(); });

it("distinguishes variation IDs and refuses to replace a pending attempt", async () => {
  expect(signature(1)).not.toBe(signature(2));
  const key = await resolveCheckoutKey(signature(1));
  await expect(resolveCheckoutKey(signature(1))).resolves.toBe(key);
  await expect(resolveCheckoutKey(signature(2))).rejects.toThrow(/order history/i);
  expect(JSON.parse((await AsyncStorage.getItem(keyName))!).key).toBe(key);
});

it("does not mint a new key when pending state is corrupt", async () => {
  await AsyncStorage.setItem(keyName, "not-json");
  await expect(resolveCheckoutKey(signature(1))).rejects.toThrow(/order history/i);
  expect(await AsyncStorage.getItem(keyName)).toBe("not-json");
});

it("fails closed when the key cannot be saved", async () => {
  jest.spyOn(AsyncStorage, "setItem").mockRejectedValueOnce(new Error("unavailable"));
  await expect(resolveCheckoutKey(signature(1))).rejects.toThrow();
});

it("preserves the attempt if the server response is missing an order", async () => {
  jest.spyOn(api, "post").mockResolvedValueOnce({ data: { data: null } });
  await expect(placeOrders({
    groups: [{ vendorId: 10, vendorName: "Vendor", subtotal: 100, items: [{ productId: 20, vendorId: 10, vendorName: "Vendor", name: "Item", price: 100, quantity: 1, options: { variationId: 1 } }] }],
    paymentMethod: "WALLET",
    shipping: { fullName: "A", address: "1 Road", city: "Town", state: "State", country: "NG", phone: "1" },
  })).rejects.toThrow(/order history/i);
  expect(await AsyncStorage.getItem(keyName)).not.toBeNull();
  expect(api.post).toHaveBeenCalledWith("/orders", expect.objectContaining({ items: [expect.objectContaining({ options: { variationId: 1 } })] }));
});

it("reuses vendor keys after an interrupted checkout and rejects a changed cart", async () => {
  const groups = [
    { vendorId: 10, vendorName: "A", subtotal: 100, items: [{ productId: 20, vendorId: 10, vendorName: "A", name: "Item A", price: 100, quantity: 1 }] },
    { vendorId: 11, vendorName: "B", subtotal: 200, items: [{ productId: 21, vendorId: 11, vendorName: "B", name: "Item B", price: 200, quantity: 1 }] },
  ];
  const input = {
    groups,
    paymentMethod: "WALLET" as const,
    shipping: { fullName: "A", address: "1 Road", city: "Town", state: "State", country: "NG", phone: "1" },
  };
  const post = jest.spyOn(api, "post")
    .mockResolvedValueOnce({ data: { data: { id: 101, order_number: "A-101" } } })
    .mockRejectedValueOnce(new Error("connection interrupted"))
    .mockResolvedValueOnce({ data: { data: { id: 101, order_number: "A-101" } } })
    .mockResolvedValueOnce({ data: { data: { id: 102, order_number: "B-102" } } });

  await expect(placeOrders(input)).rejects.toThrow("connection interrupted");
  const stored = await AsyncStorage.getItem(keyName);
  expect(stored).not.toBeNull();
  const attemptKey = JSON.parse(stored!).key;
  expect(post).toHaveBeenNthCalledWith(1, "/orders", expect.objectContaining({ idempotencyKey: `${attemptKey}-v10` }));
  expect(post).toHaveBeenNthCalledWith(2, "/orders", expect.objectContaining({ idempotencyKey: `${attemptKey}-v11` }));

  await expect(placeOrders({ ...input, groups: [groups[0]] })).rejects.toThrow(/order history/i);
  expect(post).toHaveBeenCalledTimes(2);
  expect(await AsyncStorage.getItem(keyName)).toBe(stored);

  const result = await placeOrders(input);
  expect(post).toHaveBeenNthCalledWith(3, "/orders", expect.objectContaining({ idempotencyKey: `${attemptKey}-v10` }));
  expect(post).toHaveBeenNthCalledWith(4, "/orders", expect.objectContaining({ idempotencyKey: `${attemptKey}-v11` }));
  expect(result.orders.map((order) => order.id)).toEqual([101, 102]);
  expect(await AsyncStorage.getItem(keyName)).toBeNull();
});

it("documents the current payment initialization body sent by mobile", async () => {
  const post = jest.spyOn(api, "post").mockResolvedValueOnce({ data: { data: { reference: "test-reference" } } });
  await initializeOrderPayment(123, "PAYSTACK");
  expect(post).toHaveBeenCalledWith("/payments/initialize", { gateway: "PAYSTACK", orderId: 123, currency: "NGN" }, undefined);
});
