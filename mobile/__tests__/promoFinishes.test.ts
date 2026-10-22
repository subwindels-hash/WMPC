import { PROMO_CARDS } from "../src/components/home/sections/data";
import { promoFinishes } from "../src/theme/tokens";
import type { GradientSpec, PromoFinish, PromoFinishKey } from "../src/theme/tokens";

/* ------------------------------ colour maths ------------------------------ */

type Rgba = { r: number; g: number; b: number; a: number };

function parseColor(input: string): Rgba {
  const value = input.trim().toLowerCase();
  if (value === "transparent") return { r: 0, g: 0, b: 0, a: 0 };
  const rgba = value.match(/^rgba?\(([^)]+)\)$/);
  if (rgba) {
    const [r, g, b, a = "1"] = rgba[1].split(",").map((part) => part.trim());
    return { r: Number(r), g: Number(g), b: Number(b), a: Number(a) };
  }
  const hex = value.replace("#", "");
  const full = hex.length === 3 ? hex.split("").map((c) => c + c).join("") : hex;
  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16),
    a: 1,
  };
}

const toHex = ({ r, g, b }: Rgba) =>
  `#${[r, g, b].map((c) => Math.round(c).toString(16).padStart(2, "0")).join("")}`;

/** Layer `top` over `bottom` using straight-alpha source-over compositing. */
function over(top: Rgba, bottom: Rgba): Rgba {
  const a = top.a + bottom.a * (1 - top.a);
  if (a === 0) return { r: 0, g: 0, b: 0, a: 0 };
  const mix = (t: number, b: number) => (t * top.a + b * bottom.a * (1 - top.a)) / a;
  return { r: mix(top.r, bottom.r), g: mix(top.g, bottom.g), b: mix(top.b, bottom.b), a };
}

/** Colour of a gradient at a 0–1 offset, interpolating between stops. */
function stopColor(spec: GradientSpec, offset: number): Rgba {
  const colors = spec.colors.map(parseColor);
  const locations =
    spec.locations && spec.locations.length === colors.length
      ? [...spec.locations]
      : colors.map((_, index) => index / (colors.length - 1));
  const t = Math.min(1, Math.max(0, offset));
  for (let i = 1; i < locations.length; i += 1) {
    if (t <= locations[i]) {
      const span = locations[i] - locations[i - 1] || 1;
      const local = (t - locations[i - 1]) / span;
      const a = colors[i - 1];
      const b = colors[i];
      return {
        r: a.r + (b.r - a.r) * local,
        g: a.g + (b.g - a.g) * local,
        b: a.b + (b.b - a.b) * local,
        a: a.a + (b.a - a.a) * local,
      };
    }
  }
  return colors[colors.length - 1];
}

/**
 * Painted colour of a finish at a point in unit space (0–1 across the card),
 * compositing every layer in the same order `PromoFinishLayer` renders them.
 */
function painted(finish: PromoFinish, x: number, y: number): string {
  const sample = (spec: GradientSpec) => {
    const { start, end } = spec;
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const lengthSq = dx * dx + dy * dy;
    const offset = ((x - start.x) * dx + (y - start.y) * dy) / lengthSq;
    return stopColor(spec, offset);
  };
  let pixel = parseColor(finish.backgroundColor);
  for (const spec of [finish.body, finish.facet, finish.warmth, finish.bloom, finish.sheen]) {
    if (spec) pixel = over(sample(spec), pixel);
  }
  return toHex(pixel);
}

/** sRGB relative luminance (WCAG 2.1). */
function luminance(hex: string): number {
  const { r, g, b } = parseColor(hex);
  const channel = (value: number) => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

/** Grid of points covering the copy column (eyebrow + title + description). */
function copySamples(): { x: number; y: number }[] {
  const points: { x: number; y: number }[] = [];
  for (let x = 0.04; x <= 0.62; x += 0.116) {
    for (let y = 0.1; y <= 0.72; y += 0.124) points.push({ x, y });
  }
  return points;
}

/* --------------------------------- tests --------------------------------- */

describe("premium promo finishes", () => {
  const expected: { title: string; finish: PromoFinishKey }[] = [
    { title: "Go Live. Grow Faster.", finish: "diamond" },
    { title: "Sell Digital Products", finish: "silver" },
    { title: "Earn with Subscriptions", finish: "gold" },
  ];

  it("assigns diamond / silver / gold to the three cards below “More products to explore”", () => {
    const cards = PROMO_CARDS.filter((card) => card.finish);
    expect(cards.map((card) => [card.title, card.finish])).toEqual(
      expected.map((entry) => [entry.title, entry.finish]),
    );
  });

  it("leaves every other promo card on its original gradient", () => {
    const wallet = PROMO_CARDS.find((card) => card.ctaUrl === "/wallet");
    expect(wallet?.finish).toBeUndefined();
    expect(wallet?.gradient).toEqual(["#E5E7EB", "#A8B0BA"]);
  });

  it.each(expected)("gives $title a layered, well-formed $finish finish", ({ finish }) => {
    const tokens = promoFinishes[finish];
    const specs = [tokens.body, tokens.facet, tokens.warmth, tokens.bloom, tokens.sheen].filter(
      (spec): spec is GradientSpec => Boolean(spec),
    );
    // body + bloom + sheen at minimum; diamond adds facet + warmth
    expect(specs.length).toBeGreaterThanOrEqual(finish === "diamond" ? 5 : 3);

    for (const spec of specs) {
      expect(spec.colors.length).toBeGreaterThanOrEqual(2);
      if (spec.locations) {
        expect(spec.locations).toHaveLength(spec.colors.length);
        for (let i = 0; i < spec.locations.length; i += 1) {
          expect(spec.locations[i]).toBeGreaterThanOrEqual(0);
          expect(spec.locations[i]).toBeLessThanOrEqual(1);
          if (i > 0) expect(spec.locations[i]).toBeGreaterThanOrEqual(spec.locations[i - 1]);
        }
      }
      const { start, end } = spec;
      expect(Math.hypot(end.x - start.x, end.y - start.y)).toBeGreaterThan(0.1);
    }
  });

  it.each(expected)("keeps $title copy readable on the painted $finish surface", ({ finish }) => {
    const tokens = promoFinishes[finish];
    for (const point of copySamples()) {
      const surface = painted(tokens, point.x, point.y);
      expect({ point, surface, ratio: contrast(tokens.titleColor, surface) }).toMatchObject({
        ratio: expect.any(Number),
      });
      expect(contrast(tokens.titleColor, surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(tokens.bodyColor, surface)).toBeGreaterThanOrEqual(4.5);
    }
    // CTA label sits on a white pill, so measure it against white.
    expect(contrast(tokens.ctaTextColor, "#ffffff")).toBeGreaterThanOrEqual(4.5);
  });

  it("renders three visually distinct materials", () => {
    const midpoints = expected.map(({ finish }) => painted(promoFinishes[finish], 0.4, 0.4));
    expect(new Set(midpoints).size).toBe(3);
    // Gold must read warm, silver neutral-cool, diamond near-colourless.
    const warm = (hex: string) => {
      const { r, b } = parseColor(hex);
      return r - b;
    };
    expect(warm(midpoints[2])).toBeGreaterThan(60); // gold
    expect(Math.abs(warm(midpoints[1]))).toBeLessThan(20); // silver
    expect(Math.abs(warm(midpoints[0]))).toBeLessThan(30); // diamond, faint warmth only
  });
});
