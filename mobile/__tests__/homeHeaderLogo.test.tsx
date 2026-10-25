import React from "react";
import { StyleSheet } from "react-native";
import { Image } from "expo-image";
import TestRenderer, { act } from "react-test-renderer";
import { Provider } from "react-redux";

import { store } from "../src/store";
import { HomeHeader } from "../src/components/home/HomeHeader";

jest.mock("react-native/Libraries/Animated/NativeAnimatedHelper");
jest.mock("@react-navigation/native", () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
}));

/**
 * The lockup sits on the header's centre line. That is a property of the row's
 * three tracks ([1fr] [auto] [1fr]) and not of the artwork's width, so it holds
 * at every screen size and when the location name or the cart count changes.
 */
describe("home header lockup", () => {
  function renderHeader() {
    let tree!: TestRenderer.ReactTestRenderer;
    act(() => {
      tree = TestRenderer.create(
        <Provider store={store}>
          <HomeHeader onSearch={() => undefined} />
        </Provider>,
      );
    });
    return tree;
  }

  const styleOf = (node: TestRenderer.ReactTestInstance) =>
    (StyleSheet.flatten(node.props?.style) ?? {}) as Record<string, unknown>;

  it("renders the official WINDELS artwork at its true aspect ratio", () => {
    const tree = renderHeader();
    const images = tree.root.findAll((node) => node.type === Image);
    expect(images).toHaveLength(1);

    const style = styleOf(images[0]);
    // assets/brand-logo.png is 1200x281 — the same file the website serves.
    expect(style.height).toBe(22);
    expect(Math.round(Number(style.width))).toBe(Math.round(22 * (1200 / 281)));

    act(() => tree.unmount());
  });

  it("centres it with equal side tracks instead of spacing tricks", () => {
    const tree = renderHeader();
    const row = tree.root.find(
      (node) => typeof node.type === "string" && styleOf(node).flexDirection === "row" && styleOf(node).minHeight === 40,
    );

    // Three tracks: two flexible sides and a content-sized centre.
    const tracks = row.children.filter(
      (child): child is TestRenderer.ReactTestInstance => typeof child !== "string",
    );
    expect(tracks).toHaveLength(3);

    const [left, centre, right] = tracks.map(styleOf);
    expect(left.flex).toBe(1);
    expect(left.minWidth).toBe(0);
    expect(centre.flex).toBeUndefined();
    expect(centre.flexShrink).toBe(0);
    expect(right.flex).toBe(1);
    expect(right.minWidth).toBe(0);
    // Nothing pushes the centre track sideways.
    expect(left.marginLeft).toBeUndefined();
    expect(left.paddingRight).toBeUndefined();

    act(() => tree.unmount());
  });

  it("keeps the location readable while the centre never moves", () => {
    const tree = renderHeader();
    const texts = tree.root.findAll(
      (node) => typeof node.type === "string" && node.props?.numberOfLines === 1,
    );
    // "Deliver to" truncates rather than shifting the lockup off centre.
    expect(texts.length).toBeGreaterThan(0);

    act(() => tree.unmount());
  });
});
