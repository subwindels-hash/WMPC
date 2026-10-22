import React from "react";
import { Image, StyleSheet, View, ViewStyle } from "react-native";
import { colors, radius } from "../../theme/tokens";

/**
 * Official WINDELS Marketplace Community lockup — the same artwork the web
 * header renders (`frontend/public/brand/windels-logo.png`).
 */
export function BrandLockup({
  height = 30,
  style,
  rounded = false,
}: {
  height?: number;
  style?: ViewStyle;
  rounded?: boolean;
}) {
  return (
    <View style={[styles.wrap, rounded && styles.rounded, style]}>
      <Image
        source={require("../../../assets/brand-logo.png")}
        style={{ height, width: height * (1200 / 281) }}
        resizeMode="contain"
        accessibilityLabel="WINDELS Marketplace Community"
      />
    </View>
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
        resizeMode="contain"
        accessibilityLabel="WMPC"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: "flex-start" },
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
