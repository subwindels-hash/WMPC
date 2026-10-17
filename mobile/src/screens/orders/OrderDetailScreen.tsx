import React, { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Loading } from '../../components/ui/Loading';
import { getOrder } from '../../services/wmpc.service';
import { colors, radius, spacing, typography } from '../../theme/tokens';
import { formatDate, formatNaira } from '../../utils/format';

export function OrderDetailScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const orderId = Number(route.params?.id || 0);
  const [order, setOrder] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!orderId) return;
    const detail = await getOrder(orderId);
    setOrder(detail);
  }, [orderId]);

  useEffect(() => {
    setLoading(true);
    load().finally(() => setLoading(false));
  }, [load]);

  if (loading) return <Loading />;

  if (!order) {
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <EmptyState
          icon="📦"
          title="Order not found"
          message="We could not load this order. Make sure you are signed in to the account that placed it."
          actionLabel="Back to Orders"
          onAction={() => navigation.goBack()}
        />
      </View>
    );
  }

  const items: any[] = Array.isArray(order.items) ? order.items : [];
  const history: any[] = Array.isArray(order.status_history) ? order.status_history : [];

  return (
    <ScrollView
      style={[styles.root, { paddingTop: insets.top }]}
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
    >
      <Card>
        <View style={styles.rowBetween}>
          <View>
            <Text style={styles.title}>Order #{order.order_number || order.id}</Text>
            <Text style={styles.caption}>Placed {formatDate(order.created_at)}</Text>
          </View>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{order.status || 'PENDING'}</Text>
          </View>
        </View>
        <View style={styles.divider} />
        <View style={styles.rowBetween}>
          <Text style={styles.label}>Vendor</Text>
          <Text style={styles.value}>
            {order.vendor?.vendor_profile?.business_name || `Vendor #${order.vendor_id || 'WMPC'}`}
          </Text>
        </View>
        <View style={styles.rowBetween}>
          <Text style={styles.label}>Payment method</Text>
          <Text style={styles.value}>{order.payment_method || 'WALLET'}</Text>
        </View>
        <View style={styles.rowBetween}>
          <Text style={styles.label}>Total</Text>
          <Text style={styles.totalValue}>{formatNaira(order.total_amount ?? 0, order.currency)}</Text>
        </View>
      </Card>

      <Card>
        <Text style={styles.sectionTitle}>Items ({items.length})</Text>
        {items.length === 0 ? (
          <Text style={styles.caption}>Order items synced on the server.</Text>
        ) : (
          items.map((item, idx) => (
            <View key={item.id ?? idx} style={styles.itemRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.itemName}>{item.product_name || item.product?.name || `Product #${item.product_id}`}</Text>
                <Text style={styles.caption}>Qty: {item.quantity ?? 1}</Text>
              </View>
              <Text style={styles.value}>{formatNaira(item.total_price ?? item.unit_price ?? 0, order.currency)}</Text>
            </View>
          ))
        )}
      </Card>

      {history.length > 0 ? (
        <Card>
          <Text style={styles.sectionTitle}>Fulfillment Timeline</Text>
          {history.map((entry, idx) => (
            <View key={entry.id ?? idx} style={styles.timelineRow}>
              <Text style={styles.value}>{entry.to_status || entry.status}</Text>
              <Text style={styles.caption}>{formatDate(entry.created_at)}</Text>
            </View>
          ))}
        </Card>
      ) : null}

      <View style={styles.actions}>
        <Button title="Contact Support" variant="secondary" onPress={() => navigation.navigate('Support')} />
        <Button title="Message Vendor" variant="primary" onPress={() => navigation.navigate('Messages')} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 },
  title: { ...typography.title, color: colors.text.primary },
  sectionTitle: { ...typography.subtitle, color: colors.text.primary, marginBottom: spacing.sm },
  caption: { ...typography.caption, color: colors.text.secondary },
  label: { ...typography.body, color: colors.text.secondary },
  value: { ...typography.body, fontWeight: '600', color: colors.text.primary },
  totalValue: { ...typography.subtitle, fontWeight: '700', color: colors.primary[700] },
  badge: {
    backgroundColor: colors.primary[50],
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
  badgeText: { ...typography.caption, fontWeight: '700', color: colors.primary[700] },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.md },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  itemName: { ...typography.body, fontWeight: '600', color: colors.text.primary },
  timelineRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  actions: { flexDirection: 'row', gap: spacing.sm },
});
