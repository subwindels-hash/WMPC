import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EmptyState } from '../../components/ui/EmptyState';
import { Loading } from '../../components/ui/Loading';
import { fetchOrders } from '../../services/wmpc.service';
import { useAppSelector } from '../../store';
import type { OrderSummary } from '../../types';
import { colors, radius, spacing, typography } from '../../theme/tokens';
import { formatDate, formatNaira } from '../../utils/format';

const TABS = ['ALL', 'PENDING', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED'] as const;

export function OrdersScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const user = useAppSelector((s) => s.auth.user);
  const [tab, setTab] = useState<(typeof TABS)[number]>('ALL');
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    const list = await fetchOrders({ status: tab === 'ALL' ? undefined : tab });
    setOrders(list);
  }, [user, tab]);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    load().finally(() => setLoading(false));
  }, [user, load]);

  if (!user) {
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <Header />
        <EmptyState icon="📦" title="Sign in to view orders" actionLabel="Sign in" onAction={() => navigation.navigate('Auth')} />
      </View>
    );
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <Header />
      <FlatList
        horizontal
        data={TABS as unknown as string[]}
        keyExtractor={(t) => t}
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0, maxHeight: 48 }}
        contentContainerStyle={{ paddingHorizontal: spacing.lg, gap: 8, alignItems: 'center' }}
        renderItem={({ item }) => (
          <Pressable onPress={() => setTab(item as any)} style={[styles.tab, tab === item && styles.tabActive]}>
            <Text style={[styles.tabText, tab === item && styles.tabTextActive]}>{item}</Text>
          </Pressable>
        )}
      />
      {loading ? (
        <Loading />
      ) : (
        <FlatList
          data={orders}
          keyExtractor={(o) => String(o.id)}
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
          contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm, paddingBottom: 100 }}
          ListEmptyComponent={<EmptyState icon="📦" title="No orders yet" message="Orders from web, mobile, Telegram and WhatsApp all appear here." />}
          renderItem={({ item }) => (
            <Pressable style={styles.card} onPress={() => navigation.navigate('OrderDetail', { id: item.id })}>
              <View style={{ flex: 1 }}>
                <Text style={styles.orderNo}>#{item.order_number}</Text>
                <Text style={styles.meta}>{item.vendor?.vendor_profile?.business_name ?? 'WMPC'} · {formatDate(item.created_at)}</Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={styles.status}>{item.status}</Text>
                <Text style={styles.total}>{formatNaira(item.total_amount, item.currency)}</Text>
              </View>
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

function Header() {
  return (
    <View style={styles.header}>
      <Text style={styles.title}>My Orders</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  header: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  title: { ...typography.title },
  tab: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tabActive: { backgroundColor: colors.primary[600], borderColor: colors.primary[600] },
  tabText: { ...typography.caption, fontWeight: '600', color: colors.text.secondary },
  tabTextActive: { color: '#fff' },
  card: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  orderNo: { ...typography.body, fontWeight: '700' },
  meta: { ...typography.caption, color: colors.text.secondary },
  status: { ...typography.caption, fontWeight: '700', color: colors.primary[700] },
  total: { ...typography.body, fontWeight: '700' },
});
