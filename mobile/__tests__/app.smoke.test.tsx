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
  // The shell settles on real network failures and the empty-state poll can take
  // several seconds; the default 5s limit is shorter than that.
  jest.setTimeout(30000);

  it("renders the customer tab shell and survives an offline backend", async () => {
    // Keep the startup screen in its supported reduced-motion state. An
    // infinite native animation loop would otherwise outlive this async act().
    jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
    // Simulate an unreachable backend: every request fails at once with a network
    // error. Without this, requests hang for the client's 25s timeout and the
    // rails never reach their empty state inside the test window.
    const api = require("../src/api/client").default;
    api.defaults.adapter = async () => {
      const err = Object.assign(new Error("Network Error"), { code: "ERR_NETWORK", isAxiosError: true });
      throw err;
    };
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
      // The rails settle when their own request fails, which can take longer than
      // a fixed sleep. Poll (bounded) for the empty-state copy instead of guessing.
      const emptyStatePattern =
        /no (announcements right now|products in this selection yet|featured products yet|upcoming events right now)/i;
      const deadline = Date.now() + 20000;
      let currentTexts = texts;
      while (!emptyStatePattern.test(currentTexts.join(" ")) && Date.now() < deadline) {
        await act(async () => {
          await new Promise((resolve) => setTimeout(resolve, 250));
        });
        currentTexts = textsOf(tree!.toJSON());
      }
      expect(currentTexts.join(" ")).toMatch(emptyStatePattern);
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
