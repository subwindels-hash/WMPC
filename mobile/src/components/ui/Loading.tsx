import React, { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { colors, radius, spacing, typography } from "../../theme/tokens";

const CHAMPAGNE = "#C6A15B";
const CHAMPAGNE_HIGHLIGHT = "#E2CD97";
const CHROME = "#232F3E";
const DIMENSIONS = {
  sm: { outer: 32, border: 2, fontSize: 8 },
  md: { outer: 56, border: 3, fontSize: 11 },
  lg: { outer: 88, border: 4, fontSize: 14 },
  hero: { outer: 128, border: 4, fontSize: 18 },
} as const;

type LoadingSize = keyof Omit<typeof DIMENSIONS, "hero">;

function usePrefersReducedMotion(): boolean | null {
  const [reduced, setReduced] = useState<boolean | null>(null);
  useEffect(() => {
    let active = true;
    // RN web/test implementations may return a boolean-like value rather than
    // a native Promise. Promise.resolve keeps all platforms non-blocking.
    Promise.resolve(AccessibilityInfo.isReduceMotionEnabled())
      .then((enabled) => { if (active) setReduced(enabled); })
      .catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      (enabled) => setReduced(enabled),
    );
    return () => {
      active = false;
      subscription?.remove?.();
    };
  }, []);
  return reduced;
}

export function Loading({
  label = "Loading…",
  size = "md",
  fullScreen = false,
  tagline = false,
  style,
}: {
  label?: string;
  size?: LoadingSize;
  fullScreen?: boolean;
  tagline?: boolean | string;
  style?: ViewStyle;
}) {
  const reducedMotion = usePrefersReducedMotion();
  const rotation = useRef(new Animated.Value(0)).current;
  const dimensions = fullScreen ? DIMENSIONS.hero : DIMENSIONS[size];

  useEffect(() => {
    if (reducedMotion !== false) {
      rotation.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.timing(rotation, {
        toValue: 1,
        duration: 1400,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [reducedMotion, rotation]);

  const rotate = rotation.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "360deg"],
  });
  const content = (
    <View
      style={[styles.wrap, style]}
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityState={{ busy: true }}
    >
      <View
        style={{ width: dimensions.outer, height: dimensions.outer }}
        accessible={false}
        importantForAccessibility="no"
      >
        <Animated.View
          style={[
            styles.ring,
            {
              width: dimensions.outer,
              height: dimensions.outer,
              borderRadius: dimensions.outer / 2,
              borderWidth: dimensions.border,
              transform: [{ rotate }],
            },
          ]}
        />
        <LinearGradient
          colors={["#FFFFFF", "#F8FAFC", "#F1F5F9"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[
            styles.centre,
            {
              top: dimensions.border,
              right: dimensions.border,
              bottom: dimensions.border,
              left: dimensions.border,
              borderRadius: dimensions.outer / 2,
            },
          ]}
        >
          <Text style={[styles.letters, { fontSize: dimensions.fontSize }]}>WMPC</Text>
        </LinearGradient>
      </View>
      {label ? <Text style={styles.text}>{label}</Text> : null}
      {tagline ? (
        <Text style={styles.tagline}>
          {typeof tagline === "string" ? tagline : "WINDELS Marketplace Community"}
        </Text>
      ) : null}
    </View>
  );

  return fullScreen ? (
    <LinearGradient
      colors={["#FFFFFF", "#F8FAFC", "#E5E7EB"]}
      start={{ x: 0, y: 0 }}
      end={{ x: 0, y: 1 }}
      style={styles.fullscreen}
    >
      {content}
    </LinearGradient>
  ) : content;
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
  const reducedMotion = usePrefersReducedMotion();
  const opacity = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    if (reducedMotion !== false) {
      opacity.setValue(0.75);
      return;
    }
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
  }, [opacity, reducedMotion]);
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
  fullscreen: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xxl,
  },
  wrap: {
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.md,
    padding: spacing.sm,
  },
  ring: {
    borderTopColor: CHAMPAGNE,
    borderRightColor: CHAMPAGNE_HIGHLIGHT,
    borderBottomColor: colors.silver[300],
    borderLeftColor: colors.silver[500],
    backgroundColor: "transparent",
  },
  centre: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.silver[200],
  },
  letters: {
    color: CHROME,
    fontWeight: "800",
    letterSpacing: 0.8,
  },
  text: { ...typography.body, color: colors.text.muted, textAlign: "center" },
  tagline: {
    ...typography.caption,
    color: colors.chrome[700],
    fontWeight: "600",
    letterSpacing: 0.4,
    textAlign: "center",
  },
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
