import {
  newestProducts,
  pickProductsForYou,
  selectCatalogProducts,
} from "../src/components/home/sections/commerce";
import { shuffleProducts } from "../src/utils/shuffle";
import type { Product } from "../src/types";

function product(overrides: Partial<Product> & { id: number }): Product {
  return {
    name: `Product ${overrides.id}`,
    slug: `product-${overrides.id}`,
    price: 1000,
    stock: 5,
    ...overrides,
  } as Product;
}

const NOW = Date.parse("2026-10-22T00:00:00.000Z");

describe("marketplace home product selections (web parity)", () => {
  const catalog: Product[] = [
    product({
      id: 1,
      tags: ["business", "bulk"],
      sales_count: 3,
      average_rating: 4.1,
      rating_count: 10,
      created_at: "2026-10-20T00:00:00.000Z",
      vendor: { vendor_profile: { is_verified: true } },
    } as never),
    product({
      id: 2,
      tags: ["fashion"],
      sales_count: 25,
      average_rating: 4.9,
      rating_count: 200,
      created_at: "2026-01-01T00:00:00.000Z",
      display_price: 800,
      price: 1000,
    } as never),
    product({
      id: 3,
      tags: [],
      sales_count: 0,
      average_rating: 0,
      rating_count: 0,
      created_at: "2026-10-10T00:00:00.000Z",
      flash_sale: { price: 500 } as never,
      display_price: 500,
      price: 900,
    } as never),
  ];

  it("filters business listings by the same tag set as the web", () => {
    expect(selectCatalogProducts(catalog, "business").map((p) => p.id)).toEqual([1]);
  });

  it("ranks best sellers by real sales_count", () => {
    expect(selectCatalogProducts(catalog, "bestSellers").map((p) => p.id)).toEqual([2, 1]);
  });

  it("limits new arrivals to the last 30 days", () => {
    expect(
      selectCatalogProducts(catalog, "newArrivals", NOW).map((p) => p.id),
    ).toEqual([1, 3]);
  });

  it("treats flash sales and price cuts as deals", () => {
    expect(selectCatalogProducts(catalog, "deals").map((p) => p.id)).toEqual([2, 3]);
  });

  it("keeps only verified vendors in the verified selection", () => {
    expect(selectCatalogProducts(catalog, "verified").map((p) => p.id)).toEqual([1]);
  });

  it("ranks personal picks by rating, then sales, then review count", () => {
    expect(pickProductsForYou(catalog, 3).map((p) => p.id)).toEqual([2, 1, 3]);
  });

  it("orders more-products by created_at descending", () => {
    expect(newestProducts(catalog, 3).map((p) => p.id)).toEqual([1, 3, 2]);
  });

  it("shuffle keeps every product exactly once and never mutates", () => {
    const source = [...catalog];
    const shuffled = shuffleProducts(source);
    expect(shuffled).toHaveLength(source.length);
    expect(shuffled.map((p) => p.id).sort()).toEqual([1, 2, 3]);
    expect(source.map((p) => p.id)).toEqual([1, 2, 3]);
  });

  it("clamps limits instead of padding with invented products", () => {
    expect(pickProductsForYou(catalog, 10)).toHaveLength(3);
    expect(newestProducts(catalog, 10)).toHaveLength(3);
    expect(shuffleProducts([])).toEqual([]);
  });
});
