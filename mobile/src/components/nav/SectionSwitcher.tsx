import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  colors,
  radius,
  shadows,
  spacing,
  typography,
} from "../../theme/tokens";
import { BottomSheet } from "../ui/Sheet";
import { BrandLockup } from "../brand/BrandLockup";
import type { WorkspaceSection } from "./WorkspaceHeader";

/** Full section list as a sheet (mobile replacement for the desktop sidebar). */
export function SectionSwitcher({
  visible,
  onClose,
  sections,
  title = "Workspace sections",
}: {
  visible: boolean;
  onClose: () => void;
  sections: WorkspaceSection[];
  title?: string;
}) {
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={title}
      logo={<BrandLockup height={24} />}
      maxHeight="80%"
    >
      <View style={styles.grid}>
        {sections.map((section) => (
          <Pressable
            key={section.key}
            onPress={() => {
              onClose();
              section.onPress();
            }}
            accessibilityRole="button"
            accessibilityLabel={section.label}
            style={({ pressed }) => [
              styles.tile,
              section.active && styles.tileActive,
              pressed && { opacity: 0.85 },
            ]}
          >
            <View
              style={[
                styles.icon,
                section.active && { backgroundColor: colors.primary[600] },
              ]}
            >
              <Ionicons
                name={section.icon}
                size={19}
                color={section.active ? "#ffffff" : colors.primary[700]}
              />
            </View>
            <Text style={styles.label} numberOfLines={2}>
              {section.label}
            </Text>
          </Pressable>
        ))}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    gap: spacing.sm,
  },
  tile: {
    width: "31%",
    minWidth: 96,
    alignItems: "center",
    gap: 6,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingVertical: spacing.md,
    ...shadows.card,
  },
  tileActive: {
    borderColor: colors.primary[300],
    backgroundColor: colors.primary[50],
  },
  icon: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    backgroundColor: colors.primary[50],
    alignItems: "center",
    justifyContent: "center",
  },
  label: {
    ...typography.small,
    fontWeight: "700",
    color: colors.text.primary,
    textAlign: "center",
  },
});
