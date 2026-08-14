import React from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { useAppDispatch, useAppSelector } from '../../store';
import {
  groupCartByVendor,
  removeFromCart,
  selectCartCount,
  selectCartTotal,
  setQuantity,
} from '../../store/cartSlice';
import { colors, radius, spacing, typography } from '../../theme/tokens';
import { formatNaira } from '../../utils/format';

export function CartScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const dispatch = useAppDispatch();
  const items = useAppSelector((s) => s.cart.items);
  const total = selectCartTotal(items);
  const count = selectCartCount(items);
  const groups = groupCartByVendor(items);

  if (!items.length) {
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <Header title="Cart" />
        <EmptyState
          icon="🛒"
          title="Your cart is empty"
          message="Browse the marketplace and add products. Cart syncs with your WMPC account."
          actionLabel="Start shopping"
          onAction={() => navigation.navigate('Shop')}
        />
      </View>
    );
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <Header title={`Cart (${count})`} />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 140, gap: spacing.lg }}>
        {groups.map((g) => (
          <View key={g.vendorId} style={styles.vendorBlock}>
            <Text style={styles.vendorName}>🏪 {g.vendorName}</Text>
            {g.items.map((it) => (
              <View key={it.productId} style={styles.line}>
                {it.image ? (
                  <Image source={{ uri: it.image }} style={styles.thumb} />
                ) : (
                  <View style={[styles.thumb, styles.ph]} />
                )}
                <View style={{ flex: 1, gap: 4 }}>
                  <Text numberOfLines={2} style={styles.name}>
                    {it.name}
                  </Text>
                  <Text style={styles.price}>{formatNaira(it.price)}</Text>
                  <View style={styles.qtyRow}>
                    <Pressable
                      onPress={() => dispatch(setQuantity({ productId: it.productId, quantity: it.quantity - 1 }))}
                      style={styles.qtyBtn}
                    >
                      <Text>−</Text>
                    </Pressable>
                    <Text style={styles.qty}>{it.quantity}</Text>
                    <Pressable
                      onPress={() => dispatch(setQuantity({ productId: it.productId, quantity: it.quantity + 1 }))}
                      style={styles.qtyBtn}
                    >
                      <Text>+</Text>
                    </Pressable>
                    <Pressable onPress={() => dispatch(removeFromCart(it.productId))} style={{ marginLeft: 'auto' }}>
                      <Text style={styles.remove}>Remove</Text>
                    </Pressable>
                  </View>
                </View>
              </View>
            ))}
          </View>
        ))}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <View>
          <Text style={styles.totalLabel}>Subtotal</Text>
          <Text style={styles.total}>{formatNaira(total)}</Text>
        </View>
        <Button title="Checkout" onPress={() => navigation.navigate('Checkout')} style={{ minWidth: 160 }} />
      </View>
    </View>
  );
}

function Header({ title }: { title: string }) {
  return (
    <View style={styles.header}>
      <Text style={styles.headerTitle}>{title}</Text>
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
  headerTitle: { ...typography.title, color: colors.text.primary },
  vendorBlock: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.md,
  },
  vendorName: { ...typography.body, fontWeight: '700', color: colors.text.primary },
  line: { flexDirection: 'row', gap: spacing.md },
  thumb: { width: 72, height: 72, borderRadius: radius.md, backgroundColor: colors.primary[50] },
  ph: {},
  name: { ...typography.body, fontWeight: '600', color: colors.text.primary },
  price: { ...typography.body, fontWeight: '700', color: colors.primary[700] },
  qtyRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 },
  qtyBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qty: { ...typography.body, fontWeight: '700', minWidth: 20, textAlign: 'center' },
  remove: { ...typography.caption, color: colors.danger, fontWeight: '600' },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.lg,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  totalLabel: { ...typography.caption, color: colors.text.secondary },
  total: { ...typography.title, color: colors.text.primary },
});
