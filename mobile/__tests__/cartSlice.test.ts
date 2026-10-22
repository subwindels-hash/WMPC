import cartReducer, {
  addToCart,
  clearCart,
  hydrateCart,
  removeFromCart,
  selectCartCount,
  selectCartTotal,
  setQuantity,
} from "../src/store/cartSlice";
import type { CartItem } from "../src/types";

const phone = {
  productId: 7,
  vendorId: 9,
  vendorName: "Gadget World",
  name: "Samsung Galaxy S24 Ultra",
  slug: "samsung-galaxy-s24-ultra",
  price: 1250000,
  quantity: 1,
  maxStock: 4,
  options: { color: "Titanium" },
};

function add(
  state = cartReducer(undefined, { type: "@@init" }),
  payload: Parameters<typeof addToCart>[0] = phone,
) {
  return cartReducer(state, addToCart(payload));
}

describe("cart slice — single WMPC cart semantics", () => {
  it("keeps one line per product + option combination", () => {
    let state = add();
    state = add(state);
    expect(state.items).toHaveLength(1);
    expect(state.items[0].quantity).toBe(2);

    state = add(state, { ...phone, options: { color: "Black" } });
    expect(state.items).toHaveLength(2);
    expect(state.items.map((item) => item.options?.color)).toEqual([
      "Titanium",
      "Black",
    ]);
  });

  it("never exceeds the stock reported by the backend", () => {
    let state = add();
    state = add(state);
    state = cartReducer(
      state,
      setQuantity({
        productId: phone.productId,
        options: phone.options,
        quantity: 99,
      }),
    );
    expect(state.items[0].quantity).toBe(4);
  });

  it("removes a line when quantity drops to zero", () => {
    let state = add();
    state = cartReducer(
      state,
      setQuantity({
        productId: phone.productId,
        options: phone.options,
        quantity: 0,
      }),
    );
    expect(state.items).toHaveLength(0);
  });

  it("removes by product id or by option-specific line", () => {
    let state = add();
    state = add(state, { ...phone, options: { color: "Black" } });

    const afterOptionRemoval = cartReducer(
      state,
      removeFromCart({
        productId: phone.productId,
        options: { color: "Black" },
      }),
    );
    expect(afterOptionRemoval.items).toHaveLength(1);
    expect(afterOptionRemoval.items[0].options?.color).toBe("Titanium");

    const afterProductRemoval = cartReducer(
      state,
      removeFromCart(phone.productId),
    );
    expect(afterProductRemoval.items).toHaveLength(0);
  });

  it("clears the whole cart", () => {
    let state = add();
    state = add(state, {
      ...phone,
      productId: 8,
      name: "Leather Bag",
      vendorId: 10,
      vendorName: "StyleHub Lagos",
    });
    expect(state.items).toHaveLength(2);
    state = cartReducer(state, clearCart());
    expect(state.items).toHaveLength(0);
  });

  it("totals quantities and money across vendors", () => {
    let state = add();
    state = add(state, {
      productId: 8,
      vendorId: 10,
      vendorName: "StyleHub Lagos",
      name: "Leather Bag",
      slug: "leather-bag",
      price: 45000,
      quantity: 2,
    });
    const items = state.items as CartItem[];
    expect(selectCartCount(items)).toBe(3);
    expect(selectCartTotal(items)).toBe(1250000 + 90000);
  });

  it("hydrates the cart from secure storage and marks it ready", () => {
    const stored = [phone] as CartItem[];
    const state = cartReducer(
      undefined,
      hydrateCart.fulfilled(stored, "requestId", undefined),
    );
    expect(state.items).toHaveLength(1);
    expect(state.hydrated).toBe(true);
  });
});
