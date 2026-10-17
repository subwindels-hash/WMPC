import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ProductCard } from '../../components/product/ProductCard';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Loading } from '../../components/ui/Loading';
import { fetchLiveStreams, fetchStorefrontFeed, vendorsFromProducts } from '../../services/wmpc.service';
import type { HomeLiveStream, Product } from '../../types';
import { colors, radius, spacing, typography } from '../../theme/tokens';

export function VendorStoreScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const vendorId = Number(route.params?.id || 100);
  const [products, setProducts] = useState<Product[]>([]);
  const [streams, setStreams] = useState<HomeLiveStream[]>([]);
  const [following, setFollowing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const [feed, live] = await Promise.all([fetchStorefrontFeed(24), fetchLiveStreams(6)]);
    const vendorItems = feed.filter((p) => (p.vendor_id || p.vendor?.id) === vendorId);
    setProducts(vendorItems.length > 0 ? vendorItems : feed.slice(0, 6));
    setStreams(live);
  }, [vendorId]);

  useEffect(() => {
    setLoading(true);
    load().finally(() => setLoading(false));
  }, [load]);

  if (loading) return <Loading />;

  const vendorMeta = vendorsFromProducts(products)[0] ?? {
    id: vendorId,
    name: `WMPC Store #${vendorId}`,
    rating: 4.8,
    reviews: 120,
    initials: 'WS',
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <FlatList
        data={products}
        numColumns={2}
        keyExtractor={(p) => String(p.id)}
        columnWrapperStyle={{ gap: spacing.md }}
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: 80 }}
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
        ListHeaderComponent={
          <Card style={{ marginBottom: spacing.sm }}>
            <View style={styles.headerRow}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{vendorMeta.initials}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{vendorMeta.name}</Text>
                <Text style={styles.meta}>★ {vendorMeta.rating.toFixed(1)} · {vendorMeta.reviews} verified ratings</Text>
              </View>
              <Button
                title={following ? 'Following' : 'Follow'}
                size="sm"
                variant={following ? 'secondary' : 'primary'}
                onPress={() => setFollowing((f) => !f)}
              />
            </View>
            {streams.length > 0 ? (
              <View style={styles.streamBanner}>
                <Text style={styles.streamText}>🔴 Live stream available: {streams[0].title}</Text>
                <Button
                  title="Watch"
                  size="sm"
                  variant="accent"
                  onPress={() => navigation.navigate('LivePlayer', { id: streams[0].id })}
                />
              </View>
            ) : null}
          </Card>
        }
        ListEmptyComponent={<EmptyState icon="🏪" title="No products in this store yet" />}
        renderItem={({ item }) => (
          <View style={{ flex: 1 }}>
            <ProductCard product={item} onPress={() => navigation.navigate('Product', { id: item.id })} />
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    backgroundColor: colors.primary[600],
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  title: { ...typography.title, color: colors.text.primary },
  meta: { ...typography.caption, color: colors.text.secondary, marginTop: 2 },
  streamBanner: {
    marginTop: spacing.md,
    padding: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.accent[50],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  streamText: { ...typography.caption, fontWeight: '600', color: colors.accent[600], flex: 1 },
});
