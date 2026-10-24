import { Image } from "expo-image";
import React from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { Product } from "../../types";
import {
  colors,
  radius,
  shadows,
  spacing,
  typography,
} from "../../theme/tokens";
import { formatMoney, productImage } from "../../theme/format";
import { useAppSelector } from "../../store";

/** Compact horizontal product rail (web home rails). */
export function ProductRail({
  products,
  onSelect,
  emptyLabel = "No products to show yet",
}: {
  products: Product[];
  onSelect: (product: Product) => void;
  emptyLabel?: string;
}) {
  const currency = useAppSelector((s) => s.prefs.currency);
  if (!products.length) {
    return (
      <View style={styles.empty}>
        <Ionicons
          name="bag-handle-outline"
          size={20}
          color={colors.text.faint}
        />
        <Text style={styles.emptyText}>{emptyLabel}</Text>
      </View>
    );
  }
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
      accessibilityLabel="Product rail"
    >
      {products.map((product) => {
        const image = productImage(product);
        const price = Number(
          product.display_price ??
            product.flash_sale?.price ??
            product.price ??
            0,
        );
        const inStock = Number(product.stock) > 0;
        return (
          <Pressable
            key={product.id}
            onPress={() => onSelect(product)}
            accessibilityRole="button"
            accessibilityLabel={`${product.name}, ${formatMoney(price, currency)}`}
            style={({ pressed }) => [styles.card, pressed && { opacity: 0.92 }]}
          >
            <View style={styles.imageWrap}>
              {image ? (
                <Image
                  source={{ uri: image }}
                  style={styles.image}
                  contentFit="contain"
                />
              ) : (
                <View style={styles.placeholder}>
                  <Ionicons
                    name="bag-handle-outline"
                    size={22}
                    color={colors.primary[300]}
                  />
                </View>
              )}
              {!inStock ? (
                <View style={styles.stockFlag}>
                  <Text style={styles.stockText}>OUT OF STOCK</Text>
                </View>
              ) : null}
            </View>
            <View style={styles.body}>
              <Text style={styles.name} numberOfLines={2}>
                {product.name}
              </Text>
              <Text style={styles.price}>{formatMoney(price, currency)}</Text>
            </View>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: {
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
    paddingBottom: spacing.xs,
  },
  card: {
    width: 136,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
    ...shadows.card,
  },
  imageWrap: { height: 118, backgroundColor: colors.silver[50] },
  image: { width: "100%", height: "100%" },
  placeholder: { flex: 1, alignItems: "center", justifyContent: "center" },
  stockFlag: {
    position: "absolute",
    left: 6,
    bottom: 6,
    backgroundColor: colors.chrome[800],
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: radius.xs,
  },
  stockText: { fontSize: 8, color: "#fff", fontWeight: "800" },
  body: { padding: spacing.sm, gap: 3 },
  name: {
    ...typography.small,
    color: colors.text.primary,
    fontWeight: "600",
    minHeight: 30,
  },
  price: {
    ...typography.caption,
    fontWeight: "800",
    color: colors.primary[800],
  },
  empty: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginHorizontal: spacing.lg,
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  emptyText: { ...typography.caption, color: colors.text.muted },
});
