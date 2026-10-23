import React from "react";
import { StyleSheet } from "react-native";
import TestRenderer, { act } from "react-test-renderer";

import { VoiceSearchSheet } from "../src/components/catalog/VoiceSearchSheet";
import { isVoiceSearchAvailable, startVoiceSearch } from "../src/lib/voiceSearch";

jest.mock("react-native/Libraries/Animated/NativeAnimatedHelper");

jest.mock("../src/lib/voiceSearch", () => {
  const actual = jest.requireActual("../src/lib/voiceSearch");
  return {
    ...actual,
    isVoiceSearchAvailable: jest.fn(() => true),
    startVoiceSearch: jest.fn(),
  };
});

const available = isVoiceSearchAvailable as jest.Mock;
const start = startVoiceSearch as jest.Mock;

type Handlers = {
  onStart?: () => void;
  onTranscript?: (text: string, isFinal: boolean) => void;
  onError?: (code: string) => void;
  onEnd?: () => void;
};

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

function press(tree: TestRenderer.ReactTestRenderer, label: string) {
  const target = tree.root.find(
    (node) =>
      typeof node.type !== "string" &&
      node.props?.accessibilityLabel === label &&
      typeof node.props?.onPress === "function",
  );
  act(() => target.props.onPress());
}

/** Every tree is unmounted: the listening pulse is an Animated loop and must
 * stop with the test, or it runs on after Jest tears the environment down. */
let trees: TestRenderer.ReactTestRenderer[] = [];

function render(ui: React.ReactElement): TestRenderer.ReactTestRenderer {
  let tree!: TestRenderer.ReactTestRenderer;
  act(() => {
    tree = TestRenderer.create(ui);
  });
  trees.push(tree);
  return tree;
}

describe("VoiceSearchSheet", () => {
  afterEach(() => {
    act(() => {
      for (const tree of trees) tree.unmount();
    });
    trees = [];
  });

  beforeEach(() => {
    jest.clearAllMocks();
    available.mockReturnValue(true);
    start.mockResolvedValue({ stop: jest.fn(), abort: jest.fn() });
  });

  it("shows a live transcript and delivers the final phrase once", () => {
    const onResult = jest.fn();
    const onClose = jest.fn();
    let handlers: Handlers = {};

    start.mockImplementation(async (given: Handlers) => {
      handlers = given;
      return { stop: jest.fn(), abort: jest.fn() };
    });

    const tree = render(
      <VoiceSearchSheet visible onClose={onClose} onResult={onResult} locale="en-NG" />,
    );

    // Interim words appear while the shopper is still speaking…
    act(() => handlers.onTranscript?.("wireless head", false));
    expect(texts(tree).join(" ")).toContain("wireless head");
    expect(onResult).not.toHaveBeenCalled();

    // …and only the final phrase is handed back, exactly once.
    act(() => handlers.onTranscript?.("wireless headphones", true));
    expect(onResult).toHaveBeenCalledTimes(1);
    expect(onResult).toHaveBeenCalledWith("wireless headphones");
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(start).toHaveBeenCalledWith(expect.any(Object), "en-NG");
  });

  it("explains a failure in words and never submits an empty search", () => {
    const onResult = jest.fn();
    const onClose = jest.fn();
    let handlers: Handlers = {};

    start.mockImplementation(async (given: Handlers) => {
      handlers = given;
      return { stop: jest.fn(), abort: jest.fn() };
    });

    const tree = render(
      <VoiceSearchSheet visible onClose={onClose} onResult={onResult} />,
    );

    act(() => handlers.onError?.("no-speech"));
    const copy = texts(tree).join(" ");
    expect(copy).toContain("We didn't catch that");
    expect(copy).toContain("Try again");
    expect(onResult).not.toHaveBeenCalled();

    // "Try again" starts a fresh session rather than replaying the old one.
    const callsBefore = start.mock.calls.length;
    act(() => press(tree, "Try voice search again"));
    expect(start.mock.calls.length).toBe(callsBefore + 1);
  });

  it("stops listening when the shopper cancels", async () => {
    const abort = jest.fn();
    const onResult = jest.fn();
    const onClose = jest.fn();

    start.mockResolvedValue({ stop: jest.fn(), abort });

    const tree = render(
      <VoiceSearchSheet visible onClose={onClose} onResult={onResult} />,
    );

    // Let the recogniser finish opening, then cancel mid-listen.
    await act(async () => {});
    act(() => press(tree, "Cancel voice search"));
    expect(abort).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
    expect(onResult).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it("points the shopper at typing when the device cannot listen", () => {
    available.mockReturnValue(false);
    const onClose = jest.fn();

    const tree = render(
      <VoiceSearchSheet visible onClose={onClose} onResult={jest.fn()} />,
    );

    expect(start).not.toHaveBeenCalled();
    const copy = texts(tree).join(" ");
    expect(copy).toContain("Voice search isn't available on this device");
    expect(copy).toContain("Type instead");

    act(() => press(tree, "Close and type instead"));
    expect(onClose).toHaveBeenCalled();
  });

  it("keeps the message area a fixed height so the sheet never jumps", () => {
    const tree = render(
      <VoiceSearchSheet visible onClose={jest.fn()} onResult={jest.fn()} />,
    );

    const message = tree.root.findAll(
      (node) =>
        typeof node.type === "string" &&
        (StyleSheet.flatten(node.props?.style) as { minHeight?: number } | undefined)?.minHeight === 40,
    );
    expect(message.length).toBeGreaterThan(0);
  });
});
