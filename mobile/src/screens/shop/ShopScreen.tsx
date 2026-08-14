import React, { useEffect, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ProductCard } from '../../components/product/ProductCard';
import { SearchBar } from '../../components/home/SearchBar';
import { Loading } from '../../components/ui/Loading';
import { EmptyState } from '../../components/ui/EmptyState';
import { fetchStorefrontFeed, searchProducts } from '../../services/wmpc.service';
import type { Product } from '../../types';
import { colors, spacing, typography } from '../../theme/tokens';

export function ShopScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const [q, setQ] = useState(route.params?.name ? String(route.params.name) : '');
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  async function load(query?: string) {
    setLoading(true);
    try {
      if (query?.trim()) {
        setProducts(await searchProducts(query.trim()));
      } else {
        setProducts(await fetchStorefrontFeed(24));
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const initial = route.params?.category || route.params?.name || (route.params?.deals ? 'deals' : '');
    if (initial) setQ(String(initial));
    load(initial ? String(initial) : undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text style={styles.title}>Shop</Text>
        <SearchBar value={q} onChangeText={setQ} onSubmit={() => load(q)} imageEnabled={false} voiceEnabled={false} />
      </View>
      {loading ? (
        <Loading />
      ) : (
        <FlatList
          data={products}
          keyExtractor={(p) => String(p.id)}
          numColumns={2}
          columnWrapperStyle={{ gap: spacing.md, paddingHorizontal: spacing.lg }}
          contentContainerStyle={{ gap: spacing.md, paddingVertical: spacing.lg, paddingBottom: 100 }}
          ListEmptyComponent={<EmptyState icon="🔎" title="No products found" message="Try another search." />}
          renderItem={({ item }) => (
            <ProductCard
              product={item}
              width={(require('react-native').Dimensions.get('window').width - spacing.lg * 2 - spacing.md) / 2}
              onPress={() => navigation.navigate('Product', { id: item.id })}
            />
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  header: {
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingBottom: spacing.md,
    gap: spacing.sm,
  },
  title: { ...typography.title, paddingHorizontal: spacing.lg, paddingTop: spacing.md },
});
