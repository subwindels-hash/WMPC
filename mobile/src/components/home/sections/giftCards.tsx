import { Image } from "expo-image";
import React from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useAsync } from "../../../hooks/useAsync";
import {
  listExternalGiftCardBrands,
  type ExternalGiftCardBrand,
} from "../../../services/content.service";
import {
  colors,
  goldGradient,
  radius,
  spacing,
  typography,
} from "../../../theme/tokens";
import { Loading } from "../../ui/Loading";
import { HomeCard, Rail } from "./primitives";

/**
 * Gift-card line on the marketplace home — a single straight rail directly
 * below "More products to explore", exactly like the web GiftCardBrands
 * section. The rail opens with the WMPC native gift card, then shows one tile
 * per connected external gift card brand. The count in the header follows the
 * external gift card brands (the WMPC native card is not counted).
 */

export function externalBrandCount(brands: ExternalGiftCardBrand[]): number {
  return brands.length;
}

/** Deterministic avatar colour per brand name — fallback when a provider has no logo. */
export function brandAvatarHue(name: string): number {
  let hash = 0;
  for (let index = 0; index < name.length; index += 1) {
    hash = (hash * 31 + name.charCodeAt(index)) % 360;
  }
  return hash;
}

function WmpcGiftCardTile({ onOpen }: { onOpen: (path: string) => void }) {
  return (
    <Pressable
      onPress={() => onOpen("/gift-cards")}
      accessibilityRole="button"
      accessibilityLabel="WMPC Gift Card"
      style={styles.tile}
    >
      <LinearGradient
        colors={[...goldGradient]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.wmpcTile}
      >
        <View style={styles.wmpcTileTop}>
          <Text style={styles.wmpcGiftMark}>🎁</Text>
          <View style={styles.wmpcBadge}>
            <Text style={styles.wmpcBadgeText}>WMPC</Text>
          </View>
        </View>
        <View>
          <Text style={styles.wmpcTitle}>WMPC Gift Card</Text>
          <Text style={styles.wmpcCaption}>Buy a Gift Card</Text>
        </View>
      </LinearGradient>
    </Pressable>
  );
}

function GiftCardBrandTile({
  brand,
  onOpen,
}: {
  brand: ExternalGiftCardBrand;
  onOpen: (path: string) => void;
}) {
  const initials = brand.name.trim().slice(0, 2).toUpperCase() || "🎁";
  return (
    <Pressable
      onPress={() => onOpen("/gift-cards/external")}
      accessibilityRole="button"
      accessibilityLabel={brand.name}
      style={styles.tile}
    >
      <View style={styles.brandTile}>
        <View style={styles.brandLogoRow}>
          {brand.logo_url ? (
            <Image
              source={{ uri: brand.logo_url }}
              style={styles.brandLogo}
              contentFit="contain"
            />
          ) : (
            <View
              style={[
                styles.brandInitials,
                {
                  backgroundColor: `hsl(${brandAvatarHue(brand.name)}, 55%, 42%)`,
                },
              ]}
            >
              <Text style={styles.brandInitialsText}>{initials}</Text>
            </View>
          )}
        </View>
        <View>
          <Text style={styles.brandName} numberOfLines={2}>
            {brand.name}
          </Text>
          <Text style={styles.brandCategory} numberOfLines={1}>
            {(brand.category ?? "Gift card").toUpperCase()}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

export function GiftCardsCard({ onOpen }: { onOpen: (path: string) => void }) {
  const { data, loading } = useAsync(
    async () => listExternalGiftCardBrands(),
    [],
  );
  const brands = data ?? [];
  const count = externalBrandCount(brands);

  return (
    <HomeCard>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.title} accessibilityRole="header">
            Gift cards
          </Text>
          <Text style={styles.subtitle}>
            WMPC gift cards and cards from connected global brands.
          </Text>
        </View>
        <View style={styles.headerActions}>
          {loading ? null : (
            <View style={styles.countPill}>
              <Text style={styles.countPillText}>{`${count} brands`}</Text>
            </View>
          )}
          <Pressable
            onPress={() => onOpen("/gift-cards/external")}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="View all gift cards"
          >
            <Text style={styles.action}>View all →</Text>
          </Pressable>
        </View>
      </View>

      {loading ? (
        <Loading label="Loading gift cards" />
      ) : (
        <Rail accessibilityLabel="Gift cards in one straight line">
          <WmpcGiftCardTile onOpen={onOpen} />
          {brands.map((brand) => (
            <GiftCardBrandTile key={brand.id} brand={brand} onOpen={onOpen} />
          ))}
        </Rail>
      )}
    </HomeCard>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  headerText: { flex: 1, minWidth: 0 },
  title: {
    fontSize: 14,
    fontWeight: "800",
    color: colors.text.primary,
  },
  subtitle: {
    marginTop: 2,
    ...typography.micro,
    fontWeight: "500",
    color: colors.text.muted,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  countPill: {
    borderRadius: radius.full,
    backgroundColor: colors.primary[50],
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  countPillText: {
    fontSize: 10,
    fontWeight: "700",
    color: colors.primary[700],
  },
  action: {
    fontSize: 10,
    fontWeight: "700",
    color: colors.primary[700],
  },
  tile: { width: 148, height: 120 },
  wmpcTile: {
    flex: 1,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: "rgba(184,134,11,0.5)",
    padding: spacing.sm + 2,
    justifyContent: "space-between",
    overflow: "hidden",
  },
  wmpcTileTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  wmpcGiftMark: { fontSize: 18 },
  wmpcBadge: {
    borderRadius: radius.full,
    backgroundColor: "rgba(43,31,6,0.8)",
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  wmpcBadgeText: {
    fontSize: 8,
    fontWeight: "900",
    letterSpacing: 1,
    color: "#f7e084",
  },
  wmpcTitle: {
    fontSize: 12,
    fontWeight: "900",
    color: "#2b1f06",
  },
  wmpcCaption: {
    marginTop: 2,
    fontSize: 9,
    fontWeight: "600",
    color: "#3b2a05",
  },
  brandTile: {
    flex: 1,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    padding: spacing.sm + 2,
    justifyContent: "space-between",
  },
  brandLogoRow: { height: 40, justifyContent: "center" },
  brandLogo: { height: 40, maxWidth: "100%", alignSelf: "flex-start" },
  brandInitials: {
    height: 36,
    width: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  brandInitialsText: {
    fontSize: 12,
    fontWeight: "900",
    color: colors.text.inverse,
  },
  brandName: {
    fontSize: 11,
    fontWeight: "800",
    lineHeight: 14,
    color: colors.text.primary,
  },
  brandCategory: {
    marginTop: 2,
    fontSize: 9,
    fontWeight: "600",
    letterSpacing: 0.5,
    color: colors.text.muted,
  },
});
