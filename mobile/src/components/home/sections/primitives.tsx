import React, { ReactNode } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  colors,
  radius,
  shadows,
  spacing,
  typography,
} from "../../../theme/tokens";

/**
 * Shared building blocks for the marketplace home sections.
 *
 * The web storefront renders every homepage row inside the same white card
 * (`rounded-xl border border-slate-200 bg-white p-3 shadow-sm`) with a bold
 * 14px heading and a small orange action link. These primitives give the app
 * exactly that frame so the two storefronts read as one product.
 */

export function HomeCard({
  children,
  style,
  padded = true,
  accessibilityLabel,
}: {
  children: ReactNode;
  style?: ViewStyle;
  padded?: boolean;
  accessibilityLabel?: string;
}) {
  return (
    <View
      style={[styles.card, padded && styles.cardPadded, style]}
      accessibilityLabel={accessibilityLabel}
    >
      {children}
    </View>
  );
}

/**
 * Two cards side by side at equal widths.
 *
 * Used for the tablet/desktop pair that would otherwise stack: each child gets
 * `flexBasis: 0` so the two share the row evenly, `minWidth: 0` so a card with
 * long content shrinks instead of pushing the row wider than its parent, and
 * `alignItems: "stretch"` so both cards end up the same height.
 */
export function SideBySide({
  children,
  gap = spacing.md,
}: {
  children: ReactNode;
  gap?: number;
}) {
  const columns = React.Children.toArray(children).filter(Boolean);
  return (
    <View style={[styles.sideBySide, { gap }]}>
      {columns.map((column, index) => (
        <View key={index} style={styles.sideBySideColumn}>
          {column}
        </View>
      ))}
    </View>
  );
}

export function CardHeader({
  title,
  subtitle,
  actionLabel,
  onAction,
  right,
  icon,
}: {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
  right?: ReactNode;
  icon?: keyof typeof Ionicons.glyphMap;
}) {
  return (
    <View style={styles.header}>
      <View style={styles.headerText}>
        <View style={styles.titleRow}>
          {icon ? (
            <Ionicons
              name={icon}
              size={15}
              color={colors.primary[700]}
              style={{ marginRight: 4 }}
            />
          ) : null}
          <Text style={styles.title} accessibilityRole="header">
            {title}
          </Text>
        </View>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      {right ??
        (actionLabel && onAction ? (
          <Pressable
            onPress={onAction}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={actionLabel}
          >
            <Text style={styles.action}>{actionLabel}</Text>
          </Pressable>
        ) : null)}
    </View>
  );
}

/** Round pill used for the catalog selections and other filters. */
export function Pill({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      style={[styles.pill, selected && styles.pillSelected]}
    >
      <Text style={[styles.pillText, selected && styles.pillTextSelected]}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Amber star rating row ("★★★★★ 4.8 (120)") used across product cards. */
export function RatingStars({
  rating,
  count,
  size = 10,
}: {
  rating: number;
  count?: number | null;
  size?: number;
}) {
  const rounded = Math.round(rating);
  return (
    <View style={styles.ratingRow}>
      <Text style={[styles.stars, { fontSize: size }]} accessibilityElementsHidden>
        {"★".repeat(Math.max(0, Math.min(5, rounded)))}
        <Text style={styles.starsMuted}>
          {"★".repeat(Math.max(0, 5 - Math.min(5, rounded)))}
        </Text>
      </Text>
      <Text style={styles.ratingValue}>
        {rating > 0 ? rating.toFixed(1) : "New"}
      </Text>
      {count ? <Text style={styles.ratingCount}>({count})</Text> : null}
    </View>
  );
}

export function EmptyNote({ text }: { text: string }) {
  return (
    <View style={styles.empty}>
      <Text style={styles.emptyText}>{text}</Text>
    </View>
  );
}

/** Horizontal rail with the same gutters as the web rows. */
export function Rail({
  children,
  gap = spacing.sm,
  accessibilityLabel,
  contentStyle,
}: {
  children: ReactNode;
  gap?: number;
  accessibilityLabel?: string;
  contentStyle?: ViewStyle;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityLabel={accessibilityLabel}
      contentContainerStyle={[{ gap, paddingBottom: 2 }, contentStyle]}
    >
      {children}
    </ScrollView>
  );
}

/** Small "scroll" affordance shown next to a heading on wide screens. */
export function RailHint({ text = "Swipe" }: { text?: string }) {
  return (
    <View style={styles.hint}>
      <Text style={styles.hintText}>{text}</Text>
      <Ionicons name="chevron-forward" size={11} color={colors.text.faint} />
    </View>
  );
}

export const sectionsStyles = StyleSheet.create({
  stack: { gap: spacing.md, paddingHorizontal: spacing.md },
});

const styles = StyleSheet.create({
  /** Equal-width columns, stretched to one height. */
  sideBySide: {
    flexDirection: "row",
    alignItems: "stretch",
    width: "100%",
    minWidth: 0,
  },
  sideBySideColumn: { flexBasis: 0, flexGrow: 1, flexShrink: 1, minWidth: 0 },

  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
    ...shadows.card,
  },
  cardPadded: { padding: spacing.md },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: spacing.sm,
    marginBottom: spacing.sm + 2,
  },
  headerText: { flex: 1, minWidth: 0 },
  titleRow: { flexDirection: "row", alignItems: "center" },
  title: { ...typography.bodyStrong, fontWeight: "800", color: colors.text.primary },
  subtitle: { ...typography.small, color: colors.text.muted, marginTop: 2 },
  action: { ...typography.small, fontWeight: "800", color: colors.primary[700] },
  pill: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  pillSelected: {
    backgroundColor: colors.primary[700],
    borderColor: colors.primary[700],
  },
  pillText: { ...typography.small, fontWeight: "700", color: colors.text.secondary },
  pillTextSelected: { color: "#ffffff" },
  ratingRow: { flexDirection: "row", alignItems: "center", gap: 3, marginTop: 3 },
  stars: { color: colors.accent[500], letterSpacing: 0.5 },
  starsMuted: { color: colors.silver[300] },
  ratingValue: { ...typography.small, fontWeight: "700", color: colors.text.secondary },
  ratingCount: { ...typography.small, color: colors.text.faint },
  empty: {
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceMuted,
    alignItems: "center",
  },
  emptyText: { ...typography.small, color: colors.text.muted, textAlign: "center" },
  hint: { flexDirection: "row", alignItems: "center", gap: 1 },
  hintText: { ...typography.micro, color: colors.text.faint, fontWeight: "600" },
});
