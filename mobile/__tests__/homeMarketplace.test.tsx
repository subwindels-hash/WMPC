import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Provider } from "react-redux";
import { store } from "../src/store";

jest.mock("react-native/Libraries/Animated/NativeAnimatedHelper");

const product = {
  id: 11,
  name: "Ankara Print Dress",
  slug: "ankara-print-dress",
  price: 24000,
  display_price: 21000,
  stock: 8,
  sales_count: 12,
  average_rating: 4.8,
  rating_count: 34,
  created_at: "2026-10-18T10:00:00.000Z",
  images: { images: [] },
  vendor_id: 3,
  vendor: {
    vendor_profile: {
      business_name: "Adire Studio",
      is_verified: true,
      logo_url: null,
    },
  },
};

jest.mock("../src/services/catalog.service", () => ({
  getActiveHomepage: jest.fn(async () => ({
    id: 1,
    name: "Marketplace",
    template: "MARKETPLACE",
    config: {
      sections: [
        { key: "hero", enabled: true, order: 10 },
        { key: "foodVendors", enabled: true, order: 25 },
        { key: "popularCategories", enabled: true, order: 30 },
        { key: "discoverBestSellers", enabled: true, order: 35 },
        { key: "featuredProducts", enabled: true, order: 40 },
        { key: "categoryShowcase", enabled: true, order: 42 },
        { key: "moreProducts", enabled: true, order: 45 },
        { key: "promotions", enabled: true, order: 50 },
        { key: "upcomingEvents", enabled: true, order: 65 },
        { key: "rfqRequest", enabled: true, order: 66 },
        { key: "professionalServices", enabled: true, order: 67 },
        { key: "topVendors", enabled: true, order: 1000 },
        { key: "trust", enabled: true, order: 1100 },
      ],
    },
  })),
  getStorefrontFeed: jest.fn(async () => [product]),
  listCategories: jest.fn(async () => [
    { id: 1, name: "Fashion", slug: "fashion" },
    { id: 2, name: "Electronics", slug: "electronics" },
  ]),
  listLiveStreams: jest.fn(async () => []),
  listAnnouncements: jest.fn(async () => [
    {
      id: 5,
      title: "Payout schedule",
      message: "Vendor settlements now run every Friday.",
      created_at: "2026-10-01T09:00:00.000Z",
    },
  ]),
  listAnnouncementBar: jest.fn(async () => [
    {
      id: 7,
      title: "Free delivery week",
      message: "Orders above ₦50,000 ship free.",
      type: "PROMOTIONAL",
      priority: "NORMAL",
      rotation_seconds: 6,
    },
  ]),
  getPersonalizedRecommendations: jest.fn(async () => []),
}));

jest.mock("../src/services/content.service", () => ({
  // No live campaigns in this fixture: the sponsored row must not render.
  getBanners: jest.fn(async () => ({ ok: true, banners: [] })),
  listFoodVendors: jest.fn(async () => [
    {
      id: 9,
      business_name: "Mama's Kitchen",
      logo_url: null,
      rating: 4.6,
      delivery_fee: 500,
      delivery_time_minutes: 25,
      is_open: true,
      menu: [],
    },
  ]),
  listUpcomingEvents: jest.fn(async () => [
    {
      id: 4,
      title: "WMPC Vendor Summit",
      start_at: "2026-11-12T10:00:00.000Z",
      venue: "Landmark Centre",
      location: "Lagos",
      is_virtual: false,
    },
  ]),
  listExternalGiftCardBrands: jest.fn(async () => [
    { id: 1, name: "Amazon", logo_url: null, category: "shopping" },
    { id: 2, name: "Netflix", logo_url: null, category: "entertainment" },
    { id: 3, name: "Steam", logo_url: null, category: "gaming" },
  ]),
}));

jest.mock("../src/services/account.service", () => ({
  getWallet: jest.fn(async () => ({ balance: "500000.00" })),
}));

const Stack = createNativeStackNavigator();

function textsOf(node: unknown, out: string[] = []): string[] {
  if (!node) return out;
  if (typeof node === "string") {
    out.push(node);
    return out;
  }
  if (Array.isArray(node)) {
    node.forEach((child) => textsOf(child, out));
    return out;
  }
  const children = (node as { children?: unknown }).children;
  if (children) textsOf(children, out);
  return out;
}

describe("marketplace homepage parity", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("renders every section the web marketplace home displays", async () => {
    const { HomeScreen } = require("../src/screens/home/HomeScreen");
    let tree: TestRenderer.ReactTestRenderer | undefined;
    await act(async () => {
      tree = TestRenderer.create(
        <Provider store={store}>
          <NavigationContainer>
            <Stack.Navigator screenOptions={{ headerShown: false }}>
              <Stack.Screen name="Home" component={HomeScreen} />
            </Stack.Navigator>
          </NavigationContainer>
        </Provider>,
      );
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 60));
    });

    const text = textsOf(tree!.toJSON()).join(" | ");

    // Chrome without the mobile announcement ribbon.
    expect(text).not.toContain("Free delivery week");
    expect(text).toContain("All categories");
    // Hero + quick services + live + subscriptions
    expect(text).toContain("Big Deals.");
    // No live sponsored campaigns: the banner row is absent (no placeholder copy).
    expect(text).not.toContain("Your brand here");
    expect(text).not.toContain("Reach more buyers");
    expect(text).not.toContain("Sponsored");
    expect(text).toContain("Other services");
    expect(text).toContain("Flights");
    expect(text).toContain("Live Now");
    expect(text).toContain("Support. Save. Succeed.");
    // Announcements panel
    expect(text).toContain("Announcements");
    expect(text).toContain("Payout schedule");
    // Food, categories, discovery, featured, showcase
    expect(text).toContain("Food vendors · Quick food order");
    expect(text).toContain("Mama's Kitchen");
    expect(text).toContain("Popular Categories");
    expect(text).toContain("Discover your next best seller");
    expect(text).toContain("Featured Products");
    expect(text).toContain("Product pick for you");
    expect(text).toContain("Fashion & Apparel");
    expect(text).toContain("More products to explore");
    // Gift-card line: WMPC native card + external brand tiles, counted by the
    // external gift card brands.
    expect(text).toContain("WMPC Gift Card");
    expect(text).toContain("3 brands");
    expect(text).toContain("Amazon");
    // Promotions, events, RFQ, services, vendors, trust
    expect(text).toContain("Go Live. Grow Faster.");
    expect(text).toContain("Upcoming events");
    expect(text).toContain("WMPC Vendor Summit");
    expect(text).toContain("RFQ · Request for Quotation");
    expect(text).toContain("Professional services");
    expect(text).toContain("Top Rated Vendors");
    expect(text).toContain("Adire Studio");
    expect(text).toContain("Fast Delivery");
    expect(text).toContain("Quality Guarantee");
    // The footer closes on the credit block; the lockup itself now lives in
    // the Menu sheet. `textContent` separates sibling text nodes, so the two
    // halves of each line are asserted separately.
    expect(text).toContain("Back to top");
    expect(text).toContain("© 2026");
    expect(text).toContain("WINDELS MarketPlace Community (WMPC)");
    expect(text).toContain("Proudly Powered by");
    expect(text).toContain("WINDELS GROUP ®");

    await act(async () => {
      tree!.unmount();
    });
  });

  it("keeps the gift-card line on a straight line directly below More products to explore", async () => {
    const { HomeScreen } = require("../src/screens/home/HomeScreen");
    let tree: TestRenderer.ReactTestRenderer | undefined;
    await act(async () => {
      tree = TestRenderer.create(
        <Provider store={store}>
          <NavigationContainer>
            <Stack.Navigator screenOptions={{ headerShown: false }}>
              <Stack.Screen name="Home" component={HomeScreen} />
            </Stack.Navigator>
          </NavigationContainer>
        </Provider>,
      );
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 60));
    });

    const text = textsOf(tree!.toJSON()).join(" | ");
    const moreIdx = text.indexOf("More products to explore");
    const giftIdx = text.indexOf("WMPC Gift Card");
    const browsingIdx = text.indexOf(
      "Customers who viewed items in your browsing history also viewed",
    );
    expect(moreIdx).toBeGreaterThan(-1);
    expect(giftIdx).toBeGreaterThan(moreIdx);
    expect(browsingIdx).toBeGreaterThan(giftIdx);

    await act(async () => {
      tree!.unmount();
    });
  });

  /**
   * The announcements used to sit full-width below the vendor subscriptions
   * panel at every size. From tablet up the two now share one row.
   */
  /** Text under a rendered test instance (instances have no `toJSON`). */
  const stringsIn = (
    node: TestRenderer.ReactTestInstance,
    out: string[] = [],
  ): string[] => {
    for (const child of node.children) {
      if (typeof child === "string") out.push(child);
      else stringsIn(child as TestRenderer.ReactTestInstance, out);
    }
    return out;
  };

  const renderHomeAt = async (width: number) => {
    const { Dimensions, StyleSheet } = require("react-native");
    jest.spyOn(Dimensions, "get").mockReturnValue({
      width,
      height: 1024,
      scale: 2,
      fontScale: 2,
    } as never);

    const { HomeScreen } = require("../src/screens/home/HomeScreen");
    let tree: TestRenderer.ReactTestRenderer | undefined;
    await act(async () => {
      tree = TestRenderer.create(
        <Provider store={store}>
          <NavigationContainer>
            <Stack.Navigator screenOptions={{ headerShown: false }}>
              <Stack.Screen name="Home" component={HomeScreen} />
            </Stack.Navigator>
          </NavigationContainer>
        </Provider>,
      );
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 60));
    });

    const { SideBySide } = require("../src/components/home/sections/primitives");
    const styleOf = (node: TestRenderer.ReactTestInstance) =>
      (StyleSheet.flatten(node.props?.style) ?? {}) as Record<string, unknown>;

    return { tree: tree!, rows: tree!.root.findAllByType(SideBySide), styleOf };
  };

  it("keeps announcements beside the vendor subscriptions on tablets", async () => {
    for (const width of [768, 900, 1024]) {
      const { tree, rows, styleOf } = await renderHomeAt(width);

      // Exactly one paired row: vendor subscriptions + announcements.
      expect(rows).toHaveLength(1);
      const row = rows[0];
      const inside = stringsIn(row).join(" | ");
      expect(inside).toContain("VENDOR SUBSCRIPTIONS");
      expect(inside).toContain("Announcements");
      expect(inside).toContain("Payout schedule");

      // A row, not a column — and it may never force the page wider.
      expect(styleOf(row.findAll((n) => typeof n.type === "string")[0]).flexDirection).toBe("row");

      // Both cards share the row evenly and can shrink (minmax(0, …) behaviour).
      const columns = row
        .findAll((node) => typeof node.type === "string")
        .filter((node) => styleOf(node).flexBasis === 0);
      expect(columns).toHaveLength(2);
      for (const column of columns) {
        expect(styleOf(column).flexGrow).toBe(1);
        expect(styleOf(column).minWidth).toBe(0);
      }

      await act(async () => {
        tree.unmount();
      });
      jest.restoreAllMocks();
    }
  });

  it("stacks announcements under the vendor subscriptions on phones", async () => {
    for (const width of [360, 390, 600]) {
      const { tree, rows } = await renderHomeAt(width);

      // No paired row — the two cards stay full-width and stacked.
      expect(rows).toHaveLength(0);

      const text = textsOf(tree.toJSON()).join(" | ");
      expect(text).toContain("VENDOR SUBSCRIPTIONS");
      expect(text).toContain("Announcements");
      // Order is preserved: subscriptions first, announcements after it.
      expect(text.indexOf("Support. Save. Succeed.")).toBeLessThan(
        text.indexOf("Payout schedule"),
      );

      await act(async () => {
        tree.unmount();
      });
      jest.restoreAllMocks();
    }
  });
});
