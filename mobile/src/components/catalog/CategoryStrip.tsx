import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { ProductCategory } from "../../types";
import { colors, radius, spacing, typography } from "../../theme/tokens";

/** Emoji/icon mapping matching web `CategoryScroller`/`MobileCategoryScroller`. */
const ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  electronics: "phone-portrait-outline",
  fashion: "shirt-outline",
  "home-kitchen": "home-outline",
  beauty: "color-palette-outline",
  sports: "basketball-outline",
  books: "book-outline",
  automotive: "car-outline",
  "baby-kids": "happy-outline",
  phones: "phone-portrait-outline",
  computers: "laptop-outline",
  food: "restaurant-outline",
  digital: "cloud-download-outline",
  services: "construct-outline",
  groceries: "basket-outline",
  health: "medkit-outline",
  agriculture: "leaf-outline",
  animals: "paw-outline",
  livestock: "paw-outline",
  jewelry: "diamond-outline",
  gaming: "game-controller-outline",
};

export function categoryIcon(
  category: ProductCategory,
): keyof typeof Ionicons.glyphMap {
  const key = (category.slug || category.name || "").toLowerCase();
  const direct = ICONS[key];
  if (direct) return direct;
  const first = key.split(/[\s-]+/)[0];
  return ICONS[first] ?? "grid-outline";
}

/**
 * Dark-chrome category scroller from the marketplace shell. The first cell is
 * "All categories", exactly like the web mobile nav.
 */
export function CategoryStrip({
  categories,
  onSelect,
  onAll,
  variant = "chrome",
}: {
  categories: ProductCategory[];
  onSelect: (category: ProductCategory) => void;
  onAll: () => void;
  variant?: "chrome" | "light";
}) {
  const chrome = variant === "chrome";
  const items = [
    {
      id: 0,
      name: "All categories",
      slug: "_all",
      icon: "grid-outline" as const,
      isAll: true,
    },
    ...categories.slice(0, 12).map((category) => ({
      ...category,
      icon: categoryIcon(category),
      isAll: false,
    })),
  ];
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={chrome ? styles.chromeBar : styles.lightBar}
      contentContainerStyle={styles.row}
      accessibilityLabel="Shop by category"
    >
      {items.map((item) => (
        <Pressable
          key={item.id === 0 ? "all" : item.id}
          onPress={() =>
            item.isAll ? onAll() : onSelect(item as ProductCategory)
          }
          accessibilityRole="button"
          accessibilityLabel={item.name}
          style={styles.cell}
        >
          <View
            style={[
              styles.iconCircle,
              chrome ? styles.iconChrome : styles.iconLight,
            ]}
          >
            <Ionicons
              name={item.icon as keyof typeof Ionicons.glyphMap}
              size={17}
              color={chrome ? "#ffffff" : colors.primary[700]}
            />
          </View>
          <Text
            numberOfLines={1}
            style={[
              styles.label,
              { color: chrome ? colors.chrome.text : colors.text.secondary },
            ]}
          >
            {item.name}
          </Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  chromeBar: {
    backgroundColor: colors.chrome[900],
    borderBottomColor: colors.chrome.border,
    borderBottomWidth: 1,
  },
  lightBar: { backgroundColor: colors.surface },
  row: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: spacing.md,
  },
  cell: { alignItems: "center", width: 68, gap: 4 },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  iconChrome: {
    backgroundColor: colors.chrome[800],
    borderWidth: 1,
    borderColor: colors.chrome.border,
  },
  iconLight: {
    backgroundColor: colors.primary[50],
    borderWidth: 1,
    borderColor: colors.primary[100],
  },
  label: {
    ...typography.micro,
    fontWeight: "600",
    textAlign: "center",
    letterSpacing: 0,
  },
});
