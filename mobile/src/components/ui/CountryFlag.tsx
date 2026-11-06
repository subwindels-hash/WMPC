import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { countryName } from "../../lib/countryDetection";

/**
 * Small decorative country flag for an ISO 3166-1 alpha-2 code.
 *
 * Renders flags as coloured stripes (and an optional canton) rather than
 * Unicode emoji: emoji flag glyphs don't render on Windows/Linux (the
 * regional-indicator pairs fall back to two-letter text, so the flag
 * appears blank), and we don't want to ship SVG assets for 50+ countries.
 *
 * Every flag is drawn at its official 3:2 aspect ratio with horizontal
 * stripes being the default (the majority of national flags are horizontal
 * tribands). Vertical-strip flags opt in via `vertical: true`, and flags
 * with a canton (United States, Taiwan, Chile, Greece, …) add a box in
 * the upper-left. At the 12–18px footer size any charge (stars, emblems,
 * maps) collapses to a coloured blob, so we intentionally approximate
 * those flags with their dominant colours rather than drawing illegible
 * detail.
 *
 * Size is controlled by `size` (the height of the flag in px). The
 * component is purely decorative — callers are responsible for
 * providing an accessible name on whatever wraps it.
 */
export interface CountryFlagProps {
  code: string;
  /** Height in px. Width derives from the 3:2 flag aspect ratio. */
  size?: number;
  /** Optional extra style merged onto the outer wrapper. */
  style?: import("react-native").ViewStyle;
}

type StripeDirection = "horizontal" | "vertical";

interface Canton {
  /** Fraction of total flag width occupied by the canton (0–1). */
  widthFrac: number;
  /** Fraction of total flag height occupied by the canton (0–1). */
  heightFrac: number;
  /** Canton fill colour. */
  color: string;
}

interface FlagPalette {
  /** Ordered stripes; colours from top→bottom (horizontal) or left→right (vertical). */
  stripes: string[];
  /** Orientation of the stripes. Defaults to horizontal — that's how most flags fly. */
  direction?: StripeDirection;
  /** Background colour used behind the stripes if the pattern needs it. */
  background?: string;
  /** Optional canton (upper-left box, e.g. the US "union" of stars). */
  canton?: Canton;
  /** Thin border / ring colour. */
  border?: string;
}

/**
 * Curated palette for every country the picker offers. Each palette uses
 * the flag's dominant band colours and correct orientation. Charged
 * designs (seals, maps, crests) are dropped — at footer sizes they
 * collapse to blobs anyway; the stripes + canton are what identify a
 * flag at a glance.
 */
const FLAG_STRIPES: Record<string, FlagPalette> = {
  // ---- Africa ----
  // Nigeria: vertical green/white/green (one of the few vertical African tricolours).
  NG: {
    stripes: ["#008751", "#ffffff", "#008751"],
    direction: "vertical",
  },
  // Ghana: horizontal red/gold/green (black star dropped at this size).
  GH: { stripes: ["#cf0921", "#fcd116", "#006b3f"], border: "#fcd116" },
  // Kenya: horizontal black/red/green with white fimbriations approximated.
  KE: { stripes: ["#000000", "#ffffff", "#bb0000", "#ffffff", "#006600"] },
  // South Africa: simplified to its dominant horizontal bands.
  ZA: { stripes: ["#de3831", "#007749", "#000000", "#ffb81c", "#007749", "#002395"] },
  // Egypt: horizontal red/white/black (Eagle of Saladin dropped).
  EG: { stripes: ["#ce1126", "#ffffff", "#000000"] },
  // Morocco: red field w/ green pentagram — solid red with green band dropped.
  MA: { stripes: ["#c1272d"], background: "#c1272d" },
  // Senegal: vertical green/yellow/red (star dropped).
  SN: {
    stripes: ["#00853f", "#fdef42", "#e31b23"],
    direction: "vertical",
  },
  // Côte d'Ivoire: vertical orange/white/green.
  CI: {
    stripes: ["#f77f00", "#ffffff", "#009e60"],
    direction: "vertical",
  },
  // Tanzania: green top-left / blue bottom-right / black diagonal-edged bands approximated to horizontal.
  TZ: { stripes: ["#1eb53a", "#fcd116", "#000000", "#00a3dd"] },
  // Uganda: horizontal black/yellow/red (grey crowned crane dropped).
  UG: { stripes: ["#000000", "#ffd100", "#d90000"] },
  // Rwanda: horizontal blue/yellow/green (sun dropped).
  RW: { stripes: ["#00a1de", "#fad201", "#00a155"] },
  // Ethiopia: horizontal green/yellow/red (star/emblem dropped).
  ET: { stripes: ["#078930", "#fcd116", "#da121a"] },
  // Cameroon: vertical green/red/yellow (star dropped).
  CM: {
    stripes: ["#007a5e", "#ce1126", "#fcd116"],
    direction: "vertical",
  },
  // Gabon: horizontal green/yellow/blue.
  GA: { stripes: ["#009e60", "#fcd116", "#3a75c4"] },
  // Burkina Faso: horizontal red/green (yellow star dropped) — two equal bands.
  BF: { stripes: ["#ef2b2d", "#009e49"] },
  // Benin: vertical green at hoist, horizontal yellow/red in fly. Approximated as vertical.
  BJ: {
    stripes: ["#008751", "#fcd116", "#e8112d"],
    direction: "vertical",
  },
  // Togo: horizontal green/yellow/red with white star — approximated.
  TG: { stripes: ["#d80027", "#fcd116", "#006a4e"] },
  // Niger: horizontal orange/white/green with orange circle — approximated.
  NE: { stripes: ["#e05206", "#ffffff", "#0db02b"] },
  // Mali: vertical green/yellow/red.
  ML: {
    stripes: ["#14b53a", "#fcd116", "#ce1126"],
    direction: "vertical",
  },
  // Chad: vertical blue/yellow/red.
  TD: {
    stripes: ["#002664", "#fcd116", "#c60c30"],
    direction: "vertical",
  },
  // Congo-Brazzaville: diagonal yellow/green/red — approximated as horizontal.
  CG: { stripes: ["#009543", "#fcd116", "#dc241f"] },
  // Central African Republic: horizontal blue/white/green/yellow/red with vertical red bar — approximated.
  CF: { stripes: ["#003087", "#ffffff", "#d21034"] },

  // ---- Middle East / Asia ----
  // UAE: vertical red band at hoist, horizontal green/white/black — approximated.
  AE: { stripes: ["#00732f", "#ffffff", "#000000"], border: "#ff0000" },
  // Saudi Arabia: green field w/ white shahada & sword — solid green.
  SA: { stripes: ["#006c35"], background: "#006c35" },
  // India: horizontal saffron/white/green (Ashoka Chakra dropped).
  IN: { stripes: ["#ff9933", "#ffffff", "#138808"] },
  // Pakistan: green field with white vertical band at hoist, crescent dropped.
  PK: { stripes: ["#ffffff", "#01411c", "#01411c"], direction: "vertical" },
  // Bangladesh: green field with red circle — solid green.
  BD: { stripes: ["#006a4e"], background: "#006a4e" },
  // China: red field with yellow stars — solid red.
  CN: { stripes: ["#de2910"], background: "#de2910" },
  // Hong Kong: red field w/ white bauhinia — solid red.
  HK: { stripes: ["#de2910"], background: "#de2910" },
  // Japan: white field with red disc — white background w/ a red "canton" sized for the disc would be overkill; approximated with two horizontal stripes.
  JP: { stripes: ["#ffffff", "#bc002d", "#ffffff"] },
  // South Korea: white field with taegeuk — approximated as white/blue/red.
  KR: { stripes: ["#ffffff", "#0047a0", "#cd2e3a"] },
  // Singapore: horizontal red/white.
  SG: { stripes: ["#ef3340", "#ffffff"] },
  // Malaysia: alternating red/white horizontal stripes with blue canton (14 stripes simplified to 8 for size).
  MY: {
    stripes: ["#cc0001", "#ffffff", "#cc0001", "#ffffff", "#cc0001", "#ffffff", "#cc0001", "#ffffff"],
    canton: { widthFrac: 0.35, heightFrac: 0.5, color: "#010066" },
  },
  // Indonesia: horizontal red/white.
  ID: { stripes: ["#ce1126", "#ffffff"] },
  // Philippines: horizontal blue/white/red with white triangle at hoist — approximated.
  PH: { stripes: ["#0038a8", "#ffffff", "#ce1126"] },
  // Thailand: horizontal red/white/blue/white/red.
  TH: { stripes: ["#a51931", "#f4f5f8", "#2d2a4a", "#f4f5f8", "#a51931"] },
  // Vietnam: red field with yellow star — solid red.
  VN: { stripes: ["#da251d"], background: "#da251d" },
  // Turkey: red field with white crescent & star — solid red.
  TR: { stripes: ["#e30a17"], background: "#e30a17" },
  // Israel: white field between two horizontal blue stripes (Star of David dropped).
  IL: { stripes: ["#0038b8", "#ffffff", "#0038b8"] },

  // ---- Europe ----
  // United Kingdom (Union Jack): approximated with blue field + red/white cross stripes.
  GB: { stripes: ["#012169"], background: "#012169", border: "#012169" },
  // Ireland: vertical green/white/orange.
  IE: {
    stripes: ["#009a49", "#ffffff", "#ff7900"],
    direction: "vertical",
  },
  // France: vertical blue/white/red (the canonical vertical tricolour).
  FR: {
    stripes: ["#002395", "#ffffff", "#ed2939"],
    direction: "vertical",
  },
  // Germany: horizontal black/red/gold.
  DE: { stripes: ["#000000", "#dd0000", "#ffce00"] },
  // Netherlands: horizontal red/white/blue.
  NL: { stripes: ["#ae1c28", "#ffffff", "#21468b"] },
  // Belgium: vertical black/yellow/red.
  BE: {
    stripes: ["#000000", "#fdda24", "#ef3340"],
    direction: "vertical",
  },
  // Spain: horizontal red/yellow/red (coat of arms dropped).
  ES: { stripes: ["#aa151b", "#f1bf00", "#aa151b"] },
  // Italy: vertical green/white/red.
  IT: {
    stripes: ["#008c45", "#f4f5f0", "#cd212a"],
    direction: "vertical",
  },
  // Portugal: vertical green/red (armillary dropped).
  PT: {
    stripes: ["#006600", "#ff0000"],
    direction: "vertical",
  },
  // Switzerland: red square flag, white cross — solid red.
  CH: { stripes: ["#da291c"], background: "#da291c" },
  // Austria: horizontal red/white/red.
  AT: { stripes: ["#ed2939", "#ffffff", "#ed2939"] },
  // Sweden: blue field w/ yellow Nordic cross — solid blue with yellow stripe hint.
  SE: { stripes: ["#004b87"], background: "#004b87" },
  // Norway: red field w/ blue/white Nordic cross.
  NO: { stripes: ["#ba0c2f"], background: "#ba0c2f" },
  // Denmark: red field w/ white Nordic cross.
  DK: { stripes: ["#c8102e"], background: "#c8102e" },
  // Finland: white field w/ blue Nordic cross.
  FI: { stripes: ["#ffffff"], background: "#ffffff" },
  // Poland: horizontal white/red.
  PL: { stripes: ["#ffffff", "#dc143c"] },
  // Greece: horizontal blue/white stripes with white cross on blue canton.
  GR: {
    stripes: ["#0d5eaf", "#ffffff", "#0d5eaf", "#ffffff", "#0d5eaf"],
    canton: { widthFrac: 0.4, heightFrac: 0.4, color: "#0d5eaf" },
  },
  // Russia: horizontal white/blue/red.
  RU: { stripes: ["#ffffff", "#0039a6", "#d52b1e"] },
  // Ukraine: horizontal blue/yellow.
  UA: { stripes: ["#0057b7", "#ffdd00"] },
  // Luxembourg: horizontal red/white/light blue.
  LU: { stripes: ["#ed2939", "#ffffff", "#00a1de"] },
  // Slovakia: horizontal white/blue/red (coat of arms dropped).
  SK: { stripes: ["#ffffff", "#0b4ea2", "#ee1c25"] },
  // Slovenia: horizontal white/blue/red (coat of arms dropped).
  SI: { stripes: ["#ffffff", "#005da4", "#ed1c24"] },
  // Estonia: horizontal blue/black/white.
  EE: { stripes: ["#0072ce", "#000000", "#ffffff"] },
  // Latvia: horizontal maroon/white/maroon.
  LV: { stripes: ["#9e3039", "#ffffff", "#9e3039"] },
  // Lithuania: horizontal yellow/green/red.
  LT: { stripes: ["#fdb913", "#006a44", "#c1272d"] },
  // Cyprus: white field with olive branches & map — approximated white.
  CY: { stripes: ["#ffffff"], background: "#ffffff" },
  // Malta: horizontal white/red (George Cross dropped).
  MT: { stripes: ["#ffffff", "#cf142b"] },
  // Czech Republic: horizontal white/red with blue triangle at hoist — approximated.
  CZ: { stripes: ["#ffffff", "#d7141a"], border: "#11457e" },
  // Hungary: horizontal red/white/green.
  HU: { stripes: ["#cd2a3e", "#ffffff", "#477050"] },
  // Romania: vertical blue/yellow/red.
  RO: {
    stripes: ["#002b7f", "#fcd116", "#ce1126"],
    direction: "vertical",
  },
  // Bulgaria: horizontal white/green/red.
  BG: { stripes: ["#ffffff", "#00966e", "#d62612"] },
  // Croatia: horizontal red/white/blue with checkerboard — simplified.
  HR: { stripes: ["#ff0000", "#ffffff", "#171796"] },
  // Serbia: horizontal red/blue/white with coat of arms — simplified.
  RS: { stripes: ["#c6363c", "#173e88", "#ffffff"] },

  // ---- Americas ----
  // United States: horizontal red/white stripes with a blue canton in the upper-left.
  US: {
    stripes: [
      "#b31942", "#ffffff", "#b31942", "#ffffff", "#b31942", "#ffffff",
      "#b31942",
    ],
    canton: { widthFrac: 0.4, heightFrac: 7 / 13, color: "#0a3161" },
    border: "#3c3b6e",
  },
  // Canada: vertical red/white/red with maple leaf in the middle stripe.
  CA: {
    stripes: ["#ff0000", "#ffffff", "#ff0000"],
    direction: "vertical",
  },
  // Mexico: vertical green/white/red (eagle dropped).
  MX: {
    stripes: ["#006341", "#ffffff", "#ce1126"],
    direction: "vertical",
  },
  // Brazil: green field with yellow diamond & blue globe — approximated as green.
  BR: { stripes: ["#009c3b"], background: "#009c3b" },
  // Argentina: horizontal light blue/white/light blue (Sun of May dropped).
  AR: { stripes: ["#74acdf", "#ffffff", "#74acdf"] },
  // Colombia: horizontal yellow/blue/red (yellow half-height).
  CO: { stripes: ["#fcd116", "#003893", "#ce1126"] },
  // Chile: horizontal white/red with blue canton.
  CL: {
    stripes: ["#ffffff", "#d52b1e"],
    canton: { widthFrac: 0.33, heightFrac: 0.5, color: "#0039a6" },
  },
  // Peru: vertical red/white/red (coat of arms dropped).
  PE: {
    stripes: ["#d91023", "#ffffff", "#d91023"],
    direction: "vertical",
  },

  // ---- Oceania ----
  // Australia: blue field w/ Union Jack + Commonwealth Star — solid blue.
  AU: { stripes: ["#012169"], background: "#012169" },
  // New Zealand: blue field w/ Union Jack + stars — solid blue.
  NZ: { stripes: ["#00247d"], background: "#00247d" },
};

/**
 * Generic tricolour used when a code is known but has no curated palette.
 */
const GENERIC_PALETTE: FlagPalette = { stripes: ["#3b82f6", "#ffffff", "#ef4444"] };

function paletteFor(code: string): FlagPalette {
  return FLAG_STRIPES[code] ?? GENERIC_PALETTE;
}

function Stripes({
  stripes,
  direction,
  width,
  height,
}: {
  stripes: string[];
  direction: StripeDirection;
  width: number;
  height: number;
}) {
  if (stripes.length === 0) return null;
  if (stripes.length === 1) {
    return <View style={{ width, height, backgroundColor: stripes[0] }} />;
  }
  if (direction === "vertical") {
    return (
      <View style={{ width, height, flexDirection: "row" }}>
        {stripes.map((color, i) => (
          <View
            key={`v-${i}`}
            style={{ flex: 1, height, backgroundColor: color }}
          />
        ))}
      </View>
    );
  }
  return (
    <View style={{ width, height, flexDirection: "column" }}>
      {stripes.map((color, i) => (
        <View
          key={`h-${i}`}
          style={{ flex: 1, width, backgroundColor: color }}
        />
      ))}
    </View>
  );
}

export default function CountryFlag({
  code,
  size = 12,
  style,
}: CountryFlagProps) {
  const normalized = (code || "").trim().toUpperCase();

  if (/^[A-Z]{2}$/.test(normalized)) {
    const {
      stripes,
      direction = "horizontal",
      canton,
      background,
      border,
    } = paletteFor(normalized);
    const width = Math.round(size * 1.5);
    const height = size;

    // Solid-field flags have a single stripe/background (e.g. JP with disc,
    // CN with stars, TR with crescent). We still render a small coloured
    // rectangle rather than trying to draw the charge.
    const solid = stripes.length <= 1;

    return (
      <View
        accessible={false}
        aria-label={countryName(normalized)}
        style={[
          {
            width,
            height,
            borderRadius: 1,
            overflow: "hidden",
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: border ?? "rgba(0,0,0,0.18)",
            backgroundColor: background ?? "#ffffff",
          },
          style,
        ]}
      >
        {solid ? (
          <View
            style={{
              width,
              height,
              backgroundColor: stripes[0] ?? background ?? "#cccccc",
            }}
          />
        ) : (
          <Stripes
            stripes={stripes}
            direction={direction}
            width={width}
            height={height}
          />
        )}
        {canton ? (
          <View
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: Math.round(width * canton.widthFrac),
              height: Math.round(height * canton.heightFrac),
              backgroundColor: canton.color,
            }}
          />
        ) : null}
      </View>
    );
  }

  // Not a code at all — neutral placeholder so the slot is never empty.
  return (
    <View
      accessible={false}
      style={[
        {
          width: Math.round(size * 1.5),
          height: size,
          borderRadius: 1,
          backgroundColor: "rgba(255,255,255,0.12)",
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: "rgba(255,255,255,0.25)",
          alignItems: "center",
          justifyContent: "center",
        },
        style,
      ]}
    >
      <Text style={{ color: "#ffffff", fontSize: Math.max(8, size - 2) }}>🌐</Text>
    </View>
  );
}
