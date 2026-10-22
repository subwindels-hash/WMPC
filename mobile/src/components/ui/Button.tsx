import React from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextStyle,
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
  TOUCH_TARGET,
} from "../../theme/tokens";

export type ButtonVariant =
  "primary" | "secondary" | "ghost" | "danger" | "gold" | "chrome";
type Size = "sm" | "md" | "lg";

interface Props {
  title: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: Size;
  loading?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
  textStyle?: TextStyle;
  icon?: keyof typeof Ionicons.glyphMap;
  iconRight?: keyof typeof Ionicons.glyphMap;
  fullWidth?: boolean;
  accessibilityLabel?: string;
}

export function Button({
  title,
  onPress,
  variant = "primary",
  size = "md",
  loading,
  disabled,
  style,
  textStyle,
  icon,
  iconRight,
  fullWidth,
  accessibilityLabel,
}: Props) {
  const isDisabled = disabled || loading;
  const iconColor =
    variant === "primary" || variant === "danger" || variant === "chrome"
      ? "#ffffff"
      : variant === "gold"
        ? "#2b1f06"
        : colors.primary[700];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: isDisabled, busy: Boolean(loading) }}
      onPress={onPress}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.base,
        sizeStyles[size],
        variantStyles[variant],
        fullWidth && styles.fullWidth,
        pressed && !isDisabled && styles.pressed,
        isDisabled && styles.disabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={iconColor} />
      ) : (
        <View style={styles.content}>
          {icon ? (
            <Ionicons
              name={icon}
              size={size === "sm" ? 15 : 17}
              color={iconColor}
            />
          ) : null}
          <Text
            style={[
              styles.text,
              textColors[variant],
              size === "sm" && { fontSize: 13 },
              size === "lg" && { fontSize: 16 },
              textStyle,
            ]}
            numberOfLines={1}
          >
            {title}
          </Text>
          {iconRight ? (
            <Ionicons
              name={iconRight}
              size={size === "sm" ? 15 : 17}
              color={iconColor}
            />
          ) : null}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    minHeight: TOUCH_TARGET,
    flexDirection: "row",
  },
  content: { flexDirection: "row", alignItems: "center", gap: 7 },
  text: { ...typography.body, fontWeight: "700" },
  pressed: { opacity: 0.9, transform: [{ scale: 0.995 }] },
  disabled: { opacity: 0.45 },
  fullWidth: { alignSelf: "stretch" },
});

const sizeStyles = StyleSheet.create({
  sm: { paddingVertical: 8, paddingHorizontal: spacing.md, minHeight: 36 },
  md: { paddingVertical: 11, paddingHorizontal: spacing.lg },
  lg: { paddingVertical: 14, paddingHorizontal: spacing.xl, minHeight: 50 },
});

const variantStyles = StyleSheet.create({
  primary: { backgroundColor: colors.primary[600], ...shadows.card },
  secondary: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  ghost: { backgroundColor: "transparent" },
  danger: { backgroundColor: colors.danger[600] },
  gold: { backgroundColor: "#f7e084", borderWidth: 1, borderColor: "#d4af37" },
  chrome: { backgroundColor: colors.chrome[800] },
});

const textColors = StyleSheet.create({
  primary: { color: "#ffffff" },
  secondary: { color: colors.text.primary },
  danger: { color: "#ffffff" },
  ghost: { color: colors.primary[700] },
  gold: { color: "#2b1f06" },
  chrome: { color: "#ffffff" },
});

export default Button;
