import React, { memo } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { Product } from '../../types';
import { colors, radius, shadows, spacing, typography } from '../../theme/tokens';
import { formatNaira, productImage } from '../../utils/format';

interface Props {
  product: Product;
  onPress?: () => void;
  onWishlist?: () => void;
  width?: number;
}

function ProductCardInner({ product, onPress, onWishlist, width = 160 }: Props) {
  const img = productImage(product);
  const price = Number(product.display_price ?? product.price ?? 0);
  const rating = Number(product.average_rating ?? 0);
  const vendor = product.vendor?.vendor_profile?.business_name ?? 'WMPC Store';

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.card, { width }, pressed && { opacity: 0.92 }]}
      accessibilityRole="button"
      accessibilityLabel={product.name}
    >
      <View style={styles.imageWrap}>
        {img ? (
          <Image source={{ uri: img }} style={styles.image} resizeMode="cover" />
        ) : (
          <View style={[styles.image, styles.placeholder]}>
            <Text style={{ fontSize: 28 }}>🛍️</Text>
          </View>
        )}
        {onWishlist ? (
          <Pressable onPress={onWishlist} style={styles.wish} hitSlop={8} accessibilityLabel="Wishlist">
            <Text>♡</Text>
          </Pressable>
        ) : null}
        {product.has_360 || product.has_3d ? (
          <View style={styles.badge360}>
            <Text style={styles.badge360Text}>360°</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.body}>
        <Text numberOfLines={2} style={styles.name}>
          {product.name}
        </Text>
        <Text style={styles.price}>{formatNaira(price, product.currency)}</Text>
        {rating > 0 ? (
          <Text style={styles.meta}>
            ⭐ {rating.toFixed(1)}
            {product.rating_count ? ` (${product.rating_count})` : ''}
          </Text>
        ) : null}
        <Text numberOfLines={1} style={styles.vendor}>
          {vendor}
        </Text>
      </View>
    </Pressable>
  );
}

export const ProductCard = memo(ProductCardInner);

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    ...shadows.card,
  },
  imageWrap: { position: 'relative', aspectRatio: 1, backgroundColor: colors.primary[50] },
  image: { width: '100%', height: '100%' },
  placeholder: { alignItems: 'center', justifyContent: 'center' },
  wish: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge360: {
    position: 'absolute',
    left: 8,
    bottom: 8,
    backgroundColor: colors.primary[700],
    borderRadius: radius.sm,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  badge360Text: { color: '#fff', fontSize: 10, fontWeight: '700' },
  body: { padding: spacing.sm, gap: 2 },
  name: { ...typography.caption, fontWeight: '600', color: colors.text.primary, minHeight: 32 },
  price: { ...typography.body, fontWeight: '700', color: colors.primary[700] },
  meta: { ...typography.caption, color: colors.text.secondary },
  vendor: { ...typography.caption, color: colors.text.muted },
});
