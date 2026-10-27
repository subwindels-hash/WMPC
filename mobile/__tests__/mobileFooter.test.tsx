import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import { StyleSheet } from "react-native";
import { Provider } from "react-redux";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";

import { store } from "../src/store";
import { setCurrency, setLocale, setCountryCode } from "../src/store/prefsSlice";
import { setUser } from "../src/store/authSlice";
import {
  MobileFooter,
  footerBottomSpace,
  localeSelectorLayout,
} from "../src/components/footer/MobileFooter";
import { MENU_GROUPS } from "../src/lib/menuGroups";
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

beforeEach(() => {
  act(() => {
    store.dispatch(setCurrency("NGN"));
    store.dispatch(setLocale("en-NG"));
    store.dispatch(setCountryCode(null));
    store.dispatch(setUser(null));
  });
});

describe("mobile footer — Amazon-style structure", () => {
  it("renders back-to-top, the locale row and the credit block — and no link groups", async () => {
    const { tree } = await renderFooter();
    const body = texts(tree);

    expect(body).toContain("Back to top");

    // The five link groups were removed from the footer by product decision;
    // their destinations now live in the bottom-bar Menu sheet.
    for (const group of MENU_GROUPS) {
      expect(body).not.toContain(group.key);
      for (const link of group.links) {
        expect(body).not.toContain(link.key);
      }
    }
    // What the footer still renders: the trust band and the locale controls.
    for (const label of ["Secure Payments", "Verified vendors", "Easy returns"]) {
      expect(body).toContain(label);
    }

    // The legal row stays out of the footer by product decision.
    for (const removed of [
      "Terms of service",
      "Privacy policy",
      "Payment information",
      "Shipping & delivery",
      "Marketplace policies",
      "Accessibility",
      "WINDELS GROUP & COMPANY",
    ]) {
      expect(body).not.toContain(removed);
    }

    // The footer closes on the credit block instead of the lockup:
    //   © 2026 WINDELS MarketPlace Community (WMPC)
    //   Proudly Powered by WINDELS GROUP ®
    expect(body).toContain("© 2026 WINDELS MarketPlace Community (WMPC)");
    expect(body).toContain("Proudly Powered by");
    expect(body).toContain("WINDELS GROUP ®");
    // The superseded wording is gone, so old copy cannot linger.
    expect(body).not.toContain("WIL.®");
    expect(body).not.toContain("WINDELS GROUP.");

    // The trust band and the credit block sit centred, not on the left edge:
    // walk up from each label to the nearest row that claims centre alignment.
    const styleOf = (node: Pressable) => JSON.stringify(node.props?.style ?? {});
    const centredRowFor = (label: string) => {
      const leaf = tree.root.findAll(
        (node) => typeof node.type === "string" && node.props?.children === label,
      )[0];
      expect(leaf).toBeDefined();
      let parent = leaf.parent;
      while (parent) {
        if (styleOf(parent).includes('"justifyContent":"center"')) return true;
        parent = parent.parent;
      }
      return false;
    };

    // Trust head, payment marks and badges are all centred rows.
    for (const label of ["Secure Payments", "VISA", "Verified vendors"]) {
      expect(centredRowFor(label)).toBe(true);
    }

    // Both credit lines are centre-aligned text.
    for (const lead of ["© 2026", "Proudly Powered by"]) {
      const line = tree.root.findAll(
        (node) =>
          typeof node.type === "string" &&
          styleOf(node).includes('"textAlign":"center"') &&
          node.children.some((child) => typeof child === "string" && child.includes(lead)),
      );
      expect(line.length).toBeGreaterThan(0);
    }

    // The lockup moved to the Menu sheet, so no tappable wordmark is left here.
    expect(
      tree.root.findAll(
        (node) =>
          typeof node.props?.accessibilityLabel === "string" &&
          node.props.accessibilityLabel.includes("go to the WMPC homepage"),
      ),
    ).toHaveLength(0);
    act(() => tree.unmount());
  });

  it("stretches edge to edge instead of fixing its own width", async () => {
    const { tree } = await renderFooter();
    const root = tree.root.find(
      (node) =>
        typeof node.type === "string" &&
        node.props?.accessibilityLabel === "WMPC footer",
    );

    // Every screen cancels its horizontal padding with negative margins so the
    // footer reaches both edges. A fixed width resolves against the *padded*
    // box, so it fell short on the right by twice that padding (32px at
    // spacing.lg, the reported white gap). Stretching sizes the band to the row
    // after margins, so it spans the viewport exactly.
    const style = StyleSheet.flatten(root.props.style) as {
      width?: unknown;
      alignSelf?: unknown;
    };
    expect(style.width).toBeUndefined();
    expect(style.alignSelf).toBe("stretch");

    // The band's own background covers every section of the footer.
    expect(StyleSheet.flatten(root.props.style).backgroundColor).toBeDefined();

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
    for (const group of MENU_GROUPS) expect(body).not.toContain(group.key);
    // The credit block still ends the footer in flush mode.
    expect(body).toContain("© 2026 WINDELS MarketPlace Community (WMPC)");
    expect(body).toContain("WINDELS GROUP ®");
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
      // 0.62em per character keeps this an upper bound for the bold face. The
      // region/flag pill shows "Nigeria · Global" on wide screens and
      // "Nigeria" on narrow ones (a country name, never the delivery address),
      // matching how the web footer reads.
      const widestLabels = layout.showLanguageLabel
        ? ["English (EN)", "$ USD", layout.showRegionDetail ? "Nigeria · Global" : "Nigeria"]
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

    // Phones keep the full language label but cap the flag pill at the country:
    // "Nigeria · Global" beside the other two needs ~490px to stay unellipsised.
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
    expect(byLabel(tree, /Change country flag/)).toBeDefined();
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

  it("opens the country/flag picker from the flag pill", async () => {
    const { tree } = await renderFooter();
    act(() => byLabel(tree, /Change country flag/)!.props.onPress());
    // Auto-detect entry + at least one country row renders in the sheet.
    expect(byLabel(tree, /Auto-detect/)).toBeDefined();
    expect(byLabel(tree, "Ghana")).toBeDefined();
    act(() => tree.unmount());
  });

  it("pins a country when picked and can return to auto-detect", async () => {
    const { tree } = await renderFooter();
    act(() => byLabel(tree, /Change country flag/)!.props.onPress());
    const ghana = byLabel(tree, "Ghana");
    expect(ghana).toBeDefined();
    act(() => ghana!.props.onPress());
    expect(store.getState().prefs.countryCode).toBe("GH");
    // Re-open and reset to auto.
    act(() => byLabel(tree, /Change country flag/)!.props.onPress());
    const auto = byLabel(tree, /Auto-detect/);
    expect(auto).toBeDefined();
    act(() => auto!.props.onPress());
    expect(store.getState().prefs.countryCode).toBeNull();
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
      ...MENU_GROUPS.flatMap((group) => group.links.map((link) => link.path)),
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

  // Row-level behaviour (guest -> sign-in, signed-in -> real page, vendor-only
  // dashboard) moved with the rows: it is covered in __tests__/menuSheet.test.tsx.
  it("exposes a delivery-address deep-link inside the country sheet", async () => {
    const { tree, onOpen } = await renderFooter();
    // The flag pill opens the country sheet; the sheet carries a link to the
    // existing delivery location screen.
    act(() => byLabel(tree, /Change country flag/)!.props.onPress());
    const delivery = byLabel(tree, /Change delivery location/);
    expect(delivery).toBeDefined();
    act(() => delivery!.props.onPress());
    expect(onOpen).toHaveBeenCalledWith("/location");
    act(() => tree.unmount());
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
    // The flag pill shows the detected country (Nigeria, auto-detected from the
    // device locale/time zone), labelled "Nigeria · Global" like web.
    expect(body).toContain("Nigeria · Global");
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

  it("closes every sheet the footer icons open from the X in its header", async () => {
    const { tree } = await renderFooter();

    for (const trigger of [/Change language/, /Change currency/]) {
      act(() => byLabel(tree, trigger)!.props.onPress());

      // The backdrop and the header chip are both close controls; the chip is
      // the one this test insists on, so it is the last one in the tree.
      const closes = tree.root.findAll(
        (node) =>
          node.props?.accessibilityLabel === "Close" &&
          typeof node.props?.onPress === "function",
      );
      expect(closes.length).toBeGreaterThanOrEqual(2);

      act(() => closes[closes.length - 1].props.onPress());
      // Closed: the option rows are gone.
      expect(byLabel(tree, "Yorùbá")).toBeUndefined();
    }

    act(() => tree.unmount());
  });

  it("centres the lockup in the header of the footer's menus", async () => {
    const { tree } = await renderFooter();

    act(() => byLabel(tree, /Change language/)!.props.onPress());

    // Each footer menu carries the same centred mark in its header.
    const layer = tree.root.findAll(
      (node) =>
        typeof node.type === "string" &&
        (StyleSheet.flatten(node.props?.style) as { alignItems?: string })
          ?.alignItems === "center" &&
        (StyleSheet.flatten(node.props?.style) as { left?: number })?.left === 0 &&
        (StyleSheet.flatten(node.props?.style) as { right?: number })?.right === 0,
    );
    expect(layer.length).toBeGreaterThan(0);
    expect(
      layer[0].findAll(
        (node) => node.props?.accessibilityLabel === "WINDELS Marketplace Community",
      ).length,
    ).toBeGreaterThan(0);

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
    // With the link groups gone, the locale row is what mirrors for RTL: its
    // controls reverse so the icon/chevron edges swap sides. Pressable styles
    // are functions, so resolve them before serialising.
    const hasRowReverse = (node: { props?: { style?: unknown } }) => {
      const style = node.props?.style;
      const resolved =
        typeof style === "function"
          ? (style as (state: { pressed: boolean }) => unknown)({ pressed: false })
          : style;
      return String(JSON.stringify(resolved ?? null)).includes("row-reverse");
    };
    expect(tree.root.findAll(hasRowReverse).length).toBeGreaterThanOrEqual(3);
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
    // The flag pill opens the country picker through ScreenFooter's real
    // `openPath`-compatible wiring without throwing.
    const flagPill = byLabel(tree, /Change country flag/);
    expect(flagPill).toBeDefined();
    expect(() => act(() => flagPill!.props.onPress())).not.toThrow();
    // The delivery-location deep link inside the sheet also routes cleanly.
    const delivery = byLabel(tree, /Change delivery location/);
    expect(delivery).toBeDefined();
    act(() => tree.unmount());
  });
});
