import React, { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View, ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  colors,
  radius,
  shadows,
  spacing,
  typography,
} from "../../theme/tokens";

interface CardProps {
  children: ReactNode;
  style?: ViewStyle;
  /** Optional panel heading, matching web `Card title subtitle`. */
  title?: string;
  subtitle?: string;
  action?: { label: string; onPress: () => void };
  padded?: boolean;
}

export function Card({
  children,
  style,
  title,
  subtitle,
  action,
  padded = true,
}: CardProps) {
  return (
    <View style={[styles.card, style]}>
      {title || subtitle || action ? (
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            {title ? <Text style={styles.title}>{title}</Text> : null}
            {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
          </View>
          {action ? (
            <Pressable
              onPress={action.onPress}
              accessibilityRole="button"
              hitSlop={8}
            >
              <Text style={styles.action}>{action.label}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      <View style={padded ? styles.body : undefined}>{children}</View>
    </View>
  );
}

interface TileProps {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value?: string;
  hint?: string;
  onPress?: () => void;
  tone?: "default" | "primary" | "success" | "warning" | "danger";
  style?: ViewStyle;
}

const tileTones = {
  default: { background: colors.silver[50], icon: colors.text.secondary },
  primary: { background: colors.primary[50], icon: colors.primary[700] },
  success: { background: colors.success[50], icon: colors.success[700] },
  warning: { background: colors.warning[50], icon: colors.warning[700] },
  danger: { background: colors.danger[50], icon: colors.danger[600] },
};

/** Compact statistic tile used across every dashboard. */
export function StatTile({
  icon,
  label,
  value,
  hint,
  onPress,
  tone = "default",
  style,
}: TileProps) {
  const palette = tileTones[tone];
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : "text"}
      accessibilityLabel={`${label}${value ? `: ${value}` : ""}`}
      style={({ pressed }) => [
        styles.tile,
        style,
        pressed && onPress ? { opacity: 0.85 } : null,
      ]}
    >
      <View style={[styles.tileIcon, { backgroundColor: palette.background }]}>
        <Ionicons name={icon} size={18} color={palette.icon} />
      </View>
      <Text style={styles.tileLabel} numberOfLines={1}>
        {label}
      </Text>
      {value !== undefined ? (
        <Text style={styles.tileValue} numberOfLines={1}>
          {value}
        </Text>
      ) : null}
      {hint ? (
        <Text style={styles.tileHint} numberOfLines={2}>
          {hint}
        </Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
    ...shadows.card,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  title: { ...typography.subtitle, color: colors.text.primary },
  subtitle: { ...typography.caption, color: colors.text.muted, marginTop: 2 },
  action: {
    ...typography.caption,
    fontWeight: "800",
    color: colors.primary[700],
  },
  body: { padding: spacing.lg },
  tile: {
    flex: 1,
    minWidth: 132,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: 4,
    ...shadows.card,
  },
  tileIcon: {
    width: 34,
    height: 34,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  tileLabel: {
    ...typography.small,
    color: colors.text.muted,
    fontWeight: "600",
  },
  tileValue: { ...typography.title, color: colors.text.primary },
  tileHint: { ...typography.small, color: colors.text.faint },
});
