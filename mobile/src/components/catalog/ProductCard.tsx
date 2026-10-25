import { Image } from "expo-image";
import React, { memo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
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
import { useAppDispatch, useAppSelector } from "../../store";
import { addToCart } from "../../store/cartSlice";
import {
  addToWishlist,
  removeFromWishlist,
} from "../../services/account.service";
import { useToast } from "../feedback/Toast";

interface Props {
  product: Product;
  onPress: () => void;
  onWishlistChange?: (liked: boolean) => void;
  compact?: boolean;
  width?: number | `${number}%`;
  /** Hide add-to-cart for service/digital previews. */
  showCart?: boolean;
}

/**
 * Marketplace product card — same visual grammar as the web
 * `FeaturedProducts` card: square image, discount/stock badges, price, rating,
 * vendor line and a corner add-to-cart action.
 */
function ProductCardInner({
  product,
  onPress,
  onWishlistChange,
  compact,
  width,
  showCart = true,
}: Props) {
  const dispatch = useAppDispatch();
  const toast = useToast();
  const currency = useAppSelector((s) => s.prefs.currency);
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const [liked, setLiked] = useState(false);
  const [busy, setBusy] = useState(false);
  const image = productImage(product);
  const price = Number(
    product.display_price ?? product.flash_sale?.price ?? product.price ?? 0,
  );
  const basePrice = Number(product.price ?? 0);
  const discounted = basePrice > 0 && price < basePrice;
  const discountPercentage = discounted
    ? Math.round(((basePrice - price) / basePrice) * 100)
    : 0;
  const inStock = Number(product.stock) > 0;
  const rating = Number(product.average_rating ?? 0);
  const reviewCount = Number(product.rating_count ?? 0);
  const vendorName =
    product.vendor?.vendor_profile?.business_name ?? "WMPC vendor";

  async function toggleWishlist() {
    if (!isAuthenticated) {
      toast.info("Sign in to save products to your wishlist");
      return;
    }
    if (busy) return;
    setBusy(true);
    try {
      if (liked) {
        await removeFromWishlist(product.id);
        setLiked(false);
        onWishlistChange?.(false);
      } else {
        await addToWishlist(product.id);
        setLiked(true);
        onWishlistChange?.(true);
        toast.success("Saved to wishlist");
      }
    } catch {
      toast.error("Wishlist could not be updated");
    } finally {
      setBusy(false);
    }
  }

  function handleAddToCart() {
    if (!inStock) return;
    dispatch(
      addToCart({
        productId: product.id,
        vendorId: product.vendor_id,
        vendorName,
        name: product.name,
        slug: product.slug,
        price,
        image,
        maxStock: product.stock,
        quantity: 1,
        options: undefined,
      }),
    );
    toast.success(`${product.name} added to cart`);
  }

  return (
    <View style={[styles.card, width !== undefined ? { width } : null]}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${product.name}, ${formatMoney(price, currency)}`}
        style={({ pressed }) => [pressed && { opacity: 0.94 }]}
      >
        <View style={[styles.imageWrap, compact && { height: 118 }]}>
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
                size={26}
                color={colors.primary[400]}
              />
            </View>
          )}
          {discounted ? (
            <View
              style={[styles.flag, { backgroundColor: colors.chrome[900] }]}
            >
              <Text style={styles.flagText}>-{discountPercentage}%</Text>
            </View>
          ) : null}
          {!inStock ? (
            <View style={[styles.flag, styles.stockFlag]}>
              <Text style={styles.flagText}>OUT OF STOCK</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.body}>
          <Text style={styles.name} numberOfLines={2}>
            {product.name}
          </Text>
          <Text style={styles.price}>{formatMoney(price, currency)}</Text>
          {discounted ? (
            <Text style={styles.oldPrice}>
              {formatMoney(basePrice, currency)}
            </Text>
          ) : null}
          {reviewCount > 0 ? (
            <View style={styles.ratingRow}>
              <Ionicons name="star" size={11} color={colors.accent[500]} />
              <Text style={styles.ratingText}>{rating.toFixed(1)}</Text>
              <Text style={styles.reviewCount}>({reviewCount})</Text>
            </View>
          ) : null}
          <Text style={styles.vendor} numberOfLines={1}>
            {vendorName}
          </Text>
          <Text style={styles.stockText}>{inStock ? `${Number(product.stock)} available` : "Currently unavailable"}</Text>
        </View>
      </Pressable>
      {/*
        Action buttons live outside the card Pressable so the web build never
        nests a <button> inside a <button> (a tap on the heart or the cart
        would otherwise also open the product).
      */}
      <View
        pointerEvents="box-none"
        style={[
          styles.overlay,
          compact && { aspectRatio: undefined, height: 118 },
        ]}
      >
        <Pressable
          onPress={toggleWishlist}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={
            liked ? "Remove from wishlist" : "Add to wishlist"
          }
          style={styles.wish}
        >
          <Ionicons
            name={liked ? "heart" : "heart-outline"}
            size={16}
            color={liked ? colors.danger[500] : colors.text.secondary}
          />
        </Pressable>
        {showCart && inStock ? (
          <Pressable
            onPress={handleAddToCart}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={`Add ${product.name} to cart`}
            style={styles.cartButton}
          >
            <Ionicons name="cart-outline" size={16} color="#ffffff" />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export const ProductCard = memo(ProductCardInner);

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
    ...shadows.card,
  },
  imageWrap: {
    position: "relative",
    aspectRatio: 1.1,
    backgroundColor: colors.silver[50],
  },
  image: { width: "100%", height: "100%", padding: 6 },
  overlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    aspectRatio: 1.1,
  },
  placeholder: { flex: 1, alignItems: "center", justifyContent: "center" },
  wish: {
    position: "absolute",
    top: 7,
    right: 7,
    width: 28,
    height: 28,
    borderRadius: radius.full,
    backgroundColor: "rgba(255,255,255,0.95)",
    alignItems: "center",
    justifyContent: "center",
    ...shadows.card,
  },
  cartButton: {
    position: "absolute",
    right: 7,
    bottom: 7,
    width: 32,
    height: 32,
    borderRadius: radius.full,
    backgroundColor: colors.primary[700],
    alignItems: "center",
    justifyContent: "center",
    ...shadows.card,
  },
  flag: {
    position: "absolute",
    left: 7,
    top: 7,
    borderRadius: radius.xs,
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  stockFlag: { top: undefined, bottom: 7, backgroundColor: colors.chrome[800] },
  flagText: {
    color: "#ffffff",
    fontSize: 8,
    fontWeight: "800",
    letterSpacing: 0.3,
  },
  body: { padding: spacing.sm + 1, gap: 1 },
  name: {
    ...typography.caption,
    color: colors.text.primary,
    fontWeight: "600",
    minHeight: 32,
    lineHeight: 16,
  },
  price: {
    ...typography.body,
    fontWeight: "800",
    color: colors.primary[800],
    marginTop: 1,
  },
  oldPrice: {
    ...typography.small,
    color: colors.text.faint,
    textDecorationLine: "line-through",
  },
  ratingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    marginTop: 3,
  },
  ratingText: {
    ...typography.small,
    fontWeight: "700",
    color: colors.text.secondary,
  },
  reviewCount: { ...typography.small, color: colors.text.faint },
  vendor: { ...typography.small, color: colors.text.faint, marginTop: 1 },
  stockText: { ...typography.small, color: colors.text.faint, fontSize: 9, marginTop: 1 },
});
