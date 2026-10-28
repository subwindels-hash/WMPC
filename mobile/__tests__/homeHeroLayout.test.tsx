import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import { Dimensions, StyleSheet } from "react-native";

import {
  HERO_WIDE_BREAKPOINT,
  MarketplaceHeroSlider,
  SponsoredAdBanners,
  heroLayout,
  type DisplaySlide,
} from "../src/components/home/sections/hero";


// Test-only layout fixtures (not promotional content). The component renders
// nothing without campaign rows, so layout tests supply two placeholder rows.
const AD_FIXTURES = [
  { id: 1, heading: "Fixture banner A", href: "https://example.test/a", imageUri: "https://example.test/a.jpg" },
  { id: 2, heading: "Fixture banner B", href: "https://example.test/b", imageUri: "https://example.test/b.jpg" },
];

jest.mock("react-native/Libraries/Animated/NativeAnimatedHelper");

const PHONES = [320, 360, 375, 390, 430];
const WIDE = [768, 1024, 1280];

/** Freeze the window width the components read. */
function setWindowWidth(width: number) {
  jest.spyOn(Dimensions, "get").mockReturnValue({
    width,
    height: 900,
    scale: 2,
    fontScale: 2,
  } as never);
}

afterEach(() => {
  jest.restoreAllMocks();
});

describe("home hero — responsive maths", () => {
  it("gives phones the full content width and stacks the banners", () => {
    for (const width of PHONES) {
      const layout = heroLayout(width);

      // Phone range, no accidental promotion to the desktop arrangement.
      expect(layout.wide).toBe(false);
      expect(width).toBeLessThan(HERO_WIDE_BREAKPOINT);

      // The slider takes everything the padded home stack leaves: 12px each side.
      expect(layout.sliderWidth).toBe(width - 24);
      expect(layout.sliderWidth).toBeGreaterThan(0);
      expect(layout.sliderWidth).toBe(layout.contentWidth);
    }
  });

  it("scales the phone slider height and keeps the controls on screen", () => {
    const heights = PHONES.map((width) => heroLayout(width).sliderHeight);

    for (const height of heights) {
      // Tall enough for eyebrow + heading + description + CTA + dots...
      expect(height).toBeGreaterThanOrEqual(232);
      // ...and never taller than the desktop panel.
      expect(height).toBeLessThanOrEqual(312);
    }
    // Monotonic in screen width: a small phone gets a shorter panel.
    expect(heights).toEqual([...heights].sort((a, b) => a - b));
    expect(heights[0]).toBeLessThan(heights[heights.length - 1]);
  });

  it("keeps the ad column proportional on tablets and unchanged on desktop", () => {
    // Tablet band: one third of the row, never the old flat 280px floor that
    // made the ads 37.6% of a 768px layout.
    for (const width of [768, 900]) {
      const layout = heroLayout(width);
      expect(layout.wide).toBe(true);

      const share = layout.adColumnWidth / layout.contentWidth;
      expect(share).toBeLessThanOrEqual(1 / 3);
      expect(layout.adColumnWidth).toBeGreaterThanOrEqual(240);
      expect(layout.adColumnWidth).toBeLessThanOrEqual(280);
      // The slider keeps the larger share and never drops below 240px.
      expect(layout.sliderWidth).toBeGreaterThan(layout.adColumnWidth);
      expect(layout.sliderWidth).toBeGreaterThanOrEqual(240);

      // Columns and gap add up to the row exactly — nothing to overflow.
      expect(layout.sliderWidth + layout.gap + layout.adColumnWidth).toBe(
        layout.contentWidth,
      );
    }

    // Desktop keeps the previous values exactly.
    expect(heroLayout(1024).adColumnWidth).toBe(287);
    expect(heroLayout(1440).adColumnWidth).toBe(360);
    for (const width of [1024, 1280, 1440]) {
      const layout = heroLayout(width);
      expect(layout.wide).toBe(true);
      expect(layout.sliderHeight).toBe(312);
      expect(layout.adColumnWidth).toBeGreaterThanOrEqual(280);
      expect(layout.adColumnWidth).toBeLessThanOrEqual(360);
      expect(layout.sliderWidth + layout.gap + layout.adColumnWidth).toBe(
        layout.contentWidth,
      );
    }
  });

  it("fits the columns inside the measured row, not the window", () => {
    // A measured row narrower than `windowWidth - 24` (scrollbar, padded or
    // embedded container) must still produce columns that fit.
    for (const width of [1440, 1024, 900, 768]) {
      for (const shrink of [0, 15, 40]) {
        const available = width - 24 - shrink;
        const layout = heroLayout(width, available);

        expect(layout.contentWidth).toBe(available);
        expect(
          layout.sliderWidth + layout.gap + layout.adColumnWidth,
        ).toBe(available);
        // The rule is "a third of the row, but never thinner than 240px", so
        // the column fits and stays readable even on a squeezed row.
        expect(layout.adColumnWidth).toBeLessThanOrEqual(
          Math.max(240, Math.ceil(available / 3)),
        );
        expect(layout.adColumnWidth).toBeLessThanOrEqual(available - 240);
      }
    }
  });

  it("never produces a negative or overflowing slider width", () => {
    for (const width of [...PHONES, ...WIDE, 280, 1920, 600]) {
      const layout = heroLayout(width);
      expect(layout.sliderWidth).toBeGreaterThanOrEqual(0);
      expect(layout.sliderWidth).toBeLessThanOrEqual(layout.contentWidth);
      expect(layout.contentWidth).toBeGreaterThanOrEqual(0);
    }
  });
});

function texts(tree: TestRenderer.ReactTestRenderer): string[] {
  return tree.root
    .findAll(() => true, { deep: true })
    .flatMap((node) =>
      node.children.filter((child) => typeof child === "string"),
    ) as string[];
}

function direction(tree: TestRenderer.ReactTestRenderer): string | undefined {
  const node = tree.root.findAll(
    (candidate) =>
      typeof candidate.type === "string" &&
      JSON.stringify(StyleSheet.flatten(candidate.props?.style) ?? {}).includes(
        '"flexDirection"',
      ),
  )[0];
  return node
    ? (StyleSheet.flatten(node.props.style) as { flexDirection?: string })
        .flexDirection
    : undefined;
}

describe("home hero — sponsored banners", () => {
  /**
   * The two cards, as host nodes. `Pressable` takes a style *function*, so the
   * resolved array is read from the rendered host View instead.
   */
  const cards = (tree: TestRenderer.ReactTestRenderer) =>
    tree.root.findAll(
      (node) =>
        typeof node.type === "string" &&
        (StyleSheet.flatten(node.props?.style) as { flexBasis?: number })
          ?.flexBasis === 0,
    );

  it("keeps both banners on one row at every phone width", () => {
    for (const width of PHONES) {
      setWindowWidth(width);
      let tree!: TestRenderer.ReactTestRenderer;
      act(() => {
        tree = TestRenderer.create(<SponsoredAdBanners ads={AD_FIXTURES} onOpen={jest.fn()} />);
      });

      // One shared horizontal row — never stacked, never wrapped.
      const row = tree.root.find(
        (node) =>
          typeof node.type === "string" &&
          (StyleSheet.flatten(node.props?.style) as { flexDirection?: string })
            ?.flexDirection === "row" &&
          (StyleSheet.flatten(node.props?.style) as { flexWrap?: string })
            ?.flexWrap === "nowrap",
      );
      expect(row).toBeDefined();

      // Both cards, each allowed to shrink, sharing the width evenly.
      const banners = cards(tree);
      expect(banners).toHaveLength(2);
      const heights = banners.map(
        (card) => (StyleSheet.flatten(card.props.style) as { height: number }).height,
      );
      for (const card of banners) {
        const style = StyleSheet.flatten(card.props.style) as {
          flexGrow?: number;
          minWidth?: number;
        };
        expect(style.flexGrow).toBe(1);
        expect(style.minWidth).toBe(0);
      }
      // Equal heights, so the pair stays visually balanced.
      expect(heights[0]).toBe(heights[1]);
      expect(heights[0]).toBeLessThanOrEqual(118);

      // Neither advertisement is hidden on mobile.
      const body = texts(tree);
      expect(body).toContain("Fixture banner A");
      expect(body).toContain("Fixture banner B");
      act(() => tree.unmount());
    }
  });

  it("shrinks the card internals on narrow phones instead of wrapping", () => {
    const measure = (width: number) => {
      setWindowWidth(width);
      let tree!: TestRenderer.ReactTestRenderer;
      act(() => {
        tree = TestRenderer.create(<SponsoredAdBanners ads={AD_FIXTURES} onOpen={jest.fn()} />);
      });
      const card = cards(tree)[0];
      // The first child inside the card that carries a width-constrained style.
      const content = card.findAll(
        (node) =>
          typeof node.type === "string" &&
          (StyleSheet.flatten(node.props?.style) as { maxWidth?: string })
            ?.maxWidth === "100%",
      )[0];
      expect(content).toBeDefined();
      const style = StyleSheet.flatten(content.props.style) as {
        padding?: number;
        minWidth?: number;
      };
      act(() => tree.unmount());
      return style;
    };

    const narrow = measure(320);
    const roomy = measure(430);
    // 320px gets tighter padding; nothing claims more than the card's width.
    expect(narrow.padding).toBeLessThan(roomy.padding!);
    expect(narrow.minWidth).toBe(0);
    expect(roomy.minWidth).toBe(0);
  });

  it("keeps the banners stacked in the wide column beside the slider", () => {
    for (const width of WIDE) {
      setWindowWidth(width);
      let tree!: TestRenderer.ReactTestRenderer;
      act(() => {
        tree = TestRenderer.create(
          <SponsoredAdBanners ads={AD_FIXTURES} onOpen={jest.fn()} layout="column" />,
        );
      });
      // HomeScreen asks for the column from 768 up, matching desktop/tablet.
      expect(direction(tree)).toBe("column");
      act(() => tree.unmount());
    }
  });

  it("fills the slider height with the two banners when stacked", () => {
    const flat = (node: TestRenderer.ReactTestInstance) =>
      StyleSheet.flatten(node.props?.style) as Record<string, unknown>;

    for (const width of WIDE) {
      setWindowWidth(width);
      let tree!: TestRenderer.ReactTestRenderer;
      act(() => {
        tree = TestRenderer.create(
          <SponsoredAdBanners ads={AD_FIXTURES} onOpen={jest.fn()} layout="column" />,
        );
      });

      const column = tree.root.find(
        (node) =>
          typeof node.type === "string" &&
          flat(node).flexDirection === "column" &&
          flat(node).flexGrow === 1,
      );
      // Grows into the height the slider gives the row, and may shrink again.
      expect(flat(column).flexGrow).toBe(1);
      expect(flat(column).minHeight).toBe(0);

      // Each banner takes half of that height (minus the gap) instead of
      // sitting at its own 118px and leaving dead space underneath.
      const banners = cards(tree);
      expect(banners).toHaveLength(2);
      for (const banner of banners) {
        expect(flat(banner).flexBasis).toBe(0);
        expect(flat(banner).flexGrow).toBe(1);
        expect(flat(banner).flexShrink).toBe(1);
        // A floor for the worst case, never a fixed height.
        expect(flat(banner).minHeight).toBe(118);
        expect(flat(banner).height).toBeUndefined();
      }

      // 312px slider = 152 + 8 + 152, so the column ends exactly where the
      // slider does — no slack above or below the banners.
      const { sliderHeight } = heroLayout(width);
      expect(sliderHeight).toBe(312);
      expect((sliderHeight - 8) / 2).toBe(152);
      act(() => tree.unmount());
    }
  });

  it("keeps the phone row content-sized under the slider", () => {
    setWindowWidth(390);
    let tree!: TestRenderer.ReactTestRenderer;
    act(() => {
      tree = TestRenderer.create(<SponsoredAdBanners ads={AD_FIXTURES} onOpen={jest.fn()} />);
    });
    // Phones own their height (118px cards), so the row itself must not stretch
    // into a parent height — that fill only applies beside the slider.
    const row = tree.root.find(
      (node) =>
        typeof node.type === "string" &&
        (StyleSheet.flatten(node.props?.style) as Record<string, unknown>)
          ?.flexDirection === "row",
    );
    const style = StyleSheet.flatten(row.props?.style) as Record<string, unknown>;
    expect(style.flexGrow).not.toBe(1);
    expect(style.flexBasis).not.toBe(0);
    act(() => tree.unmount());
  });

  it("lets a caller force one row even on tablets", () => {
    setWindowWidth(1024);
    let tree!: TestRenderer.ReactTestRenderer;
    act(() => {
      tree = TestRenderer.create(
        <SponsoredAdBanners ads={AD_FIXTURES} onOpen={jest.fn()} layout="row" />,
      );
    });
    expect(direction(tree)).toBe("row");
    act(() => tree.unmount());
  });
});

describe("home hero — slider sizing", () => {
  const slides: DisplaySlide[] = [
    {
      eyebrow: "MEGA DEALS",
      heading: "Big Deals.",
      description: "Shop top products from trusted vendors.",
      ctaText: "Shop Now",
      ctaUrl: "/products",
      source: { uri: "data:image/png;base64," },
    },
  ];

  it("applies the phone height to the panel and its content box", () => {
    setWindowWidth(375);
    const height = heroLayout(375).sliderHeight;
    let tree!: TestRenderer.ReactTestRenderer;
    act(() => {
      tree = TestRenderer.create(
        <MarketplaceHeroSlider
          slides={slides}
          onPressCta={jest.fn()}
          height={height}
        />,
      );
    });

    const heights = tree.root
      .findAll(
        (node) =>
          typeof node.type === "string" &&
          (StyleSheet.flatten(node.props?.style) as { minHeight?: number })
            ?.minHeight === height,
      )
      .map(
        (node) =>
          (StyleSheet.flatten(node.props.style) as { minHeight: number })
            .minHeight,
      );
    // Both the slide and its padded content box scale together.
    expect(heights.length).toBeGreaterThanOrEqual(2);
    act(() => tree.unmount());
  });

  it("keeps the desktop panel when no phone height is passed", () => {
    setWindowWidth(1280);
    let tree!: TestRenderer.ReactTestRenderer;
    act(() => {
      tree = TestRenderer.create(
        <MarketplaceHeroSlider slides={slides} onPressCta={jest.fn()} />,
      );
    });
    const mins = tree.root
      .findAll(
        (node) =>
          typeof node.type === "string" &&
          (StyleSheet.flatten(node.props?.style) as { minHeight?: number })
            ?.minHeight !== undefined,
      )
      .map(
        (node) =>
          (StyleSheet.flatten(node.props.style) as { minHeight: number })
            .minHeight,
      );
    // Slide + content box keep the stylesheet's desktop 312px default; nothing
    // passes a phone height, so the wide layout is untouched.
    expect(mins).toEqual([312, 312]);
    act(() => tree.unmount());
  });
});
