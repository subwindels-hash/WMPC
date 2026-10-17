import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input } from '../../components/ui/Input';
import { Loading } from '../../components/ui/Loading';
import {
  adjustProductInventory,
  fetchAffiliatePrograms,
  fetchOrders,
  fetchProductInventory,
  fetchProductMedia,
  fetchVendorAnalyticsDashboard,
  fetchVendorCommissionSummary,
  fetchVendorLiveStreams,
  fetchVendorProducts,
  fetchVendorSettlements,
} from '../../services/wmpc.service';
import type { HomeLiveStream, OrderSummary, Product } from '../../types';
import { colors, radius, spacing, typography } from '../../theme/tokens';
import { formatDate, formatNaira } from '../../utils/format';

export function VendorProductsScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const items = await fetchVendorProducts();
    setProducts(items);
  }, []);

  useEffect(() => {
    setLoading(true);
    load().finally(() => setLoading(false));
  }, [load]);

  if (loading) return <Loading />;

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <FlatList
        data={products}
        keyExtractor={(p) => String(p.id)}
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm, paddingBottom: 80 }}
        ListHeaderComponent={
          <Card>
            <Text style={styles.title}>Vendor Product Catalog</Text>
            <Text style={styles.caption}>
              Supports all 14 Unified Commerce Product types (Physical, Digital, Services, Tickets, Courses, Subscriptions, Bookings, Bundles, Livestock & more).
            </Text>
          </Card>
        }
        renderItem={({ item }) => (
          <Pressable style={styles.rowCard} onPress={() => navigation.navigate('Product', { id: item.id })}>
            <View style={{ flex: 1 }}>
              <Text style={styles.itemTitle}>{item.name}</Text>
              <Text style={styles.caption}>{item.product_type || 'PHYSICAL'} · Stock: {item.stock}</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={styles.price}>{formatNaira(item.price, item.currency)}</Text>
              <Text style={styles.badge}>{item.status}</Text>
            </View>
          </Pressable>
        )}
      />
    </View>
  );
}

export function VendorInventoryScreen() {
  const insets = useSafeAreaInsets();
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [delta, setDelta] = useState('5');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const list = await fetchVendorProducts();
    setProducts(list);
    if (list[0] && !selectedId) {
      setSelectedId(list[0].id);
      await fetchProductInventory(list[0].id);
    }
  }, [selectedId]);

  useEffect(() => {
    setLoading(true);
    load().finally(() => setLoading(false));
  }, [load]);

  const onAdjust = async (productId: number) => {
    const amount = Number(delta) || 0;
    if (!amount) return;
    await adjustProductInventory(productId, amount, 'Mobile vendor stock adjustment');
    setProducts((prev) => prev.map((p) => (p.id === productId ? { ...p, stock: Math.max(0, (p.stock || 0) + amount) } : p)));
    setStatusMsg(`Adjusted stock by ${amount > 0 ? `+${amount}` : amount} for product #${productId}`);
  };

  if (loading) return <Loading />;

  return (
    <ScrollView style={[styles.root, { paddingTop: insets.top }]} contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}>
      <Card>
        <Text style={styles.title}>Stock & Inventory Control</Text>
        <Text style={styles.caption}>Synchronized with the authoritative WMPC ProductInventory ledger.</Text>
        <View style={{ marginTop: spacing.sm }}>
          <Input label="Adjustment quantity (+/-)" value={delta} onChangeText={setDelta} keyboardType="numeric" />
        </View>
        {statusMsg ? <Text style={[styles.badge, { marginTop: spacing.sm }]}>{statusMsg}</Text> : null}
      </Card>
      {products.map((item) => (
        <Card key={item.id}>
          <View style={styles.rowBetween}>
            <View style={{ flex: 1 }}>
              <Text style={styles.itemTitle}>{item.name}</Text>
              <Text style={styles.caption}>Available stock: {item.stock} units</Text>
            </View>
            <Button title="Apply Δ" size="sm" onPress={() => onAdjust(item.id)} />
          </View>
        </Card>
      ))}
    </ScrollView>
  );
}

export function VendorOrdersScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const list = await fetchOrders({ limit: 30 });
    setOrders(list);
  }, []);

  useEffect(() => {
    setLoading(true);
    load().finally(() => setLoading(false));
  }, [load]);

  if (loading) return <Loading />;

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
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
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm }}
        ListEmptyComponent={<EmptyState icon="📦" title="No incoming vendor orders" message="Multi-channel orders from web, mobile, Telegram and WhatsApp appear here." />}
        renderItem={({ item }) => (
          <Pressable style={styles.rowCard} onPress={() => navigation.navigate('OrderDetail', { id: item.id })}>
            <View style={{ flex: 1 }}>
              <Text style={styles.itemTitle}>#{item.order_number}</Text>
              <Text style={styles.caption}>{formatDate(item.created_at)}</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={styles.badge}>{item.status}</Text>
              <Text style={styles.price}>{formatNaira(item.total_amount, item.currency)}</Text>
            </View>
          </Pressable>
        )}
      />
    </View>
  );
}

export function VendorSettlementScreen() {
  const insets = useSafeAreaInsets();
  const [settlements, setSettlements] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchVendorSettlements()
      .then(setSettlements)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Loading />;

  return (
    <ScrollView style={[styles.root, { paddingTop: insets.top }]} contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}>
      <Card>
        <Text style={styles.title}>Vendor Settlement & Payouts</Text>
        <Text style={styles.caption}>
          Settlement windows follow the 12-gate eligibility engine (Food & Digital: T+1, Physical goods: T+7 after confirmed delivery).
        </Text>
      </Card>
      {settlements.length === 0 ? (
        <EmptyState icon="🏦" title="No settlement batches yet" message="Completed escrow releases automatically queue into your next eligible settlement batch." />
      ) : (
        settlements.map((s, idx) => (
          <Card key={s.id ?? idx}>
            <View style={styles.rowBetween}>
              <Text style={styles.itemTitle}>Settlement #{s.id ?? idx + 1}</Text>
              <Text style={styles.badge}>{s.status || 'ELIGIBLE'}</Text>
            </View>
            <Text style={styles.price}>{formatNaira(s.net_amount ?? s.gross_amount ?? 0, s.currency)}</Text>
            <Text style={styles.caption}>Scheduled: {formatDate(s.scheduled_at || s.created_at)}</Text>
          </Card>
        ))
      )}
    </ScrollView>
  );
}

export function VendorLiveScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const [streams, setStreams] = useState<HomeLiveStream[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchVendorLiveStreams()
      .then(setStreams)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Loading />;

  return (
    <ScrollView style={[styles.root, { paddingTop: insets.top }]} contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}>
      <Card>
        <Text style={styles.title}>Vendor Livestream Studio</Text>
        <Text style={styles.caption}>Broadcast live shopping sessions and pin catalog products for instant checkout.</Text>
      </Card>
      {streams.map((stream) => (
        <Card key={stream.id}>
          <View style={styles.rowBetween}>
            <View style={{ flex: 1 }}>
              <Text style={styles.itemTitle}>{stream.title}</Text>
              <Text style={styles.caption}>{stream.status} · {stream.viewer_count} viewers</Text>
            </View>
            <Button title="Open Player" size="sm" onPress={() => navigation.navigate('LivePlayer', { id: stream.id })} />
          </View>
        </Card>
      ))}
    </ScrollView>
  );
}

export function VendorMediaScreen() {
  const insets = useSafeAreaInsets();
  const [productId, setProductId] = useState('1');
  const [media, setMedia] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const loadMedia = useCallback(async (id: number) => {
    setLoading(true);
    const items = await fetchProductMedia(id);
    setMedia(items);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadMedia(1);
  }, [loadMedia]);

  return (
    <ScrollView style={[styles.root, { paddingTop: insets.top }]} contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}>
      <Card>
        <Text style={styles.title}>360° / 3D Product Media Pipeline</Text>
        <Text style={styles.caption}>
          Inspect multi-angle 360° frames (front, back, left, right, top, bottom), 3D GLB/USDZ models, and AR assets attached to your products.
        </Text>
        <View style={{ marginTop: spacing.sm, gap: spacing.sm }}>
          <Input label="Product ID" value={productId} onChangeText={setProductId} keyboardType="numeric" />
          <Button title="Load Media Assets" size="sm" onPress={() => loadMedia(Number(productId) || 1)} loading={loading} />
        </View>
      </Card>
      {media.length === 0 ? (
        <Card>
          <Text style={styles.itemTitle}>Ready for 360° capture</Text>
          <Text style={styles.caption}>No external media rows returned for Product #{productId}. Upload 360° frames or 3D models from your catalog editor.</Text>
        </Card>
      ) : (
        media.map((m, idx) => (
          <Card key={m.id ?? idx}>
            <Text style={styles.itemTitle}>{m.media_type || 'IMAGE_360'} · #{m.id ?? idx + 1}</Text>
            <Text style={styles.caption}>{m.url || m.file_url}</Text>
          </Card>
        ))
      )}
    </ScrollView>
  );
}

export function VendorAffiliateScreen() {
  const insets = useSafeAreaInsets();
  const [programs, setPrograms] = useState<any[]>([]);
  const [summary, setSummary] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([fetchAffiliatePrograms(), fetchVendorCommissionSummary()])
      .then(([progs, sum]) => {
        setPrograms(progs);
        setSummary(sum);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Loading />;

  return (
    <ScrollView style={[styles.root, { paddingTop: insets.top }]} contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}>
      <Card>
        <Text style={styles.title}>Vendor Affiliate & Commission Controls</Text>
        <Text style={styles.caption}>
          Configure store-wide and per-product affiliate commission rules. All payouts settle through the double-entry Wallet & Escrow ledger.
        </Text>
        {summary ? (
          <View style={{ marginTop: spacing.sm }}>
            <Text style={styles.price}>Total Commission Volume: {formatNaira(summary.totalCommission ?? 0)}</Text>
          </View>
        ) : null}
      </Card>
      {programs.length === 0 ? (
        <EmptyState icon="🔗" title="No active affiliate programs" message="Enable your store affiliate program to let creators promote your products." />
      ) : (
        programs.map((prog, idx) => (
          <Card key={prog.id ?? idx}>
            <Text style={styles.itemTitle}>{prog.name || `Program #${prog.id}`}</Text>
            <Text style={styles.caption}>Commission rate: {prog.commission_rate ?? prog.default_rate ?? 10}%</Text>
          </Card>
        ))
      )}
    </ScrollView>
  );
}

export function VendorAnalyticsScreen() {
  const insets = useSafeAreaInsets();
  const [dashboard, setDashboard] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchVendorAnalyticsDashboard()
      .then(setDashboard)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Loading />;

  return (
    <ScrollView style={[styles.root, { paddingTop: insets.top }]} contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}>
      <Card>
        <Text style={styles.title}>Vendor Analytics & Performance</Text>
        <Text style={styles.caption}>Unified cross-channel metrics across Web, iOS, Android, Telegram and WhatsApp.</Text>
      </Card>
      <View style={styles.statsGrid}>
        <Card style={styles.statBox}>
          <Text style={styles.caption}>Total Revenue</Text>
          <Text style={styles.price}>{formatNaira(dashboard?.totalRevenue ?? dashboard?.revenue ?? 0)}</Text>
        </Card>
        <Card style={styles.statBox}>
          <Text style={styles.caption}>Total Orders</Text>
          <Text style={styles.price}>{dashboard?.totalOrders ?? dashboard?.ordersCount ?? 0}</Text>
        </Card>
      </View>
      <Card>
        <Text style={styles.itemTitle}>Channel Attribution</Text>
        <Text style={styles.caption}>
          Mobile events tagged with channel=&quot;mobile&quot; automatically attribute views, clicks and conversions to your vendor profile.
        </Text>
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  title: { ...typography.title, color: colors.text.primary },
  itemTitle: { ...typography.body, fontWeight: '700', color: colors.text.primary },
  caption: { ...typography.caption, color: colors.text.secondary, marginTop: 2 },
  price: { ...typography.subtitle, fontWeight: '700', color: colors.primary[700] },
  badge: { ...typography.caption, fontWeight: '700', color: colors.primary[600] },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  statsGrid: { flexDirection: 'row', gap: spacing.md },
  statBox: { flex: 1 },
});
