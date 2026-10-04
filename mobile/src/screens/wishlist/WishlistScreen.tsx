import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EmptyState } from '../../components/ui/EmptyState';
import { Loading } from '../../components/ui/Loading';
import { fetchWishlist, removeFromWishlist, WishlistEntry } from '../../services/wmpc.service';
import { useAppDispatch, useAppSelector } from '../../store';
import { addToCart } from '../../store/cartSlice';
import { colors, radius, spacing, typography } from '../../theme/tokens';
import { formatNaira } from '../../utils/format';

/**
 * Customer Marketplace Experience §28 — wishlist on mobile.
 * Reads and writes the SAME /wishlist endpoints as the web storefront, so
 * the list a customer builds on the web is the list they see here.
 */
export function WishlistScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const dispatch = useAppDispatch();
  const user = useAppSelector((s) => s.auth.user);
  const [items, setItems] = useState<WishlistEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    setItems(await fetchWishlist());
  }, [user]);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    load().finally(() => setLoading(false));
  }, [user, load]);

  const remove = useCallback(
    async (productId: number) => {
      setBusyId(productId);
      const ok = await removeFromWishlist(productId);
      if (ok) setItems((current) => current.filter((item) => item.product_id !== productId));
      setBusyId(null);
    },
    []
  );

  if (!user) {
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <Text style={styles.title}>Wishlist</Text>
        <EmptyState
          icon="❤️"
          title="Sign in to view your wishlist"
          message="Your saved products follow you across web and mobile."
          actionLabel="Sign in"
          onAction={() => navigation.navigate('Auth')}
        />
      </View>
    );
  }

  if (loading) return <Loading label="Loading wishlist…" />;

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <Text style={styles.title}>Wishlist</Text>
      <FlatList
        data={items}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={items.length === 0 ? styles.grow : styles.list}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
          />
        }
        ListEmptyComponent={
          <EmptyState
            icon="❤️"
            title="Nothing saved yet"
            message="Tap the heart on any product to keep it here."
            actionLabel="Browse products"
            onAction={() => navigation.navigate('MainTabs', { screen: 'Shop' })}
          />
        }
        renderItem={({ item }) => {
          const price = Number(item.product?.price ?? 0);
          return (
            <View style={styles.card}>
              <Pressable
                style={styles.cardMain}
                onPress={() => navigation.navigate('Product', { id: item.product_id })}
              >
                <Text style={styles.name} numberOfLines={2}>
                  {item.product?.name ?? `Product #${item.product_id}`}
                </Text>
                <Text style={styles.price}>{formatNaira(price)}</Text>
              </Pressable>
              <View style={styles.actions}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Move to cart"
                  style={styles.primaryAction}
                  onPress={() => {
                    if (!item.product) return;
                    dispatch(
                      addToCart({
                        productId: item.product_id,
                        vendorId: item.product.vendor_id ?? 0,
                        vendorName: item.product.vendor?.business_name ?? 'WMPC vendor',
                        name: item.product.name,
                        price,
                        quantity: 1,
                        image: item.product.images?.[0]?.url,
                      })
                    );
                    void remove(item.product_id);
                  }}
                >
                  <Text style={styles.primaryActionText}>Move to cart</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Remove from wishlist"
                  disabled={busyId === item.product_id}
                  style={styles.secondaryAction}
                  onPress={() => void remove(item.product_id)}
                >
                  <Text style={styles.secondaryActionText}>
                    {busyId === item.product_id ? 'Removing…' : 'Remove'}
                  </Text>
                </Pressable>
              </View>
            </View>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  grow: { flexGrow: 1 },
  list: { padding: spacing.lg, gap: spacing.md },
  title: { ...typography.hero, color: colors.text.primary, paddingHorizontal: spacing.lg, paddingTop: spacing.md },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  cardMain: { gap: spacing.xs },
  name: { ...typography.body, color: colors.text.primary, fontWeight: '600' },
  price: { ...typography.body, color: colors.text.primary },
  actions: { flexDirection: 'row', gap: spacing.sm },
  primaryAction: { backgroundColor: colors.primary[600], borderRadius: radius.md, paddingVertical: spacing.sm, paddingHorizontal: spacing.lg },
  primaryActionText: { ...typography.caption, color: '#fff', fontWeight: '700' },
  secondaryAction: { borderRadius: radius.md, paddingVertical: spacing.sm, paddingHorizontal: spacing.lg, borderWidth: 1, borderColor: colors.border },
  secondaryActionText: { ...typography.caption, color: colors.text.secondary, fontWeight: '600' },
});
