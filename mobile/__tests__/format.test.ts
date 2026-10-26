import {
  formatAddress,
  formatDate,
  formatMoney,
  formatNaira,
  humanise,
  initials,
  productImage,
  timeAgo,
  truncate,
} from "../src/theme/format";

describe("theme/format — shared display helpers", () => {
  it("formats NGN with the naira symbol and thousands separators", () => {
    expect(formatNaira(1250000)).toContain("1,250,000");
    expect(formatNaira(1250000)).toMatch(/^₦/);
  });

  it("converts NGN amounts into the selected display currency", () => {
    // USD table entry is 1/1550 NGN, so 1,550,000 NGN reads as $1,000.
    expect(formatMoney(1550000, "USD")).toBe("$1,000");
    expect(formatMoney(1250000, "NGN")).toBe("₦1,250,000");
  });

  it("degrades gracefully for unknown amounts", () => {
    expect(formatMoney(undefined)).toBe("Price unavailable");
    expect(formatDate(null)).toBe("—");
    expect(formatDate("not-a-date")).toBe("—");
    expect(timeAgo(undefined)).toBe("");
  });

  it("humanises backend enum values for display", () => {
    expect(humanise("OUT_FOR_DELIVERY")).toBe("Out For Delivery");
    expect(humanise(undefined)).toBe("");
  });

  it("builds initials from a name", () => {
    expect(initials("Gadget", "World")).toBe("GW");
    expect(initials()).toBe("?");
  });

  it("resolves product cover images from both WMPC shapes", () => {
    expect(productImage({ images: { images: ["https://a.jpg"] } })).toBe(
      "https://a.jpg",
    );
    expect(productImage({ images: ["https://b.jpg"] })).toBe("https://b.jpg");
    expect(productImage(null)).toBeUndefined();
  });

  it("truncates long copy with an ellipsis", () => {
    expect(truncate("abcdef", 4)).toBe("abc…");
    expect(truncate("abc", 10)).toBe("abc");
  });

  it("formats structured shipping addresses without crashing React", () => {
    // The API stores shipping_address as an object and copies it onto
    // shipments as delivery_address; rendering it raw crashed the
    // delivery job screens ("Objects are not valid as a React child").
    expect(
      formatAddress({
        fullName: "Ada Lovelace",
        phone: "08030000000",
        address: "12 Marina Road",
        city: "Lagos",
        state: "Lagos",
        country: "Nigeria",
      }),
    ).toBe("Ada Lovelace, 08030000000, 12 Marina Road, Lagos, Lagos, Nigeria");
    expect(formatAddress(" 5 Broad Street ")).toBe(" 5 Broad Street ");
    expect(formatAddress(null)).toBe("—");
    expect(formatAddress(undefined, "See order address")).toBe("See order address");
    expect(formatAddress({})).toBe("—");
    expect(formatAddress({ address: " ", city: "Abuja" })).toBe("Abuja");
  });
});
