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
import { useAppSelector } from "../../store";
import { selectCartCount } from "../../store/cartSlice";

/**
 * Marketplace header — the mobile translation of the web
 * `MarketplaceHeader` + `MobileCategoryScroller` chrome:
 * "Deliver to" control, notifications, cart, and the search bar.
 *
 * The WINDELS wordmark is intentionally not rendered here: on a phone the
 * top-left slot belongs to the delivery location, which is the control that
 * matters on every visit. The brand mark still closes the footer.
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
        {/* No wordmark here: the logo lives in the footer (and the branded
            auth/info screens). A flexible spacer keeps "Deliver to" anchored
            left and the notification/cart actions anchored right, so the row
            stays balanced without leaving a hole where the mark used to sit. */}
        <View style={styles.spacer} />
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
  location: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    maxWidth: 118,
  },
  deliverTo: {
    ...typography.micro,
    color: colors.chrome.muted,
    fontWeight: "600",
  },
  locationText: { ...typography.small, color: "#ffffff", fontWeight: "700" },
  spacer: { flex: 1 },
  actions: { flexDirection: "row", alignItems: "center", gap: 2 },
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
