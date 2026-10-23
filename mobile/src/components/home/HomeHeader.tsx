import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  colors,
  radius,
  shadows,
  spacing,
  typography,
} from "../../theme/tokens";
import { SearchInput } from "../catalog/SearchInput";
import { BrandLockup } from "../brand/BrandLockup";
import { useAppSelector } from "../../store";
import { selectCartCount } from "../../store/cartSlice";

/**
 * Marketplace header — the mobile translation of the web
 * `MarketplaceHeader` + `MobileCategoryScroller` chrome:
 * "Deliver to" control, notifications, cart, and the search bar.
 *
 * The lockup sits on the row's exact centre line, between "Deliver to" and the
 * notification/cart actions. The row is three tracks — `1fr auto 1fr` — so the
 * mark is centred by the layout itself and cannot drift when the location name
 * or the action count changes. The side tracks shrink (and the location label
 * truncates) before the mark can ever move off centre.
 */
export function HomeHeader({
  onSearch,
  onCategorySearch,
  onImageSearch,
  onVoiceSearch,
  cartCount,
}: {
  onSearch: (query: string) => void;
  onCategorySearch?: () => void;
  onImageSearch?: () => void;
  onVoiceSearch?: () => void;
  cartCount?: number;
}) {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const location = useAppSelector((s) => s.location.location);
  const user = useAppSelector((s) => s.auth.user);
  const count = useAppSelector((s) => selectCartCount(s.cart.items));
  const unread = cartCount ?? count;

  return (
    <View style={[styles.wrap, { paddingTop: insets.top + spacing.xs }]}>
      <View style={styles.topRow}>
        <Pressable
          onPress={() => navigation.navigate("Location")}
          accessibilityRole="button"
          accessibilityLabel={`Deliver to ${location.label || location.city}. Change delivery location`}
          style={styles.location}
        >
          <Ionicons
            name="location-outline"
            size={16}
            color={colors.chrome.text}
          />
          <View style={{ minWidth: 0 }}>
            <Text style={styles.deliverTo}>Deliver to</Text>
            <Text style={styles.locationText} numberOfLines={1}>
              {location.label || location.city}
            </Text>
          </View>
        </Pressable>
        <View style={styles.logoSlot}>
          <BrandLockup
            height={22}
            onPress={() => navigation.navigate("Home")}
            accessibilityLabel="WINDELS Marketplace Community — go to the WMPC homepage"
          />
        </View>
        <View style={styles.actions}>
          <Pressable
            onPress={() => navigation.navigate(user ? "Notifications" : "Auth")}
            accessibilityRole="button"
            accessibilityLabel="Notifications"
            hitSlop={6}
            style={styles.iconButton}
          >
            <Ionicons name="notifications-outline" size={21} color="#ffffff" />
          </Pressable>
          <Pressable
            onPress={() => navigation.navigate("Cart")}
            accessibilityRole="button"
            accessibilityLabel={unread > 0 ? `Cart, ${unread} items` : "Cart"}
            hitSlop={6}
            style={styles.iconButton}
          >
            <Ionicons name="cart-outline" size={22} color="#ffffff" />
            {unread > 0 ? (
              <View style={styles.cartBadge}>
                <Text style={styles.cartBadgeText}>
                  {unread > 99 ? "99+" : unread}
                </Text>
              </View>
            ) : null}
          </Pressable>
        </View>
      </View>
      <View style={styles.searchRow}>
        <View style={{ flex: 1 }}>
          <SearchInput
            value=""
            editable={false}
            onPress={() => navigation.navigate("Search")}
            onSubmit={() => navigation.navigate("Search")}
            onImageSearch={onImageSearch}
            onVoiceSearch={onVoiceSearch}
            placeholder="Search products, vendors, brands and more…"
          />
        </View>
        {onCategorySearch ? (
          <Pressable
            onPress={onCategorySearch}
            accessibilityRole="button"
            accessibilityLabel="Browse categories"
            style={styles.categoryButton}
          >
            <Ionicons name="grid-outline" size={20} color="#ffffff" />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: colors.chrome[900],
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    minHeight: 40,
  },
  /** Left track: shrinks (and truncates) before the centred mark can move. */
  location: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  deliverTo: {
    ...typography.micro,
    color: colors.chrome.muted,
    fontWeight: "600",
  },
  locationText: { ...typography.small, color: "#ffffff", fontWeight: "700" },
  /** Centre track: sized by the artwork, so it is the row's centre line. */
  logoSlot: {
    flexShrink: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  /** Right track: mirrors the left `1fr`, keeping the centre track centred. */
  actions: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 2,
  },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  cartBadge: {
    position: "absolute",
    top: 2,
    right: 0,
    minWidth: 16,
    height: 16,
    paddingHorizontal: 3,
    borderRadius: 8,
    backgroundColor: colors.primary[500],
    alignItems: "center",
    justifyContent: "center",
  },
  cartBadgeText: { color: "#ffffff", fontSize: 9, fontWeight: "800" },
  searchRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  categoryButton: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.chrome[800],
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.chrome.border,
    ...shadows.card,
  },
});
