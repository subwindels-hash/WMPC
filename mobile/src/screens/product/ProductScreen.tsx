import React, { useEffect, useState } from 'react';
import {
  Dimensions,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../../components/ui/Button';
import { Loading } from '../../components/ui/Loading';
import { EmptyState } from '../../components/ui/EmptyState';
import { getProduct, trackAnalytics } from '../../services/wmpc.service';
import { useAppDispatch } from '../../store';
import { addToCart } from '../../store/cartSlice';
import type { Product } from '../../types';
import { shareWmpc } from '../../utils/share';
import { colors, radius, spacing, typography } from '../../theme/tokens';
import { formatNaira, productImage } from '../../utils/format';

const WIDTH = Dimensions.get('window').width;

export function ProductScreen() {
  const route = useRoute<any>();
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const id = Number(route.params?.id);
  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [angle, setAngle] = useState(0);

  useEffect(() => {
    getProduct(id)
      .then((p) => {
        setProduct(p);
        if (p) void trackAnalytics('VIEW', { entityType: 'product', entityId: p.id });
      })
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <Loading />;
  if (!product) return <EmptyState icon="🔍" title="Product not found" actionLabel="Go back" onAction={() => navigation.goBack()} />;

  const img = productImage(product);
  const images =
    product.has_360 && product.media_360?.length
      ? product.media_360
      : img
        ? [img]
        : [];
  const price = Number(product.display_price ?? product.price ?? 0);
  const vendor = product.vendor?.vendor_profile?.business_name ?? 'WMPC Store';
  const type = product.product_type ?? 'PHYSICAL';

  function handleAdd() {
    dispatch(
      addToCart({
        productId: product!.id,
        vendorId: product!.vendor_id,
        vendorName: vendor,
        name: product!.name,
        slug: product!.slug,
        price,
        image: img ?? undefined,
        maxStock: product!.stock,
        quantity: 1,
      })
    );
    void trackAnalytics('ADD_TO_CART', { productId: product!.id });
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.nav}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={12}>
          <Text style={styles.back}>← Back</Text>
        </Pressable>
        <Text style={styles.navTitle} numberOfLines={1}>
          {product.name}
        </Text>
        <View style={{ width: 48 }} />
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
        <View style={styles.gallery}>
          {images[angle] ? (
            <Image source={{ uri: images[angle] }} style={styles.image} resizeMode="cover" />
          ) : (
            <View style={[styles.image, styles.ph]}>
              <Text style={{ fontSize: 48 }}>🛍️</Text>
            </View>
          )}
          {(product.has_360 || images.length > 1) && (
            <View style={styles.angleBar}>
              <Text style={styles.angleLabel}>
                {product.has_360 ? '360° view — swipe angles' : 'Gallery'}
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {images.map((uri, i) => (
                  <Pressable key={`${uri}-${i}`} onPress={() => setAngle(i)} style={[styles.thumb, i === angle && styles.thumbActive]}>
                    <Image source={{ uri }} style={{ width: '100%', height: '100%' }} />
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          )}
        </View>

        <View style={styles.body}>
          <View style={styles.typePill}>
            <Text style={styles.typeText}>{type}</Text>
          </View>
          <Text style={styles.name}>{product.name}</Text>
          <Text style={styles.price}>{formatNaira(price, product.currency)}</Text>
          <Text style={styles.meta}>
            ⭐ {Number(product.average_rating ?? 0).toFixed(1)} ({product.rating_count ?? 0}) ·{' '}
            {product.stock > 0 ? `In stock (${product.stock})` : 'Out of stock'}
          </Text>
          <Pressable onPress={() => navigation.navigate('VendorStore', { id: product.vendor_id })}>
            <Text style={styles.vendor}>🏪 {vendor} →</Text>
          </Pressable>

          {product.description ? (
            <View style={styles.block}>
              <Text style={styles.blockTitle}>Description</Text>
              <Text style={styles.desc}>{product.description}</Text>
            </View>
          ) : null}

          <TypeSpecificBlock type={type} product={product} />
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <Button
          title="Share"
          variant="secondary"
          onPress={() =>
            shareWmpc({
              path: `/products/${product.id}`,
              title: product.name,
              message: `${product.name} on WMPC`,
            })
          }
        />
        <Button title="Add to Cart" variant="secondary" onPress={handleAdd} style={{ flex: 1 }} disabled={product.stock <= 0} />
        <Button
          title="Buy Now"
          onPress={() => {
            handleAdd();
            navigation.navigate('Cart');
          }}
          style={{ flex: 1 }}
          disabled={product.stock <= 0}
        />
      </View>
    </View>
  );
}

function TypeSpecificBlock({ type, product }: { type: string; product: Product }) {
  const tips: Record<string, string> = {
    DIGITAL: 'Digital delivery after payment. Access from Library / Digital Products.',
    SERVICE: 'Book this service and coordinate with the vendor after checkout.',
    TICKET: 'Ticket/QR delivered to your WMPC account after payment.',
    COURSE: 'Course access unlocks immediately after successful payment.',
    SUBSCRIPTION: 'Recurring plan — manage anytime under Subscriptions.',
    BOOKING: 'Select a slot at checkout. Confirmation sent via notifications.',
    BUNDLE: 'Bundle includes multiple items at a combined price.',
    MEMBERSHIP: 'Membership benefits apply after activation.',
    STREAM: 'Streaming access rules follow the vendor license.',
    COMMUNITY: 'Community access granted to your WMPC account.',
  };
  const tip = tips[type];
  if (!tip) return null;
  return (
    <View style={styles.block}>
      <Text style={styles.blockTitle}>How this product works</Text>
      <Text style={styles.desc}>{tip}</Text>
      {product.model_3d_url ? <Text style={styles.desc}>Includes 3D model preview.</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  nav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  back: { ...typography.body, color: colors.primary[600], fontWeight: '600' },
  navTitle: { ...typography.caption, fontWeight: '600', flex: 1, textAlign: 'center' },
  gallery: { backgroundColor: colors.surface },
  image: { width: WIDTH, height: WIDTH * 0.9 },
  ph: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary[50] },
  angleBar: { padding: spacing.md, gap: 8 },
  angleLabel: { ...typography.caption, color: colors.text.secondary },
  thumb: { width: 48, height: 48, borderRadius: 8, overflow: 'hidden', borderWidth: 2, borderColor: 'transparent' },
  thumbActive: { borderColor: colors.primary[600] },
  body: { padding: spacing.lg, gap: 6 },
  typePill: {
    alignSelf: 'flex-start',
    backgroundColor: colors.primary[50],
    borderRadius: radius.full,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  typeText: { ...typography.label, color: colors.primary[700] },
  name: { ...typography.hero, color: colors.text.primary },
  price: { ...typography.title, color: colors.primary[700] },
  meta: { ...typography.caption, color: colors.text.secondary },
  vendor: { ...typography.body, color: colors.primary[600], fontWeight: '600', marginTop: 4 },
  block: { marginTop: spacing.lg, gap: 6 },
  blockTitle: { ...typography.subtitle, color: colors.text.primary },
  desc: { ...typography.body, color: colors.text.secondary },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.lg,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
});
