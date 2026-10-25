import { Image } from "expo-image";
import React, { useMemo, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import type { Product } from "../../../types";
import { ProductCard } from "../../catalog/ProductCard";
import { colors, promoFinishes, radius, spacing, typography } from "../../../theme/tokens";
import type { PromoFinish } from "../../../theme/tokens";
import { CardHeader, EmptyNote, HomeCard, Pill, Rail } from "./primitives";
import { PROMO_CARDS, SHOWCASE_GROUPS } from "./data";

const CARD_WIDTH = 154;
const NEW_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
const BUSINESS_TAGS = ["business", "wholesale", "bulk", "b2b"];

type SelectionKey = "business" | "bestSellers" | "newArrivals" | "deals" | "verified";

const SELECTIONS: { key: SelectionKey; label: string }[] = [
  { key: "business", label: "For your business" },
  { key: "bestSellers", label: "Best sellers" },
  { key: "newArrivals", label: "New arrivals" },
  { key: "deals", label: "Deals" },
  { key: "verified", label: "Verified vendors" },
];

/** Same pure selection rules the web storefront uses — real fields only. */
export function selectCatalogProducts(
  products: Product[],
  selection: SelectionKey,
  now = Date.now(),
): Product[] {
  switch (selection) {
    case "business":
      return products.filter((product) =>
        (product.tags ?? []).some((tag) =>
          BUSINESS_TAGS.includes(String(tag).toLowerCase()),
        ),
      );
    case "bestSellers":
      return products
        .filter((product) => Number(product.sales_count ?? 0) > 0)
        .sort((a, b) => Number(b.sales_count ?? 0) - Number(a.sales_count ?? 0));
    case "newArrivals":
      return products
        .filter(
          (product) =>
            product.created_at &&
            now - new Date(product.created_at).getTime() <= NEW_WINDOW_MS,
        )
        .sort(
          (a, b) =>
            new Date(b.created_at ?? 0).getTime() -
            new Date(a.created_at ?? 0).getTime(),
        );
    case "deals":
      return products.filter(
        (product) =>
          product.flash_sale != null ||
          (product.display_price != null &&
            Number(product.display_price) < Number(product.price)),
      );
    case "verified":
      return products.filter(
        (product) => product.vendor?.vendor_profile?.is_verified === true,
      );
  }
}

/** Ranked picks used when the shopper is a guest (web `pickProductsForYou`). */
export function pickProductsForYou(products: Product[], limit = 12): Product[] {
  return [...products]
    .sort((a, b) => {
      const rating =
        (Number(b.average_rating) || 0) - (Number(a.average_rating) || 0);
      if (rating !== 0) return rating;
      const sales =
        (Number(b.sales_count) || 0) - (Number(a.sales_count) || 0);
      if (sales !== 0) return sales;
      return (Number(b.rating_count) || 0) - (Number(a.rating_count) || 0);
    })
    .slice(0, limit);
}

/** Newest published products first (web `newestProducts`). */
export function newestProducts(products: Product[], limit = 12): Product[] {
  return [...products]
    .sort(
      (a, b) =>
        (Date.parse(b.created_at ?? "") || 0) -
        (Date.parse(a.created_at ?? "") || 0),
    )
    .slice(0, limit);
}

/* ------------------------------------------------------- single product rail */

export function ProductShelfCard({
  title,
  subtitle,
  products,
  onSelect,
  onViewAll,
  actionLabel = "View all →",
  emptyText = "Published marketplace products will appear here.",
}: {
  title: string;
  subtitle?: string;
  products: Product[];
  onSelect: (product: Product) => void;
  onViewAll: () => void;
  actionLabel?: string;
  emptyText?: string;
}) {
  const items = products.slice(0, 12);
  return (
    <HomeCard>
      <CardHeader
        title={title}
        subtitle={subtitle}
        actionLabel={actionLabel}
        onAction={onViewAll}
      />
      {items.length ? (
        <Rail accessibilityLabel={title} gap={spacing.sm}>
          {items.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              width={CARD_WIDTH}
              onPress={() => onSelect(product)}
            />
          ))}
        </Rail>
      ) : (
        <EmptyNote text={emptyText} />
      )}
    </HomeCard>
  );
}

/* --------------------------------------------------- discover selections */

export function DiscoverBestSellersCard({
  products,
  onSelect,
  onViewAll,
}: {
  products: Product[];
  onSelect: (product: Product) => void;
  onViewAll: () => void;
}) {
  const [selection, setSelection] = useState<SelectionKey>("bestSellers");
  const items = useMemo(
    () => selectCatalogProducts(products, selection).slice(0, 12),
    [products, selection],
  );
  return (
    <HomeCard>
      <CardHeader
        title="Discover your next best seller"
        subtitle="Explore this catalog selection."
        actionLabel="View all →"
        onAction={onViewAll}
      />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.pillRow}
        accessibilityRole="tablist"
        accessibilityLabel="Catalog selections"
      >
        {SELECTIONS.map((option) => (
          <Pill
            key={option.key}
            label={option.label}
            selected={selection === option.key}
            onPress={() => setSelection(option.key)}
          />
        ))}
      </ScrollView>
      {items.length ? (
        <Rail accessibilityLabel="Catalog selection products" gap={spacing.sm}>
          {items.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              width={CARD_WIDTH}
              onPress={() => onSelect(product)}
            />
          ))}
        </Rail>
      ) : (
        <EmptyNote text="No products in this selection yet. Try another filter or explore the full catalog." />
      )}
    </HomeCard>
  );
}

/* ------------------------------------------------- featured (two-row grid) */

/**
 * Web's Featured Products rail is a TWO-ROW grid (`grid-rows-2 grid-flow-col`).
 * Phones get the identical shape: columns of two cards scrolling sideways.
 */
export function FeaturedProductsCard({
  products,
  onSelect,
  onViewAll,
}: {
  products: Product[];
  onSelect: (product: Product) => void;
  onViewAll: () => void;
}) {
  const items = products.slice(0, 24);
  const columns = useMemo(() => {
    const output: Product[][] = [];
    for (let index = 0; index < items.length; index += 2) {
      output.push(items.slice(index, index + 2));
    }
    return output;
  }, [items]);

  return (
    <HomeCard>
      <CardHeader
        title="Featured Products"
        actionLabel="View All"
        onAction={onViewAll}
      />
      {columns.length ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.gridRail}
          accessibilityLabel="Featured products"
        >
          {columns.map((column, columnIndex) => (
            <View key={`column-${columnIndex}`} style={styles.gridColumn}>
              {column.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  width={CARD_WIDTH}
                  onPress={() => onSelect(product)}
                />
              ))}
            </View>
          ))}
        </ScrollView>
      ) : (
        <EmptyNote text="No featured products yet. Published marketplace products will appear here." />
      )}
    </HomeCard>
  );
}

/* ------------------------------------------------------- category showcase */

export function CategoryShowcase({ onSearch }: { onSearch: (query: string) => void }) {
  // Web: one card per row on phones, two from 520px, four on wide screens.
  const { width } = useWindowDimensions();
  const columns = width >= 1100 ? 4 : width >= 520 ? 2 : 1;
  const cardWidth = columns === 1 ? "100%" : columns === 2 ? "48.6%" : "23.6%";
  return (
    <View style={styles.showcaseGrid} accessibilityLabel="Product categories showcase">
      {SHOWCASE_GROUPS.map((group) => (
        <View key={group.heading} style={[styles.showcaseCard, { width: cardWidth }]}>
          <View style={styles.showcaseHeader}>
            <Pressable
              onPress={() => onSearch(group.query)}
              accessibilityRole="button"
              accessibilityLabel={group.heading}
              style={{ flex: 1 }}
            >
              <Text style={styles.showcaseTitle} numberOfLines={1}>
                {group.heading}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => onSearch(group.query)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={`Explore ${group.heading}`}
              style={styles.showcaseArrow}
            >
              <Ionicons name="arrow-forward" size={16} color={colors.text.primary} />
            </Pressable>
          </View>
          <View style={styles.showcaseTiles}>
            {group.tiles.map((tile) => (
              <Pressable
                key={tile.title}
                onPress={() => onSearch(tile.query)}
                accessibilityRole="button"
                accessibilityLabel={`${tile.title} in ${group.heading}`}
                style={styles.showcaseTile}
              >
                <View style={styles.showcaseImageWrap}>
                  <Image source={tile.image} style={StyleSheet.absoluteFill} contentFit="cover" />
                </View>
                <Text style={styles.showcaseTileLabel} numberOfLines={1}>
                  {tile.title}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

/* ---------------------------------------------------------- promo cards */

/**
 * Premium material finish behind a promo card — layered static gradients
 * (body, facet, warmth, bloom, sheen) built from `promoFinishes` tokens.
 *
 * Inert by design: `pointerEvents="none"` keeps the card's CTA pressable and
 * the layer is hidden from assistive tech, so nothing about the card's content,
 * layout, links or semantics changes. Pure gradients only — no animation, no
 * images, no WebGL — so `prefers-reduced-motion` is honoured by construction
 * and low-end devices composite it cheaply.
 */
function PromoFinishLayer({ finish }: { finish: PromoFinish }) {
  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <LinearGradient {...finish.body} style={StyleSheet.absoluteFill} />
      {finish.facet ? <LinearGradient {...finish.facet} style={StyleSheet.absoluteFill} /> : null}
      {finish.warmth ? <LinearGradient {...finish.warmth} style={StyleSheet.absoluteFill} /> : null}
      <LinearGradient {...finish.bloom} style={StyleSheet.absoluteFill} />
      <LinearGradient {...finish.sheen} style={StyleSheet.absoluteFill} />
    </View>
  );
}

export function PromoCards({
  isAuthenticated,
  onOpen,
}: {
  isAuthenticated: boolean;
  onOpen: (url: string) => void;
}) {
  const promos = PROMO_CARDS.filter((promo) => isAuthenticated || !promo.authOnly);
  // Web: one column on phones, two from `sm` (640px), four at `xl`.
  const { width } = useWindowDimensions();
  const columns = width >= 1200 ? 4 : width >= 640 ? 2 : 1;
  const cardWidth = columns === 1 ? "100%" : columns === 2 ? "48.6%" : "23.6%";
  return (
    <View style={styles.promoGrid}>
      {promos.map((promo, index) => {
        const finish = promo.finish ? promoFinishes[promo.finish] : null;
        return (
          <View
            key={promo.title}
            style={[
              styles.promoCard,
              { width: cardWidth },
              finish && {
                backgroundColor: finish.backgroundColor,
                borderColor: finish.borderColor,
              },
            ]}
          >
            {finish ? (
              <PromoFinishLayer finish={finish} />
            ) : (
              <LinearGradient
                colors={promo.gradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFill}
                pointerEvents="none"
              />
            )}
            <View style={styles.promoBody}>
              <View style={[styles.promoEyebrow, { backgroundColor: promo.accent }]}>
                <Text style={styles.promoEyebrowText}>{promo.eyebrow}</Text>
              </View>
              <Text
                style={[styles.promoTitle, finish && { color: finish.titleColor }]}
                numberOfLines={2}
              >
                {promo.title}
              </Text>
              <Text
                style={[styles.promoText, finish && { color: finish.bodyColor }]}
                numberOfLines={2}
              >
                {promo.text}
              </Text>
              <Pressable
                onPress={() => onOpen(promo.ctaUrl)}
                accessibilityRole="button"
                accessibilityLabel={promo.cta}
                style={styles.promoCta}
              >
                <Text
                  style={[
                    styles.promoCtaText,
                    finish
                      ? { color: finish.ctaTextColor }
                      : index === 0 && { color: "#be123c" },
                  ]}
                >
                  {promo.cta}
                </Text>
              </Pressable>
            </View>
            <Text style={styles.promoArt} accessibilityElementsHidden>
              {promo.art}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  pillRow: { gap: spacing.xs + 2, paddingBottom: spacing.sm },
  gridRail: { gap: spacing.sm, paddingBottom: 2, paddingRight: spacing.xs },
  gridColumn: { gap: spacing.sm, width: CARD_WIDTH },

  showcaseGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.md,
    alignItems: "flex-start",
  },
  showcaseCard: {
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "#D9DEDF",
    backgroundColor: "#ffffff",
    padding: 18,
  },
  showcaseHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginBottom: spacing.md - 4,
  },
  showcaseTitle: {
    ...typography.title,
    color: "#171717",
    fontWeight: "800",
  },
  showcaseArrow: {
    width: 28,
    height: 28,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  showcaseTiles: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: 11,
    rowGap: spacing.sm + 2,
  },
  showcaseTile: { width: "47.8%" },
  showcaseImageWrap: {
    aspectRatio: 1.15,
    borderRadius: 17,
    overflow: "hidden",
    backgroundColor: "#F3F4F6",
  },
  showcaseTileLabel: {
    marginTop: spacing.sm - 1,
    ...typography.caption,
    fontWeight: "500",
    color: "#171717",
  },

  promoGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.md,
    alignItems: "stretch",
  },
  promoCard: {
    minHeight: 150,
    borderRadius: radius.xl,
    padding: spacing.md,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(168,176,186,0.6)",
    justifyContent: "space-between",
  },
  promoBody: { maxWidth: "86%", gap: 4 },
  promoEyebrow: {
    alignSelf: "flex-start",
    borderRadius: 3,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  promoEyebrowText: { color: "#ffffff", fontSize: 8, fontWeight: "900", letterSpacing: 0.4 },
  promoTitle: { ...typography.caption, fontWeight: "900", color: colors.text.primary, marginTop: 2 },
  promoText: { ...typography.micro, fontSize: 9, lineHeight: 13, fontWeight: "400", color: colors.text.secondary, letterSpacing: 0 },
  promoCta: {
    alignSelf: "flex-start",
    backgroundColor: "#ffffff",
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 6,
    marginTop: spacing.sm,
  },
  promoCtaText: { ...typography.micro, fontSize: 9, fontWeight: "800", color: colors.primary[700] },
  promoArt: {
    position: "absolute",
    right: -6,
    bottom: -10,
    fontSize: 64,
    opacity: 0.85,
  },
});
