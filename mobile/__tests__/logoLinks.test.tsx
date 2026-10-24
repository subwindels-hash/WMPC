import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Provider } from "react-redux";
import { store } from "../src/store";
import { BrandLockup } from "../src/components/brand/BrandLockup";
import { HomeFooter } from "../src/components/home/sections/discovery";
import { HomeHeader } from "../src/components/home/HomeHeader";

jest.mock("react-native/Libraries/Animated/NativeAnimatedHelper");

const LOGO_LINK_LABEL = "WINDELS Marketplace Community — go to the WMPC homepage";
const Stack = createNativeStackNavigator();

/** Every host node in a rendered tree. */
function nodes(tree: TestRenderer.ReactTestRenderer): TestRenderer.ReactTestInstance[] {
  return tree.root.findAll(() => true, { deep: true });
}

function findLogoLink(tree: TestRenderer.ReactTestRenderer) {
  return nodes(tree).find(
    (node) =>
      node.props?.accessibilityLabel === LOGO_LINK_LABEL &&
      typeof node.props?.onPress === "function",
  );
}

describe("WMPC logo is clickable everywhere it appears", () => {
  it("renders as a real link and fires onPress when tapped", () => {
    const onPress = jest.fn();
    let tree!: TestRenderer.ReactTestRenderer;
    act(() => {
      tree = TestRenderer.create(<BrandLockup height={34} onPress={onPress} />);
    });

    const link = tree.root.find(
      (node) => node.props?.accessibilityRole === "link" && node.props?.onPress === onPress,
    );
    expect(link.props.accessibilityLabel).toBe(LOGO_LINK_LABEL);

    act(() => link.props.onPress());
    expect(onPress).toHaveBeenCalledTimes(1);
    act(() => tree.unmount());
  });

  it("stays a plain image (not a control) when no handler is supplied", () => {
    let tree!: TestRenderer.ReactTestRenderer;
    act(() => {
      tree = TestRenderer.create(<BrandLockup height={34} />);
    });

    expect(findLogoLink(tree)).toBeUndefined();
    const image = tree.root.find(
      (node) => node.props?.accessibilityRole === "image",
    );
    expect(image.props.accessibilityLabel).toBe("WINDELS Marketplace Community");
    act(() => tree.unmount());
  });

  const screens: { name: string; load: () => React.ComponentType<never>; params?: object }[] = [
    {
      name: "Sign in",
      // The navigator passes `variant` as a prop, not a route param.
      load: () => {
        const { SignInScreen } = require("../src/screens/auth/SignInScreen");
        return function CustomerSignIn() {
          return <SignInScreen variant="customer" />;
        } as never;
      },
    },
    {
      name: "Register",
      load: () => require("../src/screens/auth/RegisterScreen").RegisterScreen,
    },
    {
      name: "Forgot password",
      load: () => require("../src/screens/auth/PasswordScreens").ForgotPasswordScreen,
    },
    {
      name: "About / Info",
      load: () => require("../src/screens/content/InfoScreen").InfoScreen,
      params: { page: "about" },
    },
  ];

  it.each(screens)("exposes a logo link on the $name screen", async ({ load, params, name }) => {
    const Screen = load() as unknown as React.ComponentType<object>;
    let tree!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      tree = TestRenderer.create(
        <Provider store={store}>
          <NavigationContainer>
            <Stack.Navigator screenOptions={{ headerShown: false }}>
              <Stack.Screen name="Screen" component={Screen} initialParams={params as never} />
            </Stack.Navigator>
          </NavigationContainer>
        </Provider>,
      );
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 30));
    });

    const link = findLogoLink(tree);
    expect(link).toBeDefined();
    if (name === "Sign in" || name === "Register") {
      expect(tree.root.findByType(BrandLockup).props.style).toMatchObject({ alignSelf: "center" });
    }
    // Tapping must not throw (routing is stubbed by the test navigator).
    expect(() => act(() => link!.props.onPress())).not.toThrow();

    act(() => tree.unmount());
  });

  it("keeps the wordmark out of the footer — it moved to the Menu sheet", () => {
    const onOpen = jest.fn();
    let tree!: TestRenderer.ReactTestRenderer;
    act(() => {
      tree = TestRenderer.create(
        <Provider store={store}>
          <HomeFooter onOpen={onOpen} />
        </Provider>,
      );
    });

    // The lockup is no longer the footer's closing element; the credit lines
    // close it instead. `menuSheet.test.tsx` covers the moved logo.
    expect(findLogoLink(tree)).toBeUndefined();
    expect(
      nodes(tree).some(
        (node) => node.props?.accessibilityLabel === "WINDELS Marketplace Community",
      ),
    ).toBe(false);
    act(() => tree.unmount());
  });

  it("puts the wordmark on the marketplace header's centre line", () => {
    let tree!: TestRenderer.ReactTestRenderer;
    act(() => {
      tree = TestRenderer.create(
        <Provider store={store}>
          <NavigationContainer>
            <Stack.Navigator screenOptions={{ headerShown: false }}>
              <Stack.Screen name="Screen" component={HomeHeader as never} />
            </Stack.Navigator>
          </NavigationContainer>
        </Provider>,
      );
    });

    // The header carries the official lockup again (product decision), centred
    // between "Deliver to" and the actions — see homeHeaderLogo.test.tsx for
    // the track-by-track centring assertions.
    expect(findLogoLink(tree)).toBeDefined();
    expect(
      nodes(tree).some((node) =>
        String(node.props?.accessibilityLabel ?? "").startsWith("WINDELS Marketplace Community"),
      ),
    ).toBe(true);

    // The row stays usable: the delivery location is still the anchor and the
    // notification/cart actions are still present.
    expect(
      nodes(tree).some((node) =>
        String(node.props?.accessibilityLabel ?? "").startsWith("Deliver to"),
      ),
    ).toBe(true);
    expect(
      nodes(tree).some((node) => node.props?.accessibilityLabel === "Notifications"),
    ).toBe(true);
    act(() => tree.unmount());
  });
});
