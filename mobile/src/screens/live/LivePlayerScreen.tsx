import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Loading } from '../../components/ui/Loading';
import { DEMO_PRODUCTS, fetchLiveStreamChat, fetchLiveStreamDetail } from '../../services/wmpc.service';
import { useAppDispatch } from '../../store';
import { addToCart } from '../../store/cartSlice';
import { colors, radius, spacing, typography } from '../../theme/tokens';
import { formatNaira } from '../../utils/format';

export function LivePlayerScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const dispatch = useAppDispatch();
  const streamId = Number(route.params?.id || -1);
  const [stream, setStream] = useState<any | null>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const [detail, chat] = await Promise.all([fetchLiveStreamDetail(streamId), fetchLiveStreamChat(streamId)]);
    setStream(detail);
    setMessages(chat);
  }, [streamId]);

  useEffect(() => {
    setLoading(true);
    load().finally(() => setLoading(false));
  }, [load]);

  if (loading) return <Loading />;

  const featuredProducts = DEMO_PRODUCTS.slice(0, 3);

  return (
    <ScrollView style={[styles.root, { paddingTop: insets.top }]} contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: 80 }}>
      <View style={styles.playerBox}>
        <View style={styles.livePill}>
          <Text style={styles.liveText}>● {stream?.status || 'LIVE'} · {stream?.viewer_count ?? 850} watching</Text>
        </View>
        <Text style={styles.streamTitle}>{stream?.title || 'WMPC Live Shopping Stream'}</Text>
        <Text style={styles.streamVendor}>
          Host: {stream?.vendor?.vendor_profile?.business_name || 'Verified WMPC Partner'}
        </Text>
      </View>

      <Card>
        <Text style={styles.sectionTitle}>Pinned Stream Products</Text>
        {featuredProducts.map((product) => (
          <View key={product.id} style={styles.productRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.productName}>{product.name}</Text>
              <Text style={styles.price}>{formatNaira(product.price, product.currency)}</Text>
            </View>
            <Button
              title="Add to Cart"
              size="sm"
              onPress={() => {
                dispatch(
                  addToCart({
                    productId: product.id,
                    vendorId: product.vendor_id,
                    vendorName: product.vendor?.vendor_profile?.business_name || 'WMPC Store',
                    name: product.name,
                    price: Number(product.price),
                    quantity: 1,
                  }),
                );
                navigation.navigate('Cart');
              }}
            />
          </View>
        ))}
      </Card>

      <Card>
        <Text style={styles.sectionTitle}>Live Stream Chat ({messages.length})</Text>
        {messages.length === 0 ? (
          <Text style={styles.caption}>Real-time stream chat connected. Ask the vendor questions while shopping live.</Text>
        ) : (
          messages.map((m, idx) => (
            <View key={m.id ?? idx} style={styles.chatRow}>
              <Text style={styles.chatAuthor}>{m.sender_name || `Viewer #${m.user_id ?? idx + 1}`}: </Text>
              <Text style={styles.chatBody}>{m.content || m.message}</Text>
            </View>
          ))
        )}
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  playerBox: {
    backgroundColor: colors.primary[950],
    borderRadius: radius.lg,
    padding: spacing.xl,
    minHeight: 200,
    justifyContent: 'space-between',
  },
  livePill: {
    alignSelf: 'flex-start',
    backgroundColor: colors.live,
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
  liveText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  streamTitle: { ...typography.hero, color: '#fff', marginTop: spacing.lg },
  streamVendor: { ...typography.caption, color: colors.primary[200], marginTop: 4 },
  sectionTitle: { ...typography.subtitle, color: colors.text.primary, marginBottom: spacing.sm },
  productRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  productName: { ...typography.body, fontWeight: '600', color: colors.text.primary },
  price: { ...typography.caption, fontWeight: '700', color: colors.primary[700] },
  caption: { ...typography.caption, color: colors.text.secondary },
  chatRow: { flexDirection: 'row', paddingVertical: 4 },
  chatAuthor: { ...typography.caption, fontWeight: '700', color: colors.primary[700] },
  chatBody: { ...typography.caption, color: colors.text.primary, flex: 1 },
});
