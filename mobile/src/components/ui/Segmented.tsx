import React from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from "react-native";
import { colors, radius, spacing, typography } from "../../theme/tokens";

interface Option<T extends string> {
  value: T;
  label: string;
  badge?: string | number;
}

/** Segmented control (web tabs). Scrolls horizontally when labels overflow. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  style,
  scrollable = true,
}: {
  options: Option<T>[];
  value: T;
  onChange: (value: T) => void;
  style?: ViewStyle;
  scrollable?: boolean;
}) {
  const content = (
    <View style={[styles.track, style]}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={option.label}
            style={[styles.item, active && styles.itemActive]}
          >
            <Text
              style={[styles.label, active && styles.labelActive]}
              numberOfLines={1}
            >
              {option.label}
            </Text>
            {option.badge !== undefined && option.badge !== "" ? (
              <View style={[styles.badge, active && styles.badgeActive]}>
                <Text
                  style={[styles.badgeText, active && { color: "#ffffff" }]}
                >
                  {option.badge}
                </Text>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );

  if (!scrollable) return content;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: spacing.lg }}
    >
      {content}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.silver[100],
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.full,
    padding: 4,
    alignSelf: "flex-start",
  },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radius.full,
    minHeight: 34,
  },
  itemActive: {
    backgroundColor: colors.surface,
    ...{
      shadowColor: "#0f172a",
      shadowOpacity: 0.08,
      shadowRadius: 4,
      shadowOffset: { width: 0, height: 1 },
      elevation: 2,
    },
  },
  label: { ...typography.caption, fontWeight: "600", color: colors.text.muted },
  labelActive: { color: colors.text.primary, fontWeight: "800" },
  badge: {
    backgroundColor: colors.silver[200],
    borderRadius: radius.full,
    paddingHorizontal: 5,
    minWidth: 18,
    alignItems: "center",
  },
  badgeActive: { backgroundColor: colors.primary[600] },
  badgeText: { fontSize: 9, fontWeight: "800", color: colors.text.secondary },
});
