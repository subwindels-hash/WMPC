import React from "react";
import { StyleSheet, Text, View, ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, radius, spacing, typography } from "../../theme/tokens";
import { Button } from "./Button";

export function EmptyState({
  icon = "bag-handle-outline",
  title,
  message,
  actionLabel,
  onAction,
  secondaryLabel,
  onSecondary,
  style,
  tone = "neutral",
}: {
  icon?: keyof typeof Ionicons.glyphMap;
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
  style?: ViewStyle;
  tone?: "neutral" | "error";
}) {
  return (
    <View style={[styles.wrap, style]} accessibilityRole="summary">
      <View
        style={[
          styles.iconWrap,
          tone === "error" && { backgroundColor: colors.danger[50] },
        ]}
      >
        <Ionicons
          name={icon}
          size={30}
          color={tone === "error" ? colors.danger[600] : colors.primary[600]}
        />
      </View>
      <Text style={styles.title}>{title}</Text>
      {message ? <Text style={styles.message}>{message}</Text> : null}
      {actionLabel && onAction ? (
        <Button
          title={actionLabel}
          onPress={onAction}
          style={{ marginTop: spacing.md, alignSelf: "center" }}
        />
      ) : null}
      {secondaryLabel && onSecondary ? (
        <Button
          title={secondaryLabel}
          variant="ghost"
          onPress={onSecondary}
          style={{ marginTop: spacing.xs, alignSelf: "center" }}
        />
      ) : null}
    </View>
  );
}

/** Standard error surface with retry (used by every data screen). */
export function ErrorState({
  title = "Something went wrong",
  message,
  onRetry,
}: {
  title?: string;
  message?: string;
  onRetry?: () => void;
}) {
  return (
    <EmptyState
      tone="error"
      icon="cloud-offline-outline"
      title={title}
      message={
        message ??
        "We could not reach WMPC. Check your connection and try again."
      }
      actionLabel={onRetry ? "Try again" : undefined}
      onAction={onRetry}
    />
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: "center",
    justifyContent: "center",
    padding: spacing.xxl,
    gap: spacing.sm,
  },
  iconWrap: {
    width: 64,
    height: 64,
    borderRadius: radius.full,
    backgroundColor: colors.primary[50],
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.sm,
  },
  title: {
    ...typography.subtitle,
    color: colors.text.primary,
    textAlign: "center",
  },
  message: {
    ...typography.body,
    color: colors.text.muted,
    textAlign: "center",
    maxWidth: 320,
    lineHeight: 20,
  },
});
