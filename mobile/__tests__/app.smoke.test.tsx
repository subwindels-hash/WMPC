import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import { AccessibilityInfo } from "react-native";

jest.mock("react-native/Libraries/Animated/NativeAnimatedHelper");

function labelsOf(node: unknown, out: string[] = []): string[] {
  if (!node || typeof node !== "object") return out;
  if (Array.isArray(node)) {
    node.forEach((child) => labelsOf(child, out));
    return out;
  }
  const props = (node as { props?: Record<string, unknown> }).props;
  if (props && typeof props.accessibilityLabel === "string") {
    out.push(props.accessibilityLabel);
  }
  labelsOf((node as { children?: unknown }).children, out);
  return out;
}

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

/**
 * Shell smoke test: mounts the real App (Provider → SafeArea → Navigation →
 * tabs → Home) under jest-expo. It proves the navigation tree, Redux store,
 * theme and tab screens can render together, and that a backend outage lands
 * on the retry state instead of a crash.
 */
describe("WMPC app shell", () => {
  it("renders the customer tab shell and survives an offline backend", async () => {
    // Keep the startup screen in its supported reduced-motion state. An
    // infinite native animation loop would otherwise outlive this async act().
    jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
    const App = require("../App").default;
    let tree: TestRenderer.ReactTestRenderer | undefined;

    try {
      await act(async () => {
        tree = TestRenderer.create(<App />);
      });
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 900));
      });

      expect(tree).toBeTruthy();
      const texts = textsOf(tree!.toJSON());

      // The bottom bar is icon-only: no tab captions are drawn, so the routes
      // remain discoverable through their accessibility labels instead.
      expect(texts).not.toEqual(
        expect.arrayContaining(["Home", "Shop", "Search", "Cart", "Account"]),
      );
      const barLabels = labelsOf(tree!.toJSON()).join(" | ");
      expect(barLabels).toMatch(/Home/);
      expect(barLabels).toMatch(/Shop/);
      expect(barLabels).toMatch(/Search/);
      expect(barLabels).toMatch(/WMPC AI Assistant/);
      expect(barLabels).toMatch(/Cart/);
      expect(barLabels).toMatch(/Account/);
      // Menu is the rightmost tab: it opens the sheet rather than a screen.
      expect(barLabels).toMatch(/Menu/);
      expect(texts).toEqual(expect.arrayContaining(["Deliver to"]));

      // The floating "Ask WMPC" launcher is gone; the assistant stays reachable
      // through its own bottom-tab icon.
      expect(texts).not.toContain("Ask WMPC");
      expect(
        labelsOf(tree!.toJSON()).some((label) => label.includes("Open WMPC AI assistant")),
      ).toBe(false);
      expect(barLabels).toMatch(/WMPC AI Assistant/);
      // Network is unavailable in the test sandbox. Every home section resolves
      // its own request, so the shell must stay up and render the honest
      // empty-state copy for API-backed rails instead of blank or fabricated
      // marketplace data.
      expect(texts.join(" ")).toMatch(
        /no (announcements right now|products in this selection yet|featured products yet|upcoming events right now)/i,
      );
    } finally {
      // Always unmount: the hero slider autoplays on an interval, and a tree
      // left mounted past the end of a failing test keeps re-rendering after
      // Jest tears the module registry down.
      if (tree) {
        await act(async () => {
          tree!.unmount();
        });
      }
    }
  });
});
