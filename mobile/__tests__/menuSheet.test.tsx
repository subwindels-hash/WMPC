import React from "react";
import { StyleSheet } from "react-native";
import TestRenderer, { act } from "react-test-renderer";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Provider } from "react-redux";

import { store } from "../src/store";
import { setUser } from "../src/store/authSlice";
import { MenuSheet } from "../src/components/nav/MenuSheet";
import { MENU_GROUPS } from "../src/lib/menuGroups";
import { openPath } from "../src/navigation/linkRouter";

jest.mock("react-native/Libraries/Animated/NativeAnimatedHelper");

const Stack = createNativeStackNavigator();

/**
 * Text inside the sheet. It walks the *instance* tree rather than `toJSON()`:
 * the sheet is a native `Modal`, whose children do not appear in the JSON tree
 * even while visible (the touchable rows themselves are found via `tree.root`).
 */
function texts(tree: TestRenderer.ReactTestRenderer): string[] {
  const out: string[] = [];
  const walk = (node: TestRenderer.ReactTestInstance | string) => {
    if (typeof node === "string") {
      out.push(node);
      return;
    }
    for (const child of node.children) {
      if (typeof child === "string") out.push(child);
      else walk(child);
    }
  };
  walk(tree.root);
  return out;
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

/**
 * The sheet routes through `openPath`, so the navigator here is only a host: any
 * tap is recorded instead of being mounted as a real screen.
 */
async function renderSheet({ visible = true } = {}) {
  const pushed: string[] = [];
  const onClose = jest.fn();
  const openSpy = jest
    .spyOn(require("../src/navigation/linkRouter"), "openPath")
    .mockImplementation(((_nav: unknown, path: string) => {
      pushed.push(path);
    }) as never);

  let tree!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    tree = TestRenderer.create(
      <Provider store={store}>
        <NavigationContainer>
          <Stack.Navigator screenOptions={{ headerShown: false }}>
            <Stack.Screen name="Host">
              {() => (
                <MenuSheet visible={visible} onClose={onClose} />
              )}
            </Stack.Screen>
          </Stack.Navigator>
        </NavigationContainer>
      </Provider>,
    );
  });
  return { tree, pushed, openSpy, onClose };
}

beforeEach(() => {
  act(() => {
    store.dispatch(setUser(null));
  });
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe("bottom-bar menu sheet", () => {
  it("carries the WINDELS lockup that used to close the footer", async () => {
    const { tree, pushed } = await renderSheet();

    // The sheet, not the footer, is where the wordmark lives now. It is a real
    // link, so it is found by its pressable label rather than by image alone.
    const logo = tree.root.find(
      (node) =>
        node.props?.accessibilityLabel ===
          "WINDELS Marketplace Community — go to the WMPC homepage" &&
        typeof node.props?.onPress === "function",
    );
    expect(logo).toBeDefined();

    act(() => logo.props.onPress());
    expect(pushed).toEqual(["/"]);
    act(() => tree.unmount());
  });

  it("centres the lockup in its own header layer, clear of the close button", async () => {
    const { tree } = await renderSheet();

    // The mark lives in an absolutely-positioned, full-width layer, so the
    // title and the close chip cannot push it off the header's centre line.
    const layer = tree.root.find(
      (node) =>
        typeof node.type === "string" &&
        (StyleSheet.flatten(node.props?.style) as { alignItems?: string })
          ?.alignItems === "center" &&
        (StyleSheet.flatten(node.props?.style) as { justifyContent?: string })
          ?.justifyContent === "center" &&
        (StyleSheet.flatten(node.props?.style) as { left?: number })?.left === 0 &&
        (StyleSheet.flatten(node.props?.style) as { right?: number })?.right === 0,
    );
    expect(layer).toBeDefined();

    // The lockup sits inside that layer and is still the link home.
    const logo = layer.findAll(
      (node) =>
        node.props?.accessibilityLabel ===
          "WINDELS Marketplace Community — go to the WMPC homepage" &&
        typeof node.props?.onPress === "function",
    );
    expect(logo.length).toBeGreaterThan(0);

    // The close chip is not inside the centred layer, so it cannot shift it.
    const closes = tree.root.findAll(
      (node) =>
        node.props?.accessibilityLabel === "Close" &&
        typeof node.props?.onPress === "function",
    );
    const headerClose = closes[closes.length - 1];
    expect(layer.findAll((node) => node === headerClose)).toHaveLength(0);
    act(() => tree.unmount());
  });

  it("closes from the X in the title row, beside the lockup", async () => {
    const { tree, onClose } = await renderSheet();

    const closes = tree.root.findAll(
      (node) =>
        node.props?.accessibilityLabel === "Close" &&
        typeof node.props?.onPress === "function",
    );
    // Backdrop + the header chip.
    expect(closes.length).toBeGreaterThanOrEqual(2);

    act(() => closes[closes.length - 1].props.onPress());
    expect(onClose).toHaveBeenCalledTimes(1);
    act(() => tree.unmount());
  });

  it("lists every footer destination group", async () => {
    const { tree } = await renderSheet();
    const body = texts(tree).join(" ");
    for (const group of MENU_GROUPS) {
      expect(body).toContain(group.key);
    }
    act(() => tree.unmount());
  });

  it("renders no rows while closed", async () => {
    const { tree } = await renderSheet({ visible: false });
    expect(
      tree.root.findAll(
        (node) =>
          typeof node.props?.accessibilityLabel === "string" &&
          typeof node.props?.onPress === "function",
      ),
    ).toHaveLength(0);
    act(() => tree.unmount());
  });

  it("reuses the footer groups instead of a second navigation table", async () => {
    const { tree } = await renderSheet();
    // Every row label comes from the shared table; a new hard-coded list would
    // make one of these assertions fail.
    const body = texts(tree).join(" ");
    for (const group of MENU_GROUPS) {
      for (const link of group.links) {
        if (link.roles) continue; // role-gated rows are filtered per session
        expect(body).toContain(link.key);
      }
    }
    act(() => tree.unmount());
  });

  it("routes a tap through the one path router", async () => {
    const { tree, pushed } = await renderSheet();
    const first = MENU_GROUPS[1].links.find((link) => !link.roles && !link.auth)!;
    const row = tree.root.find(
      (node) =>
        typeof node.props?.onPress === "function" &&
        node.props?.accessibilityLabel === first.key,
    );
    act(() => row.props.onPress());
    expect(pushed).toEqual([first.path]);
    act(() => tree.unmount());
  });

  it("sends a guest tapping an account row to sign-in", async () => {
    const { tree, pushed } = await renderSheet();
    const accountRow = tree.root.find(
      (node) =>
        typeof node.props?.onPress === "function" &&
        node.props?.accessibilityLabel === "My orders",
    );
    act(() => accountRow.props.onPress());
    expect(pushed).toEqual(["/login"]);
    act(() => tree.unmount());
  });

  it("opens the real page for a signed-in customer", async () => {
    act(() => {
      store.dispatch(setUser(CUSTOMER as never));
    });
    const { tree, pushed } = await renderSheet();
    const row = tree.root.find(
      (node) =>
        typeof node.props?.onPress === "function" &&
        node.props?.accessibilityLabel === "My orders",
    );
    act(() => row.props.onPress());
    expect(pushed).toEqual(["/orders"]);
    act(() => tree.unmount());
  });

  it("only offers the vendor dashboard to vendors", async () => {
    // Guests and customers: no dashboard row.
    const guest = await renderSheet();
    expect(
      guest.tree.root.findAll(
        (node) => node.props?.accessibilityLabel === "Dashboard",
      ),
    ).toHaveLength(0);
    act(() => guest.tree.unmount());

    act(() => {
      store.dispatch(setUser(VENDOR as never));
    });
    const vendor = await renderSheet();
    expect(
      vendor.tree.root.findAll(
        (node) => node.props?.accessibilityLabel === "Dashboard",
      ).length,
    ).toBeGreaterThan(0);
    act(() => vendor.tree.unmount());
  });

  it("keeps every row a real route", () => {
    // Same contract the footer test enforces, applied to the sheet's source.
    for (const group of MENU_GROUPS) {
      for (const link of group.links) {
        const calls: string[] = [];
        openPath(
          {
            navigate: (name: string) => {
              calls.push(name);
              return undefined as never;
            },
          } as never,
          link.path,
        );
        expect(calls).toHaveLength(1);
        expect(calls[0]).not.toBe("AccessDenied");
      }
    }
  });
});
