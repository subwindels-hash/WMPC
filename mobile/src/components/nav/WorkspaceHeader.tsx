import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, radius, spacing, typography } from "../../theme/tokens";

export interface WorkspaceSection {
  key: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  active?: boolean;
}

/**
 * Dashboard header for vendor / delivery / admin workspaces.
 *
 * The desktop sidebar becomes a horizontally scrollable section switcher here,
 * plus a sheet with the full section list — the mobile equivalent of a sidebar
 * without stealing screen height from the work itself.
 */
export function WorkspaceHeader({
  title,
  subtitle,
  sections,
  onOpenMenu,
  accent = colors.chrome[900],
  right,
}: {
  title: string;
  subtitle?: string;
  sections: WorkspaceSection[];
  onOpenMenu?: () => void;
  accent?: string;
  right?: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.wrap,
        { paddingTop: insets.top + spacing.sm, backgroundColor: accent },
      ]}
    >
      <View style={styles.topRow}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.eyebrow}>WMPC WORKSPACE</Text>
          <Text
            style={styles.title}
            numberOfLines={1}
            accessibilityRole="header"
          >
            {title}
          </Text>
          {subtitle ? (
            <Text style={styles.subtitle} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {right}
        {onOpenMenu ? (
          <Pressable
            onPress={onOpenMenu}
            accessibilityRole="button"
            accessibilityLabel="All workspace sections"
            style={styles.menuButton}
            hitSlop={6}
          >
            <Ionicons name="grid-outline" size={19} color="#ffffff" />
          </Pressable>
        ) : null}
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.sections}
        accessibilityRole="tablist"
      >
        {sections.map((section) => (
          <Pressable
            key={section.key}
            onPress={section.onPress}
            accessibilityRole="tab"
            accessibilityState={{ selected: section.active }}
            style={[styles.section, section.active && styles.sectionActive]}
          >
            <Ionicons
              name={section.icon}
              size={15}
              color={section.active ? colors.chrome[950] : "#ffffff"}
            />
            <Text
              style={[
                styles.sectionLabel,
                section.active && { color: colors.chrome[950] },
              ]}
            >
              {section.label}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

export function SectionMenuSheet({
  visible,
  onClose,
  sections,
}: {
  visible: boolean;
  onClose: () => void;
  sections: WorkspaceSection[];
}) {
  // Rendered by the screen inside a BottomSheet for full control.
  return null;
}

const styles = StyleSheet.create({
  wrap: {
    paddingBottom: spacing.sm,
    borderBottomLeftRadius: radius.xl,
    borderBottomRightRadius: radius.xl,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  eyebrow: { ...typography.micro, color: "#fce588", letterSpacing: 1.2 },
  title: { ...typography.title, color: "#ffffff", marginTop: 2 },
  subtitle: {
    ...typography.caption,
    color: "rgba(255,255,255,0.7)",
    marginTop: 1,
  },
  menuButton: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    backgroundColor: "rgba(255,255,255,0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  sections: { paddingHorizontal: spacing.lg, gap: spacing.xs },
  section: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radius.full,
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  sectionActive: { backgroundColor: "#ffffff" },
  sectionLabel: { ...typography.small, fontWeight: "700", color: "#ffffff" },
});
