import React, { useEffect, useRef } from "react";
import {
  ActivityIndicator,
  Animated,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from "react-native";
import { colors, radius, spacing, typography } from "../../theme/tokens";

export function Loading({ label = "Loading…" }: { label?: string }) {
  return (
    <View
      style={styles.wrap}
      accessibilityRole="progressbar"
      accessibilityLabel={label}
    >
      <ActivityIndicator size="large" color={colors.primary[600]} />
      <Text style={styles.text}>{label}</Text>
    </View>
  );
}

/** Shimmering placeholder block (web skeletons use the same rhythm). */
export function Skeleton({
  height = 16,
  width = "100%",
  style,
}: {
  height?: number;
  width?: number | `${number}%`;
  style?: ViewStyle;
}) {
  const opacity = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 700,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.5,
          duration: 700,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);
  return (
    <Animated.View
      style={[styles.skeleton, { height, width, opacity }, style]}
    />
  );
}

export function ProductSkeletonRow({ count = 3 }: { count?: number }) {
  return (
    <View style={styles.row}>
      {Array.from({ length: count }).map((_, index) => (
        <View key={index} style={styles.cardSkeleton}>
          <Skeleton height={140} style={{ borderRadius: 0 }} />
          <View style={{ padding: spacing.sm, gap: 6 }}>
            <Skeleton height={11} />
            <Skeleton height={11} width="70%" />
            <Skeleton height={14} width="45%" />
          </View>
        </View>
      ))}
    </View>
  );
}

export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <View style={{ padding: spacing.lg, gap: spacing.sm }}>
      {Array.from({ length: rows }).map((_, index) => (
        <View key={index} style={styles.listRow}>
          <Skeleton
            height={44}
            width={44}
            style={{ borderRadius: radius.md }}
          />
          <View style={{ flex: 1, gap: 6 }}>
            <Skeleton height={12} width="60%" />
            <Skeleton height={10} width="85%" />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.md,
    padding: spacing.xxl,
  },
  text: { ...typography.body, color: colors.text.muted },
  skeleton: { backgroundColor: colors.silver[200], borderRadius: radius.sm },
  row: { flexDirection: "row", gap: spacing.md },
  cardSkeleton: {
    width: 150,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    overflow: "hidden",
    backgroundColor: colors.surface,
  },
  listRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
});
