import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { countryName } from "../../lib/countryDetection";

/**
 * Small decorative country flag for an ISO 3166-1 alpha-2 code.
 *
 * Flags render as a crisp coloured-stripe pattern, matching the way web draws
 * Nigeria inline (no external SVG assets, no Unicode regional-indicator
 * emoji — emoji flag glyphs are not available on Windows/Linux and render as
 * the two-letter code, which makes the "flag" invisible to desktop browsers
 * and to the Expo-Web preview sandbox).
 *
 * Every country we ship in the picker has a recognisable three-stripe or
 * two-stripe colour scheme looked up from `FLAG_STRIPES`; Nigeria keeps
 * its exact green/white/green, and countries without an explicit palette
 * fall back to a blue/white/red "generic" tricolor so the slot is never
 * empty and never collapses to a letter pair.
 *
 * Size is controlled by `size` (the height of the flag in px); width is
 * always the standard 3:2 flag aspect ratio. The component is purely
 * decorative — callers are responsible for providing an accessible name
 * on whatever wraps it.
 */
export interface CountryFlagProps {
  code: string;
  /** Height in px. Width derives from the 3:2 flag aspect ratio. */
  size?: number;
  /** Optional extra style merged onto the outer wrapper. */
  style?: import("react-native").ViewStyle;
}

interface FlagPalette {
  /** Vertical stripes, left → right, 2 or 3 bands. */
  stripes: [string, string, string] | [string, string];
  /** Optional thin border colour (defaults to a subtle grey ring). */
  border?: string;
}

/**
 * Curated palette for every country the picker offers. Stripes are taken
 * from each flag's dominant vertical bands. Countries whose flag is a
 * charged/seal design (e.g. US stars & stripes, UK Union Jack, KE shield)
 * fall back to their primary national colours so the chip still reads as
 * "that country" at the 12–18px footer size, where any detail collapses
 * anyway.
 */
const FLAG_STRIPES: Record<string, FlagPalette> = {
  // Africa
  NG: { stripes: ["#008751", "#ffffff", "#008751"] }, // Nigeria (drawn tri-band, same as web)
  GH: { stripes: ["#cf0921", "#fcd116", "#006b3f"], border: "#fcd116" }, // Ghana: red / gold / green
  KE: { stripes: ["#000000", "#bb0000", "#006600"] }, // Kenya (black / red / green with thin white separators approximated)
  ZA: { stripes: ["#de3831", "#000000", "#007749"], border: "#ffb81c" },
  EG: { stripes: ["#ce1126", "#ffffff", "#000000"] }, // Egypt red/white/black
  MA: { stripes: ["#c1272d", "#ffffff", "#c1272d"] }, // Morocco (red field w/ green pentagram → red bar)
  SN: { stripes: ["#00853f", "#fdef42", "#e31b23"] }, // Senegal
  CI: { stripes: ["#f77f00", "#ffffff", "#009e60"] }, // Côte d'Ivoire
  TZ: { stripes: ["#1eb53a", "#fcd116", "#00a3dd"], border: "#000000" },
  UG: { stripes: ["#000000", "#ffd100", "#d90000"] },
  RW: { stripes: ["#00a1de", "#fad201", "#00a1de"] },
  ET: { stripes: ["#078930", "#fcd116", "#da121a"] },
  CM: { stripes: ["#007a5e", "#ce1126", "#fcd116"] },
  GA: { stripes: ["#3a75c4", "#fcd116", "#009e60"] },
  BF: { stripes: ["#ef2b2d", "#fcd116", "#009e49"] },
  BJ: { stripes: ["#fcd116", "#e8112d", "#fcd116"] },
  TG: { stripes: ["#006a4e", "#fcd116", "#d80027"] },
  NE: { stripes: ["#e05206", "#ffffff", "#0db02b"] },
  ML: { stripes: ["#14b53a", "#fcd116", "#ce1126"] },
  TD: { stripes: ["#002664", "#fcd116", "#c60c30"] },
  CG: { stripes: ["#009543", "#fcd116", "#dc241f"] },
  CF: { stripes: ["#003087", "#ffffff", "#d21034"] },

  // Middle East / Asia
  AE: { stripes: ["#00732f", "#ffffff", "#000000"], border: "#ff0000" },
  SA: { stripes: ["#006c35", "#ffffff", "#006c35"] },
  IN: { stripes: ["#ff9933", "#ffffff", "#138808"] },
  PK: { stripes: ["#01411c", "#ffffff", "#01411c"] },
  BD: { stripes: ["#006a4e", "#f42a41", "#006a4e"] },
  CN: { stripes: ["#de2910", "#ffff00", "#de2910"] },
  HK: { stripes: ["#de2910", "#ffffff", "#de2910"] },
  JP: { stripes: ["#ffffff", "#bc002d", "#ffffff"] },
  KR: { stripes: ["#ffffff", "#cd2e3a", "#0047a0"] },
  SG: { stripes: ["#ef3340", "#ffffff", "#ef3340"] },
  MY: { stripes: ["#cc0001", "#ffffff", "#010066"] },
  ID: { stripes: ["#ce1126", "#ffffff", "#ce1126"] },
  PH: { stripes: ["#0038a8", "#ffffff", "#ce1126"] },
  TH: { stripes: ["#a51931", "#f4f5f8", "#2d2a4a"] },
  VN: { stripes: ["#da251d", "#ffff00", "#da251d"] },
  TR: { stripes: ["#e30a17", "#ffffff", "#e30a17"] },
  IL: { stripes: ["#0038b8", "#ffffff", "#0038b8"] },

  // Europe
  GB: { stripes: ["#012169", "#ffffff", "#c8102e"], border: "#012169" },
  IE: { stripes: ["#009a49", "#ffffff", "#ff7900"] },
  FR: { stripes: ["#002395", "#ffffff", "#ed2939"] },
  DE: { stripes: ["#000000", "#dd0000", "#ffce00"] },
  NL: { stripes: ["#ae1c28", "#ffffff", "#21468b"] },
  BE: { stripes: ["#000000", "#fdda24", "#ef3340"] },
  ES: { stripes: ["#aa151b", "#f1bf00", "#aa151b"] },
  IT: { stripes: ["#008c45", "#f4f5f0", "#cd212a"] },
  PT: { stripes: ["#006600", "#ff0000", "#006600"] },
  CH: { stripes: ["#da291c", "#ffffff", "#da291c"] },
  AT: { stripes: ["#ed2939", "#ffffff", "#ed2939"] },
  SE: { stripes: ["#004b87", "#fecc00", "#004b87"] },
  NO: { stripes: ["#ba0c2f", "#ffffff", "#00205b"] },
  DK: { stripes: ["#c8102e", "#ffffff", "#c8102e"] },
  FI: { stripes: ["#ffffff", "#003580", "#ffffff"] },
  PL: { stripes: ["#ffffff", "#dc143c", "#ffffff"] },
  GR: { stripes: ["#0d5eaf", "#ffffff", "#0d5eaf"] },
  RU: { stripes: ["#ffffff", "#0039a6", "#d52b1e"] },
  UA: { stripes: ["#0057b7", "#ffdd00", "#0057b7"] },
  LU: { stripes: ["#ed2939", "#ffffff", "#00a1de"] },
  SK: { stripes: ["#0b4ea2", "#ee1c25", "#0b4ea2"] },
  SI: { stripes: ["#005da4", "#ffffff", "#ed1c24"] },
  EE: { stripes: ["#0072ce", "#000000", "#ffffff"] },
  LV: { stripes: ["#9e3039", "#ffffff", "#9e3039"] },
  LT: { stripes: ["#fdb913", "#006a44", "#c1272d"] },
  CY: { stripes: ["#ffffff", "#d4750a", "#ffffff"] },
  MT: { stripes: ["#ffffff", "#cf142b", "#ffffff"] },
  CZ: { stripes: ["#ffffff", "#d7141a", "#11457e"] },
  HU: { stripes: ["#cd2a3e", "#ffffff", "#477050"] },
  RO: { stripes: ["#002b7f", "#fcd116", "#ce1126"] },
  BG: { stripes: ["#00966e", "#ffffff", "#d62612"] },
  HR: { stripes: ["#ff0000", "#ffffff", "#171796"] },
  RS: { stripes: ["#c6363c", "#ffffff", "#173e88"] },

  // Americas
  US: { stripes: ["#b31942", "#ffffff", "#0a3161"], border: "#3c3b6e" },
  CA: { stripes: ["#ff0000", "#ffffff", "#ff0000"] },
  MX: { stripes: ["#006341", "#ffffff", "#ce1126"] },
  BR: { stripes: ["#009c3b", "#ffdf00", "#002776"] },
  AR: { stripes: ["#74acdf", "#ffffff", "#74acdf"] },
  CO: { stripes: ["#fcd116", "#003893", "#ce1126"] },
  CL: { stripes: ["#ffffff", "#d52b1e", "#0039a6"] },
  PE: { stripes: ["#d91023", "#ffffff", "#d91023"] },

  // Oceania
  AU: { stripes: ["#012169", "#e4002b", "#00008b"] },
  NZ: { stripes: ["#00247d", "#cc142b", "#00247d"] },
};

/**
 * Generic tricolor used when a code is known but has no curated palette.
 * A neutral blue/white/red reads as "some country" without pretending to
 * be accurate — better than a missing flag or a letter pair.
 */
const GENERIC_PALETTE: FlagPalette = { stripes: ["#3b82f6", "#ffffff", "#ef4444"] };

function paletteFor(code: string): FlagPalette {
  return FLAG_STRIPES[code] ?? GENERIC_PALETTE;
}

/**
 * Draw one stripe View for a colour. Three-stripe flags split the width
 * equally; two-stripe flags give each half.
 */
function Stripe({
  color,
  flex,
}: {
  color: string;
  flex: number;
}) {
  return <View style={{ flex, backgroundColor: color }} />;
}

export default function CountryFlag({
  code,
  size = 12,
  style,
}: CountryFlagProps) {
  const normalized = (code || "").trim().toUpperCase();

  if (/^[A-Z]{2}$/.test(normalized)) {
    const { stripes, border } = paletteFor(normalized);
    const width = Math.round(size * 1.5);
    return (
      <View
        accessible={false}
        aria-label={countryName(normalized)}
        style={[
          {
            width,
            height: size,
            flexDirection: "row",
            borderRadius: 1,
            overflow: "hidden",
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: border ?? "rgba(255,255,255,0.35)",
            backgroundColor: "#ffffff",
          },
          style,
        ]}
      >
        {stripes.length === 2 ? (
          <>
            <Stripe color={stripes[0]} flex={1} />
            <Stripe color={stripes[1]} flex={1} />
          </>
        ) : (
          <>
            <Stripe color={stripes[0]} flex={1} />
            <Stripe color={stripes[1]} flex={1} />
            <Stripe color={stripes[2]} flex={1} />
          </>
        )}
      </View>
    );
  }

  // Not a code at all — render a neutral placeholder so the slot is never empty.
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
      <Text
        style={{
          fontSize: Math.max(8, Math.round(size * 0.7)),
          color: "rgba(255,255,255,0.6)",
        }}
      >
        {normalized || "?"}
      </Text>
    </View>
  );
}
