import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { flagEmoji, countryName } from "../../lib/countryDetection";

/**
 * Small decorative country flag for an ISO 3166-1 alpha-2 code.
 *
 * React Native (iOS/Android) renders Unicode regional-indicator emoji flags
 * natively via Apple Color Emoji / Noto Color Emoji, so we don't need to
 * ship SVG assets like the web `flag-icons` bundle. Nigeria keeps a crisp
 * drawn three-stripe SVG-like View (matching the web component's treatment)
 * so the home-market flag never suffers platform emoji drift; every other
 * country uses the emoji glyph.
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

export default function CountryFlag({
  code,
  size = 12,
  style,
}: CountryFlagProps) {
  const normalized = (code || "").trim().toUpperCase();

  if (normalized === "NG") {
    const stripeWidth = Math.round(size * 1.5) / 3;
    return (
      <View
        accessible={false}
        style={[
          {
            width: Math.round(size * 1.5),
            height: size,
            flexDirection: "row",
            borderRadius: 1,
            overflow: "hidden",
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: "rgba(255,255,255,0.35)",
          },
          style,
        ]}
      >
        <View style={{ width: stripeWidth, backgroundColor: "#008751" }} />
        <View style={{ width: stripeWidth, backgroundColor: "#ffffff" }} />
        <View style={{ width: stripeWidth, backgroundColor: "#008751" }} />
      </View>
    );
  }

  if (/^[A-Z]{2}$/.test(normalized)) {
    return (
      <Text
        accessible={false}
        aria-label={countryName(normalized)}
        style={{
          fontSize: Math.round(size * 1.35),
          lineHeight: Math.round(size * 1.4),
          // Tighten vertical alignment so the glyph sits on the text baseline.
          height: Math.round(size * 1.4),
          textAlign: "center",
          includeFontPadding: false,
          textAlignVertical: "center",
        }}
      >
        {flagEmoji(normalized)}
      </Text>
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
