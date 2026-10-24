import { Image } from "expo-image";
import React from "react";
import { Pressable, StyleSheet, View, ViewStyle } from "react-native";
import { colors, radius } from "../../theme/tokens";

/**
 * Official WINDELS Marketplace Community lockup — the same artwork the web
 * header renders (`frontend/public/brand/windels-logo.png`).
 *
 * Pass `onPress` to make the logo a real control (home/wordmark link). Without
 * it the logo stays a plain image, so decorative uses are unaffected.
 */
export function BrandLockup({
  height = 30,
  style,
  rounded = false,
  onPress,
  accessibilityLabel = "WINDELS Marketplace Community — go to the WMPC homepage",
}: {
  height?: number;
  style?: ViewStyle;
  rounded?: boolean;
  /** When supplied the logo becomes a tappable "go to homepage" link. */
  onPress?: () => void;
  accessibilityLabel?: string;
}) {
  const artwork = (
    <View style={[styles.wrap, rounded && styles.rounded, style]}>
      <Image
        source={require("../../../assets/brand-logo.png")}
        style={{ height, width: height * (1200 / 281) }}
        contentFit="contain"
        accessible={false}
      />
    </View>
  );

  if (!onPress) {
    return (
      <View accessible accessibilityRole="image" accessibilityLabel="WINDELS Marketplace Community">
        {artwork}
      </View>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={accessibilityLabel}
      hitSlop={8}
      style={({ pressed }) => [pressed && styles.pressed]}
    >
      {artwork}
    </Pressable>
  );
}

export function BrandMark({
  size = 34,
  style,
}: {
  size?: number;
  style?: ViewStyle;
}) {
  return (
    <View
      style={[
        styles.mark,
        { width: size, height: size, borderRadius: size / 2 },
        style,
      ]}
    >
      <Image
        source={require("../../../assets/notification-icon.png")}
        style={{ width: size * 0.55, height: size * 0.55 }}
        contentFit="contain"
        accessibilityLabel="WMPC"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: "flex-start" },
  /** Press feedback only — no transition, so reduced-motion users see none. */
  pressed: { opacity: 0.85 },
  rounded: {
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    overflow: "hidden",
    padding: 2,
  },
  mark: {
    backgroundColor: colors.primary[500],
    alignItems: "center",
    justifyContent: "center",
  },
});
