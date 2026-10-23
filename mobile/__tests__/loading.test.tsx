import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import { AccessibilityInfo, Animated, StyleSheet } from "react-native";
import { Loading } from "../src/components/ui/Loading";

jest.mock("react-native/Libraries/Animated/NativeAnimatedHelper");

function textContent(node: unknown, output: string[] = []): string[] {
  if (node == null) return output;
  if (typeof node === "string") {
    output.push(node);
    return output;
  }
  if (Array.isArray(node)) {
    for (const child of node) textContent(child, output);
    return output;
  }
  textContent((node as { children?: unknown }).children, output);
  return output;
}

describe("WMPC mobile branded loading", () => {
  afterEach(() => jest.restoreAllMocks());

  it("renders the compact WMPC ring with an accessible loading label", async () => {
    let tree: TestRenderer.ReactTestRenderer | undefined;
    await act(async () => {
      tree = TestRenderer.create(<Loading label="Loading orders" size="sm" />);
    });

    expect(textContent(tree!.toJSON())).toEqual(expect.arrayContaining(["WMPC", "Loading orders"]));
    expect(tree!.root.findAll((node) => typeof node.type === "string" && node.props.accessibilityRole === "progressbar")).toHaveLength(1);
    await act(async () => tree!.unmount());
  });

  it("uses WMPC lettering for the full-screen startup screen", async () => {
    let tree: TestRenderer.ReactTestRenderer | undefined;
    await act(async () => {
      tree = TestRenderer.create(<Loading fullScreen label="Preparing your marketplace…" tagline />);
    });

    expect(textContent(tree!.toJSON())).toEqual(expect.arrayContaining(["WMPC", "WINDELS Marketplace Community"]));
    await act(async () => tree!.unmount());
  });

  it("draws the website's silver-to-champagne ring, not a plain border", async () => {
    let tree: TestRenderer.ReactTestRenderer | undefined;
    await act(async () => {
      tree = TestRenderer.create(<Loading fullScreen label="Preparing your marketplace…" tagline />);
    });

    // The rotating sweep and its light inner disc, taken from
    // `frontend/src/app/globals.css` (.wmpc-loader__spinner).
    const sweeps = tree!.root.findAll(
      (node) =>
        typeof node.type !== "string" &&
        Array.isArray(node.props?.colors) &&
        node.props.colors.includes("#C6A15B"),
    );
    expect(sweeps).toHaveLength(1);
    expect(sweeps[0].props.colors[0]).toBe("#A8B0BA");
    expect(sweeps[0].props.colors).toContain("#E2CD97");
    expect(sweeps[0].props.colors[sweeps[0].props.colors.length - 1]).toBe("#A8B0BA");

    // Hero lettering is 1.5rem on the web loader.
    const letters = tree!.root.find(
      (node) => typeof node.type === "string" && node.props?.children === "WMPC",
    );
    expect((StyleSheet.flatten(letters.props.style) as { fontSize?: number }).fontSize).toBe(24);

    const rings = tree!.root.findAll(
      (node) =>
        typeof node.type === "string" &&
        (StyleSheet.flatten(node.props?.style) as { width?: number } | undefined)?.width === 128,
    );
    expect(rings.length).toBeGreaterThan(0);

    await act(async () => tree!.unmount());
  });

  it("does not start a rotation loop when reduced motion is enabled", async () => {
    jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
    const loop = jest.spyOn(Animated, "loop");
    let tree: TestRenderer.ReactTestRenderer | undefined;
    await act(async () => {
      tree = TestRenderer.create(<Loading label="Loading search" />);
    });
    await act(async () => Promise.resolve());

    expect(loop).not.toHaveBeenCalled();
    await act(async () => tree!.unmount());
  });
});
