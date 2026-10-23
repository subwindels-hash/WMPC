import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import { Provider } from "react-redux";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";

import { store } from "../src/store";
import { setCurrency, setLocale } from "../src/store/prefsSlice";
import { setUser } from "../src/store/authSlice";
import {
  MobileFooter,
  FOOTER_GROUPS,
  footerBottomSpace,
  localeSelectorLayout,
} from "../src/components/footer/MobileFooter";
import { ScreenFooter } from "../src/components/footer/ScreenFooter";
import { openPath, infoPageFor } from "../src/navigation/linkRouter";
import { SUPPORTED_LANGUAGES, languageFor, translate } from "../src/lib/i18n";
import {
  FOOTER_COPY,
  FOOTER_COPY_SOURCES,
} from "../src/lib/footerCopy.generated";

jest.mock("react-native/Libraries/Animated/NativeAnimatedHelper");

/** Every string rendered inside the footer. */
function texts(tree: TestRenderer.ReactTestRenderer): string {
  const out: string[] = [];
  const walk = (node: unknown): void => {
    if (node == null) return;
    if (typeof node === "string" || typeof node === "number") {
      out.push(String(node));
      return;
    }
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    walk((node as { children?: unknown }).children);
  };
  walk(tree.toJSON());
  return out.join(" ").replace(/\s+/g, " ").trim();
}

type Pressable = TestRenderer.ReactTestInstance;

function byLabel(
  tree: TestRenderer.ReactTestRenderer,
  matcher: string | RegExp,
): Pressable | undefined {
  // Composite + host nodes both count: Pressable forwards `onPress` itself.
  return tree.root.findAll(
    (node) =>
      typeof node.props?.onPress === "function" &&
      typeof node.props?.accessibilityLabel === "string" &&
      (typeof matcher === "string"
        ? node.props.accessibilityLabel === matcher
        : matcher.test(node.props.accessibilityLabel)),
  )[0];
}

async function renderFooter(props: { onBackToTop?: () => void } = {}) {
  const onOpen = jest.fn();
  const onBackToTop = jest.fn();
  let tree!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    tree = TestRenderer.create(
      <Provider store={store}>
        <MobileFooter
          onOpen={onOpen}
          onBackToTop={"onBackToTop" in props ? props.onBackToTop : onBackToTop}
        />
      </Provider>,
    );
  });
  return { tree, onOpen, onBackToTop };
}

const CUSTOMER = {
  id: 1,
  firstName: "Ada",
  lastName: "Okafor",
  email: "ada@windels.test",
  roleName: "CUSTOMER",
};
const VENDOR = {
  id: 3,
  firstName: "Vera",
  lastName: "Store",
  email: "vendor@windels.test",
  roleName: "VENDOR",
};

beforeEach(() => {
  act(() => {
    store.dispatch(setCurrency("NGN"));
    store.dispatch(setLocale("en-NG"));
    store.dispatch(setUser(null));
  });
});

describe("mobile footer — Amazon-style structure", () => {
  it("renders back-to-top, stacked groups, locale band and the brand mark", async () => {
    const { tree } = await renderFooter();
    const body = texts(tree);

    expect(body).toContain("Back to top");
    for (const group of FOOTER_GROUPS) {
      expect(body).toContain(group.key);
    }
    for (const label of [
      "My Account",
      "My orders",
      "Wishlist",
      "Shopping cart",
      "Customer care",
      "Help Center",
      "Returns & refunds",
      "Track order",
      "All Categories",
      "Shop all products",
      "Professional services",
      "Vendor Stores",
      "Become a Seller",
      "Sell on WMPC",
      "About WMPC",
      "Contact us",
      "Affiliate programme",
    ]) {
      expect(body).toContain(label);
    }

    // The legal row and the copyright / powered-by lines were removed from the
    // mobile footer by product decision; the brand mark is what closes it.
    for (const removed of [
      "Terms of service",
      "Privacy policy",
      "Payment information",
      "Shipping & delivery",
      "Marketplace policies",
      "Accessibility",
      "WINDELS Marketplace Community",
      "WINDELS GROUP & COMPANY",
    ]) {
      expect(body).not.toContain(removed);
    }
    expect(body).not.toMatch(/Proudly Powered by/i);
    expect(body).not.toMatch(/© \d{4} WINDELS GROUP/);

    // The logo itself stays, as the footer's only remaining branding element.
    expect(
      tree.root.findAll((node) => typeof node.props?.accessibilityLabel === "string" &&
        node.props.accessibilityLabel.includes("WINDELS Marketplace Community")),
    ).not.toHaveLength(0);
    act(() => tree.unmount());
  });

  it("asks the hosting screen to scroll up when Back to top is tapped", async () => {
    const { tree, onBackToTop, onOpen } = await renderFooter();
    const bar = byLabel(tree, "Back to top");
    expect(bar).toBeDefined();
    act(() => bar!.props.onPress());
    expect(onBackToTop).toHaveBeenCalledTimes(1);
    expect(onOpen).not.toHaveBeenCalled();
    act(() => tree.unmount());
  });

  it("falls back to the homepage when the host cannot scroll", async () => {
    const { tree, onOpen } = await renderFooter({ onBackToTop: undefined });
    act(() => byLabel(tree, "Back to top")!.props.onPress());
    expect(onOpen).toHaveBeenCalledWith("/");
    act(() => tree.unmount());
  });

  it("keeps link labels short enough to never force horizontal scrolling", async () => {
    act(() => {
      store.dispatch(setLocale("de-DE"));
    });
    const { tree } = await renderFooter();
    const labels = tree.root.findAll(
      (node) => typeof node.props?.numberOfLines === "number",
    );
    expect(labels.length).toBeGreaterThan(5);
    for (const node of labels) expect(node.props.numberOfLines).toBeLessThanOrEqual(2);
    act(() => tree.unmount());
  });
});

describe("mobile footer — flush against the icon bar", () => {
  it("leaves no space below the footer when flush", () => {
    // Tab screens: the icon bar owns the safe-area inset, so the footer's last
    // band must meet it exactly — any space here shows as a white gap.
    expect(footerBottomSpace(true, 34)).toBe(0);
    expect(footerBottomSpace(true, 0)).toBe(0);
  });

  it("keeps the device inset on stack screens that are not flush", () => {
    expect(footerBottomSpace(false, 34)).toBe(34);
    expect(footerBottomSpace(false, 0)).toBe(0);
  });

  it("renders the full footer in flush mode", async () => {
    const onOpen = jest.fn();
    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(
        <Provider store={store}>
          <MobileFooter onOpen={onOpen} flush />
        </Provider>,
      );
    });
    // Flush only changes the trailing space; every band still renders.
    const body = texts(tree);
    expect(body).toContain("Back to top");
    for (const group of FOOTER_GROUPS) expect(body).toContain(group.key);
    expect(body).not.toMatch(/Proudly Powered by/i);
    act(() => tree.unmount());
  });
});

describe("mobile footer — language / currency / region row", () => {
  // The widths named in the brief, plus the tablet reference width.
  const WIDTHS = [320, 375, 390, 430, 768];

  it("keeps three readable controls in one horizontal row at every width", () => {
    for (const width of WIDTHS) {
      const layout = localeSelectorLayout(width);

      // Fixed chrome the text cannot claim: border-free padding, icon, chevron
      // and the gaps around them, for all three controls, plus band and gaps.
      const chrome =
        3 *
          (layout.paddingHorizontal * 2 +
            layout.iconSize +
            layout.chevronSize +
            layout.controlGap * 2) +
        layout.gap * 2 +
        layout.bandPaddingHorizontal * 2;

      // Everything left over is shared between the three labels. A conservative
      // 0.62em per character keeps this an upper bound for the bold face.
      const widestLabels = layout.showLanguageLabel
        ? ["English (EN)", "$ USD", layout.showRegionDetail ? "Lagos, Nigeria" : "Nigeria"]
        : ["EN", "$ USD", "Nigeria"];
      const textNeed =
        widestLabels.join("").length * layout.fontSize * 0.62;

      const remaining = width - chrome;
      expect(remaining).toBeGreaterThan(textNeed);
      // ...and the row itself can never be wider than the viewport.
      expect(chrome).toBeLessThan(width);
    }
  });

  it("pins the exact layout used for the five verified viewport widths", () => {
    // These are the numbers the responsive render was verified against; if the
    // tiers change, the viewport screenshots must be re-checked.
    const expected: Record<number, [number, number, number]> = {
      // width: [height, gap, fontSize]
      320: [48, 6, 10],
      375: [52, 8, 11],
      390: [52, 8, 11],
      430: [52, 8, 11],
      768: [64, 20, 13],
    };
    for (const [width, [height, gap, fontSize]] of Object.entries(expected)) {
      const layout = localeSelectorLayout(Number(width));
      expect(layout.height).toBe(height);
      expect(layout.gap).toBe(gap);
      expect(layout.fontSize).toBe(fontSize);
      // Reference design values are 1-2px borders and a ~6px radius: the radius
      // lives in styles; the control must stay a single-line row.
      expect(layout.controlGap).toBeGreaterThan(0);
    }
  });

  it("never drops a control below a 48px touch target", () => {
    for (const width of WIDTHS) {
      expect(localeSelectorLayout(width).height).toBeGreaterThanOrEqual(48);
    }
  });

  it("uses the reference proportions where there is room", () => {
    const tablet = localeSelectorLayout(768);
    expect(tablet.height).toBe(64);
    expect(tablet.gap).toBe(20);

    // Phones shrink gap, padding and type proportionally.
    const phone = localeSelectorLayout(390);
    expect(phone.height).toBeLessThan(tablet.height);
    expect(phone.gap).toBeLessThan(tablet.gap);
    expect(phone.fontSize).toBeLessThan(tablet.fontSize);
  });

  it("shortens labels instead of clipping as the viewport narrows", () => {
    // Tablet keeps the full reference wording, including "city, country".
    expect(localeSelectorLayout(768).showLanguageLabel).toBe(true);
    expect(localeSelectorLayout(768).showRegionDetail).toBe(true);

    // Phones keep the full language label but cap the region at the country:
    // "Lagos, Nigeria" beside the other two needs ~490px to stay unellipsised.
    for (const width of [375, 390, 430]) {
      expect(localeSelectorLayout(width).showLanguageLabel).toBe(true);
      expect(localeSelectorLayout(width).showRegionDetail).toBe(false);
    }

    // 320px devices drop to the language code so all three still read.
    expect(localeSelectorLayout(320).showLanguageLabel).toBe(false);
    expect(localeSelectorLayout(320).showRegionDetail).toBe(false);
  });

  it("renders exactly three selectors, each labelled for screen readers", async () => {
    const { tree } = await renderFooter();
    expect(byLabel(tree, /Change language/)).toBeDefined();
    expect(byLabel(tree, /Change currency/)).toBeDefined();
    expect(byLabel(tree, /Change region/)).toBeDefined();
    act(() => tree.unmount());
  });

  it("shows the selected values, not static text", async () => {
    act(() => {
      store.dispatch(setLocale("fr-FR"));
      store.dispatch(setCurrency("USD"));
    });
    const { tree } = await renderFooter();
    expect(texts(tree)).toContain("Français (FR)");
    expect(texts(tree)).toContain("$ USD");
    act(() => tree.unmount());
  });

  it("opens the existing language and currency menus", async () => {
    const { tree } = await renderFooter();
    act(() => byLabel(tree, /Change language/)!.props.onPress());
    expect(byLabel(tree, "Yorùbá")).toBeDefined();
    act(() => byLabel(tree, /Change currency/)!.props.onPress());
    expect(byLabel(tree, /US Dollar/)).toBeDefined();
    act(() => tree.unmount());
  });

  it("sends the region control to the existing location screen", async () => {
    const { tree, onOpen } = await renderFooter();
    act(() => byLabel(tree, /Change region/)!.props.onPress());
    expect(onOpen).toHaveBeenCalledWith("/location");
    act(() => tree.unmount());
  });

  it("exposes keyboard focus on each control", async () => {
    const { tree } = await renderFooter();
    // Every selector is a Pressable with focus handlers, so Tab reaches it on
    // web and the focused ring can render.
    const focusable = tree.root.findAll(
      (node) =>
        typeof node.props?.onFocus === "function" &&
        typeof node.props?.onBlur === "function",
    );
    expect(focusable.length).toBeGreaterThanOrEqual(3);
    act(() => tree.unmount());
  });
});

describe("mobile footer — no dead links", () => {
  it("routes every row to a real screen, never the unknown-path fallback", () => {
    // The footer's legal row is gone, but those destinations are still shipped
    // (account menu / Help Center), so their routes must stay resolvable.
    const legalPaths = [
      "/terms",
      "/privacy",
      "/payment-information",
      "/shipping",
      "/returns",
      "/policies",
      "/accessibility",
    ];
    const paths = [
      ...FOOTER_GROUPS.flatMap((group) => group.links.map((link: { path: string }) => link.path)),
      ...legalPaths,
      "/location",
    ];

    expect(new Set(paths).size).toBeGreaterThan(35);

    for (const path of paths) {
      const calls: { name: string; params?: unknown }[] = [];
      openPath(
        {
          navigate: (name: string, params?: unknown) => {
            calls.push({ name, params });
            return undefined as never;
          },
        } as never,
        path,
      );
      expect(calls).toHaveLength(1);
      const [call] = calls;
      expect(call.name).not.toBe("AccessDenied");
      if (call.name === "Info") {
        // The router's catch-all is Info → "about"; only real content pages may
        // land there.
        expect(infoPageFor(path)).not.toBeNull();
        expect((call.params as { page: string }).page).toBe(infoPageFor(path));
      }
    }
  });

  it("gives each destination the screen a shopper expects", () => {
    const expectScreen: [string, string][] = [
      ["/cart", "Cart"],
      ["/orders", "Orders"],
      ["/wishlist", "Wishlist"],
      ["/profile", "Account"],
      ["/wallet", "Wallet"],
      ["/track-order", "TrackOrder"],
      ["/help", "Help"],
      ["/categories", "Categories"],
      ["/products", "ProductList"],
      ["/deals", "ProductList"],
      ["/service-categories", "ServiceCategory"],
      ["/services/post", "PostService"],
      ["/vendors", "StoreList"],
      ["/vendor/register", "Register"],
      ["/subscriptions", "Subscriptions"],
      ["/plans", "Subscriptions"],
      ["/affiliate", "Affiliate"],
      ["/blog", "Blog"],
      ["/faq", "FAQ"],
      ["/location", "Location"],
    ];
    for (const [path, screen] of expectScreen) {
      const calls: { name: string }[] = [];
      openPath(
        {
          navigate: (name: string) => {
            calls.push({ name });
            return undefined as never;
          },
        } as never,
        path,
      );
      expect(calls[0].name).toBe(screen);
    }
    expect(infoPageFor("/payment-information")).toBe("payments");
  });
});

describe("mobile footer — account state and roles", () => {
  it("offers sign-in to guests", async () => {
    const { tree } = await renderFooter();
    expect(texts(tree)).toContain("Sign in");
    expect(texts(tree)).toContain("Create account");
    act(() => tree.unmount());
  });

  it("hides the sign-in band once signed in", async () => {
    act(() => {
      store.dispatch(setUser(CUSTOMER as never));
    });
    const { tree } = await renderFooter();
    expect(texts(tree)).not.toContain("Create account");
    act(() => tree.unmount());
  });

  it("sends a guest tapping an account row to sign-in", async () => {
    const { tree, onOpen } = await renderFooter();
    act(() => byLabel(tree, "My orders")!.props.onPress());
    expect(onOpen).toHaveBeenCalledWith("/login");
    act(() => tree.unmount());
  });

  it("opens the real page for a signed-in customer", async () => {
    act(() => {
      store.dispatch(setUser(CUSTOMER as never));
    });
    const { tree, onOpen } = await renderFooter();
    act(() => byLabel(tree, "My orders")!.props.onPress());
    expect(onOpen).toHaveBeenCalledWith("/orders");
    act(() => tree.unmount());
  });

  it("keeps the guest-available rows working without an account", async () => {
    const { tree, onOpen } = await renderFooter();
    act(() => byLabel(tree, "Shopping cart")!.props.onPress());
    expect(onOpen).toHaveBeenCalledWith("/cart");
    act(() => tree.unmount());
  });

  it("only offers the vendor dashboard to vendors", async () => {
    const customer = await renderFooter();
    expect(texts(customer.tree)).not.toContain("Dashboard");
    act(() => customer.tree.unmount());

    act(() => {
      store.dispatch(setUser(VENDOR as never));
    });
    const vendor = await renderFooter();
    expect(texts(vendor.tree)).toContain("Dashboard");
    act(() => vendor.tree.unmount());
  });
});

describe("mobile footer — language and currency", () => {
  it("shows the saved language and currency", async () => {
    act(() => {
      store.dispatch(setLocale("fr-FR"));
      store.dispatch(setCurrency("USD"));
    });
    const { tree } = await renderFooter();
    const body = texts(tree);
    // The language controls shows "Français (FR)" and the currency "‹symbol› USD".
    expect(body).toContain("Français (FR)");
    expect(body).toContain("$ USD");
    // The region control reflects the stored delivery location.
    expect(body).toContain("Lagos, Nigeria");
    act(() => tree.unmount());
  });

  it("translates the footer from the shared web copy catalogue", async () => {
    act(() => {
      store.dispatch(setLocale("fr-FR"));
    });
    const { tree } = await renderFooter();
    const body = texts(tree);
    expect(body).toContain("Retour en haut");
    expect(body).not.toContain("Back to top");
    act(() => tree.unmount());
  });

  it("changes the language without resetting the currency", async () => {
    act(() => {
      store.dispatch(setCurrency("GBP"));
    });
    const { tree } = await renderFooter();

    act(() => byLabel(tree, /Change language/)!.props.onPress());
    const option = byLabel(tree, "Yorùbá");
    expect(option).toBeDefined();
    act(() => option!.props.onPress());

    expect(store.getState().prefs.locale).toBe("yo-NG");
    expect(store.getState().prefs.currency).toBe("GBP");
    expect(texts(tree)).toContain(translate("Back to top", "yo"));
    act(() => tree.unmount());
  });

  it("changes the currency without resetting the language", async () => {
    act(() => {
      store.dispatch(setLocale("ha-NG"));
    });
    const { tree } = await renderFooter();

    act(() => byLabel(tree, /Change currency/)!.props.onPress());
    const option = byLabel(tree, /US Dollar/);
    expect(option).toBeDefined();
    act(() => option!.props.onPress());

    expect(store.getState().prefs.currency).toBe("USD");
    expect(store.getState().prefs.locale).toBe("ha-NG");
    act(() => tree.unmount());
  });

  it("ships every string in every storefront language", () => {
    expect(SUPPORTED_LANGUAGES).toHaveLength(12);
    expect(FOOTER_COPY_SOURCES.length).toBeGreaterThan(50);
    for (const language of SUPPORTED_LANGUAGES) {
      if (language.code === "en") continue;
      for (const source of FOOTER_COPY_SOURCES) {
        expect(FOOTER_COPY[language.code]?.[source]).toBeTruthy();
      }
    }
    expect(languageFor("pcm-NG").code).toBe("pcm");
    expect(languageFor(undefined).code).toBe("en");
  });

  it("lays Arabic out right-to-left", async () => {
    act(() => {
      store.dispatch(setLocale("ar-AE"));
    });
    const { tree } = await renderFooter();
    const arabic = translate("Back to top", "ar");
    expect(arabic).not.toBe("Back to top");
    expect(texts(tree)).toContain(arabic);
    const aligned = tree.root.findAll(
      (node) =>
        typeof node.type === "string" &&
        node.props?.numberOfLines === 2 &&
        JSON.stringify(node.props?.style ?? {}).includes('"textAlign":"right"'),
    );
    expect(aligned.length).toBeGreaterThan(0);
    act(() => tree.unmount());
  });
});

describe("mobile footer — shared across screens", () => {
  const Stack = createNativeStackNavigator();

  function Host() {
    return (
      <Provider store={store}>
        <NavigationContainer>
          <Stack.Navigator screenOptions={{ headerShown: false }}>
            <Stack.Screen name="Host" component={HostBody as never} />
          </Stack.Navigator>
        </NavigationContainer>
      </Provider>
    );
  }

  function HostBody({ navigation }: { navigation: never }) {
    return <ScreenFooter navigation={navigation} />;
  }

  it("mounts inside a navigator and routes taps through the app router", async () => {
    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(<Host />);
    });
    expect(texts(tree)).toContain("Back to top");
    const cart = byLabel(tree, "Shopping cart");
    expect(cart).toBeDefined();
    expect(() => act(() => cart!.props.onPress())).not.toThrow();
    act(() => tree.unmount());
  });
});
