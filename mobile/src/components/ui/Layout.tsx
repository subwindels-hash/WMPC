import React, { ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  ScrollViewProps,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  colors,
  radius,
  shadows,
  spacing,
  typography,
  TOUCH_TARGET,
} from "../../theme/tokens";

/** Page container that respects safe areas and the persistent tab bar. */
export function Screen({
  children,
  style,
  background = colors.background,
  edges = true,
}: {
  children: ReactNode;
  style?: ViewStyle;
  background?: string;
  edges?: boolean;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        { flex: 1, backgroundColor: background },
        edges ? { paddingTop: insets.top } : null,
        style,
      ]}
    >
      {children}
    </View>
  );
}

interface HeaderProps {
  title?: string;
  subtitle?: string;
  /** Chrome dark variant used by the marketplace shell. */
  variant?: "light" | "chrome";
  right?: ReactNode;
  onBack?: () => void;
  large?: boolean;
  children?: ReactNode;
}

/** Screen header with a 44pt back target and optional right-side controls. */
export function AppHeader({
  title,
  subtitle,
  variant = "light",
  right,
  onBack,
  large,
  children,
}: HeaderProps) {
  const chrome = variant === "chrome";
  return (
    <View style={[styles.header, chrome && styles.headerChrome]}>
      <View style={styles.headerRow}>
        {onBack !== undefined ? (
          <Pressable
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            hitSlop={8}
            style={styles.back}
          >
            <Ionicons
              name="chevron-back"
              size={22}
              color={chrome ? "#ffffff" : colors.text.primary}
            />
          </Pressable>
        ) : null}
        <View style={{ flex: 1, minWidth: 0 }}>
          {title ? (
            <Text
              style={[
                styles.title,
                large && styles.titleLarge,
                chrome && { color: "#ffffff" },
              ]}
              numberOfLines={1}
              accessibilityRole="header"
            >
              {title}
            </Text>
          ) : null}
          {subtitle ? (
            <Text
              style={[styles.subtitle, chrome && { color: colors.chrome.text }]}
              numberOfLines={2}
            >
              {subtitle}
            </Text>
          ) : null}
        </View>
        {right ? <View style={styles.headerRight}>{right}</View> : null}
      </View>
      {children}
    </View>
  );
}

/** Simple centred modal-style header used on auth + checkout screens. */
export function ModalHeader({
  title,
  onClose,
  right,
}: {
  title: string;
  onClose?: () => void;
  right?: ReactNode;
}) {
  return (
    <View style={styles.modalHeader}>
      <Pressable
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Close"
        hitSlop={8}
        style={styles.back}
      >
        <Ionicons name="close" size={22} color={colors.text.primary} />
      </Pressable>
      <Text style={styles.modalTitle} numberOfLines={1}>
        {title}
      </Text>
      <View style={{ minWidth: TOUCH_TARGET, alignItems: "flex-end" }}>
        {right}
      </View>
    </View>
  );
}

export function IconButton({
  icon,
  onPress,
  label,
  badge,
  color = colors.text.primary,
  variant = "plain",
}: {
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  label: string;
  badge?: number;
  color?: string;
  variant?: "plain" | "chrome";
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={badge ? `${label}, ${badge} new` : label}
      hitSlop={6}
      style={({ pressed }) => [
        styles.iconButton,
        variant === "chrome" && { backgroundColor: colors.chrome[800] },
        pressed && { opacity: 0.7 },
      ]}
    >
      <Ionicons name={icon} size={21} color={color} />
      {badge && badge > 0 ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{badge > 99 ? "99+" : badge}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

export function SectionHeader({
  title,
  subtitle,
  actionLabel,
  onAction,
  style,
}: {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
  style?: ViewStyle;
}) {
  return (
    <View style={[styles.sectionHeader, style]}>
      <View style={{ flex: 1 }}>
        <Text style={styles.sectionTitle} accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? (
          <Text style={styles.sectionSubtitle}>{subtitle}</Text>
        ) : null}
      </View>
      {actionLabel && onAction ? (
        <Pressable
          onPress={onAction}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
        >
          <Text style={styles.sectionAction}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Card-style panel used for page sections (web `marketplace .panel`). */
export function Panel({
  children,
  style,
  padded = true,
}: {
  children: ReactNode;
  style?: ViewStyle;
  padded?: boolean;
}) {
  return (
    <View style={[styles.panel, padded && { padding: spacing.md }, style]}>
      {children}
    </View>
  );
}

export function ListRow({
  icon,
  title,
  subtitle,
  value,
  right,
  onPress,
  chevron = true,
  danger,
  badge,
  last,
}: {
  icon?: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle?: string;
  value?: string;
  right?: ReactNode;
  onPress?: () => void;
  chevron?: boolean;
  danger?: boolean;
  badge?: string | number;
  last?: boolean;
}) {
  const content = (
    <View style={[styles.row, !last && styles.rowBorder]}>
      {icon ? (
        <View
          style={[
            styles.rowIcon,
            danger && { backgroundColor: colors.danger[50] },
          ]}
        >
          <Ionicons
            name={icon}
            size={18}
            color={danger ? colors.danger[600] : colors.primary[700]}
          />
        </View>
      ) : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Text
            style={[styles.rowTitle, danger && { color: colors.danger[700] }]}
            numberOfLines={1}
          >
            {title}
          </Text>
          {badge !== undefined ? (
            <View style={styles.rowBadge}>
              <Text style={styles.rowBadgeText}>{badge}</Text>
            </View>
          ) : null}
        </View>
        {subtitle ? (
          <Text style={styles.rowSubtitle} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {value ? <Text style={styles.rowValue}>{value}</Text> : null}
      {right ??
        (chevron && onPress ? (
          <Ionicons
            name="chevron-forward"
            size={17}
            color={colors.text.faint}
          />
        ) : null)}
    </View>
  );
  if (!onPress) return content;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={subtitle ? `${title}. ${subtitle}` : title}
      style={({ pressed }) =>
        pressed ? { backgroundColor: colors.silver[50] } : null
      }
    >
      {content}
    </Pressable>
  );
}

export function Badge({
  label,
  tone = "neutral",
  style,
}: {
  label: string;
  tone?:
    "neutral" | "primary" | "success" | "warning" | "danger" | "info" | "dark";
  style?: ViewStyle;
}) {
  const palette: Record<string, { bg: string; fg: string }> = {
    neutral: { bg: colors.silver[100], fg: colors.text.secondary },
    primary: { bg: colors.primary[50], fg: colors.primary[800] },
    success: { bg: colors.success[50], fg: colors.success[700] },
    warning: { bg: colors.warning[50], fg: colors.warning[800] },
    danger: { bg: colors.danger[50], fg: colors.danger[700] },
    info: { bg: colors.info[50], fg: colors.info[700] },
    dark: { bg: colors.chrome[900], fg: "#ffffff" },
  };
  const tone_ = palette[tone] ?? palette.neutral;
  return (
    <View style={[styles.chip, { backgroundColor: tone_.bg }, style]}>
      <Text style={[styles.chipText, { color: tone_.fg }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

/** Pull-to-refresh scroll container used by long content screens. */
export const RefreshScrollView = React.forwardRef<
  ScrollView,
  ScrollViewProps & {
    refreshing: boolean;
    onRefresh: () => void;
    children: ReactNode;
  }
>(function RefreshScrollView(
  { children, refreshing, onRefresh, contentContainerStyle, ...rest },
  ref,
) {
  return (
    <ScrollView
      ref={ref}
      contentContainerStyle={[
        { paddingBottom: spacing.xxxl },
        contentContainerStyle,
      ]}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={colors.primary[600]}
          colors={[colors.primary[600]]}
        />
      }
      keyboardShouldPersistTaps="handled"
      {...rest}
    >
      {children}
    </ScrollView>
  );
});

export function Divider({ style }: { style?: ViewStyle }) {
  return (
    <View style={[{ height: 1, backgroundColor: colors.border }, style]} />
  );
}

export function InlineSpinner({ label }: { label?: string }) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        padding: spacing.md,
      }}
    >
      <ActivityIndicator color={colors.primary[600]} />
      {label ? (
        <Text style={{ ...typography.caption, color: colors.text.muted }}>
          {label}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
  },
  headerChrome: {
    backgroundColor: colors.chrome[900],
    borderBottomColor: colors.chrome.border,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    minHeight: TOUCH_TARGET,
  },
  back: {
    width: TOUCH_TARGET,
    height: TOUCH_TARGET,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: -spacing.md,
  },
  title: { ...typography.title, color: colors.text.primary },
  titleLarge: { ...typography.display, color: colors.text.primary },
  subtitle: { ...typography.caption, color: colors.text.muted, marginTop: 2 },
  headerRight: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface,
  },
  modalTitle: {
    ...typography.subtitle,
    color: colors.text.primary,
    flex: 1,
    textAlign: "center",
  },
  iconButton: {
    width: TOUCH_TARGET,
    height: TOUCH_TARGET,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    position: "absolute",
    top: 4,
    right: 2,
    minWidth: 17,
    height: 17,
    paddingHorizontal: 3,
    borderRadius: 9,
    backgroundColor: colors.primary[600],
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { color: "#ffffff", fontSize: 9, fontWeight: "800" },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    marginBottom: spacing.sm,
  },
  sectionTitle: { ...typography.subtitle, color: colors.text.primary },
  sectionSubtitle: {
    ...typography.caption,
    color: colors.text.muted,
    marginTop: 2,
  },
  sectionAction: {
    ...typography.caption,
    fontWeight: "800",
    color: colors.primary[700],
  },
  panel: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.card,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    minHeight: TOUCH_TARGET,
  },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: colors.silver[100] },
  rowIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    backgroundColor: colors.primary[50],
    alignItems: "center",
    justifyContent: "center",
  },
  rowTitle: {
    ...typography.body,
    fontWeight: "600",
    color: colors.text.primary,
    flexShrink: 1,
  },
  rowSubtitle: {
    ...typography.caption,
    color: colors.text.muted,
    marginTop: 2,
  },
  rowValue: {
    ...typography.caption,
    fontWeight: "700",
    color: colors.text.secondary,
  },
  rowBadge: {
    backgroundColor: colors.primary[600],
    borderRadius: radius.full,
    paddingHorizontal: 6,
    minWidth: 18,
    alignItems: "center",
  },
  rowBadgeText: { color: "#fff", fontSize: 9, fontWeight: "800" },
  chip: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.full,
    alignSelf: "flex-start",
    maxWidth: "100%",
  },
  chipText: { fontSize: 10, fontWeight: "800", letterSpacing: 0.2 },
});
