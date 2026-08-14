import React, { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { useAppDispatch, useAppSelector } from '../../store';
import { clearCart, selectCartTotal } from '../../store/cartSlice';
import { createCheckout, initiatePayment, trackAnalytics } from '../../services/wmpc.service';
import { PAYMENT_METHODS } from '../../constants/config';
import { colors, radius, spacing, typography } from '../../theme/tokens';
import { formatNaira } from '../../utils/format';
import { apiErrorMessage } from '../../api/client';
import * as Linking from 'expo-linking';

export function CheckoutScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const dispatch = useAppDispatch();
  const items = useAppSelector((s) => s.cart.items);
  const location = useAppSelector((s) => s.location.location);
  const user = useAppSelector((s) => s.auth.user);
  const total = selectCartTotal(items);
  const [method, setMethod] = useState('PAYSTACK');
  const [address, setAddress] = useState(location.addressLine || '');
  const [coupon, setCoupon] = useState('');
  const [loading, setLoading] = useState(false);
  const [notes, setNotes] = useState('');

  async function placeOrder() {
    if (!user) {
      Alert.alert('Sign in required', 'Please sign in to complete checkout with your WMPC account.');
      navigation.navigate('Auth');
      return;
    }
    if (!items.length) {
      Alert.alert('Empty cart', 'Add products before checkout.');
      return;
    }
    setLoading(true);
    try {
      void trackAnalytics('CLICK', { action: 'checkout_start', total });
      const result = await createCheckout({
        items: items.map((i) => ({
          productId: i.productId,
          quantity: i.quantity,
          unitPrice: i.price,
          productName: i.name,
          vendorId: i.vendorId,
        })),
        shippingAddress: {
          country: location.country,
          state: location.state,
          city: location.city,
          line1: address || location.label,
        },
        paymentMethod: method,
        notes: [notes, coupon ? `coupon:${coupon}` : ''].filter(Boolean).join(' '),
        currency: 'NGN',
      });
      const orders = result.orders ?? [];
      const first = orders[0];
      const orderId = first?.id ?? first?.order?.id;
      if (orderId) {
        const pay = await initiatePayment(orderId);
        if (pay?.link) {
          await Linking.openURL(pay.link);
        }
      }
      dispatch(clearCart());
      void trackAnalytics('PURCHASE', { total, orders: orders.length });
      Alert.alert(
        'Order placed',
        `Created ${orders.length} order(s) via WMPC. Complete payment in the secure checkout if prompted.`,
        [{ text: 'View orders', onPress: () => navigation.navigate('Orders') }]
      );
    } catch (e) {
      Alert.alert('Checkout failed', apiErrorMessage(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text style={styles.title}>Checkout</Text>
        <Text style={styles.sub}>Secure WMPC checkout — same payment engine as web</Text>
      </View>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, paddingBottom: 120 }}>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Delivery</Text>
          <Text style={styles.meta}>
            {location.city}
            {location.state ? `, ${location.state}` : ''} · {location.country}
          </Text>
          <Input
            label="Address line"
            value={address}
            onChangeText={setAddress}
            placeholder="Street, landmark…"
          />
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Payment method</Text>
          <View style={styles.methods}>
            {PAYMENT_METHODS.map((m) => (
              <Button
                key={m.value}
                title={`${m.icon} ${m.label}`}
                size="sm"
                variant={method === m.value ? 'primary' : 'secondary'}
                onPress={() => setMethod(m.value)}
              />
            ))}
          </View>
          <Text style={styles.note}>Card details are never stored in the app. Payments use WMPC gateways.</Text>
        </View>

        <View style={styles.card}>
          <Input label="Coupon / gift card (optional)" value={coupon} onChangeText={setCoupon} />
          <Input label="Order notes" value={notes} onChangeText={setNotes} />
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Order summary</Text>
          {items.map((i) => (
            <View key={i.productId} style={styles.line}>
              <Text style={styles.lineName} numberOfLines={1}>
                {i.name} ×{i.quantity}
              </Text>
              <Text style={styles.linePrice}>{formatNaira(i.price * i.quantity)}</Text>
            </View>
          ))}
          <View style={[styles.line, { marginTop: 8 }]}>
            <Text style={styles.totalLabel}>Total</Text>
            <Text style={styles.total}>{formatNaira(total)}</Text>
          </View>
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        <Button title={`Pay ${formatNaira(total)}`} onPress={placeOrder} loading={loading} />
      </View>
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
  title: { ...typography.title, color: colors.text.primary },
  sub: { ...typography.caption, color: colors.text.secondary },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  cardTitle: { ...typography.subtitle, color: colors.text.primary },
  meta: { ...typography.body, color: colors.text.secondary },
  methods: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  note: { ...typography.caption, color: colors.text.muted },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  lineName: { ...typography.body, color: colors.text.secondary, flex: 1 },
  linePrice: { ...typography.body, fontWeight: '600' },
  totalLabel: { ...typography.subtitle },
  total: { ...typography.subtitle, color: colors.primary[700] },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    padding: spacing.lg,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
});
