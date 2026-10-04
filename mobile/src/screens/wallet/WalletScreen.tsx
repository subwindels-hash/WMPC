import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { Loading } from '../../components/ui/Loading';
import {
  fetchPaymentTransactions,
  fetchWallet,
  fetchWalletTransactions,
} from '../../services/wmpc.service';
import type { PaymentTransaction } from '../../services/wmpc.service';
import { useAppSelector } from '../../store';
import type { WalletSummary, WalletTransaction } from '../../types';
import { colors, radius, spacing, typography } from '../../theme/tokens';
import { formatDate, formatNaira } from '../../utils/format';

export function WalletScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const user = useAppSelector((s) => s.auth.user);
  const [wallet, setWallet] = useState<WalletSummary | null>(null);
  const [txns, setTxns] = useState<WalletTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [payments, setPayments] = useState<PaymentTransaction[]>([]);
  // §31 vs §32 — two separate ledgers, shown side by side but never merged.
  const [tab, setTab] = useState<'WALLET' | 'PAYMENTS'>('WALLET');

  const load = useCallback(async () => {
    if (!user) return;
    const [w, t, p] = await Promise.all([
      fetchWallet(),
      fetchWalletTransactions(),
      fetchPaymentTransactions(),
    ]);
    setWallet(w);
    setTxns(t);
    setPayments(p);
  }, [user]);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    load().finally(() => setLoading(false));
  }, [user, load]);

  if (!user) {
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <Header />
        <EmptyState
          icon="💰"
          title="Sign in to view wallet"
          message="Your WMPC wallet is the same across web and mobile."
          actionLabel="Sign in"
          onAction={() => navigation.navigate('Auth')}
        />
      </View>
    );
  }

  if (loading) return <Loading label="Loading wallet…" />;

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <Header />
      <FlatList
        data={tab === 'WALLET' ? txns : payments}
        keyExtractor={(t) => `${tab}-${t.id}`}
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
          <View style={styles.balanceCard}>
            <Text style={styles.balanceLabel}>Available balance</Text>
            <Text style={styles.balance}>
              {formatNaira(wallet?.available_balance ?? wallet?.balance ?? 0, wallet?.currency)}
            </Text>
            <View style={styles.row}>
              <MiniStat label="Pending" value={formatNaira(wallet?.pending_balance ?? 0)} />
              <MiniStat label="Total" value={formatNaira(wallet?.balance ?? 0)} />
            </View>
            <Text style={styles.note}>Powered by the WMPC ledger — not a separate mobile wallet.</Text>
            <View style={styles.tabs}>
              {(['WALLET', 'PAYMENTS'] as const).map((t) => (
                <Pressable
                  key={t}
                  onPress={() => setTab(t)}
                  style={[styles.tab, tab === t && styles.tabActive]}
                >
                  <Text style={[styles.tabLabel, tab === t && styles.tabLabelActive]}>
                    {t === 'WALLET' ? 'Wallet ledger' : 'Payments'}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        }
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm, paddingBottom: 100 }}
        ListEmptyComponent={
          <EmptyState
            icon="🧾"
            title={tab === 'WALLET' ? 'No wallet transactions yet' : 'No payments yet'}
          />
        }
        renderItem={({ item }: { item: any }) =>
          tab === 'WALLET' ? (
            <View style={styles.txn}>
              <View style={{ flex: 1 }}>
                <Text style={styles.txnType}>{item.type}</Text>
                <Text style={styles.txnDesc}>{item.description || formatDate(item.created_at)}</Text>
              </View>
              <Text style={styles.txnAmt}>{formatNaira(item.amount)}</Text>
            </View>
          ) : (
            <View style={styles.txn}>
              <View style={{ flex: 1 }}>
                <Text style={styles.txnType}>
                  {item.gateway}
                  {item.order_id ? ` · Order #${item.order_id}` : ' · Wallet top-up'}
                </Text>
                <Text style={styles.txnDesc}>
                  {item.status} · {formatDate(item.created_at)}
                </Text>
              </View>
              <Text style={styles.txnAmt}>{formatNaira(item.amount, item.currency)}</Text>
            </View>
          )
        }
      />
    </View>
  );
}

function Header() {
  return (
    <View style={styles.header}>
      <Text style={styles.title}>Wallet</Text>
    </View>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.mini}>
      <Text style={styles.miniLabel}>{label}</Text>
      <Text style={styles.miniValue}>{value}</Text>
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
  tabs: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  tab: {
    paddingVertical: 6,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.15)',
  },
  tabActive: { backgroundColor: '#fff' },
  tabLabel: { ...typography.caption, color: '#fff', fontWeight: '600' },
  tabLabelActive: { color: colors.primary[700] },
  balanceCard: {
    backgroundColor: colors.primary[700],
    borderRadius: radius.lg,
    padding: spacing.xl,
    marginBottom: spacing.md,
  },
  balanceLabel: { ...typography.caption, color: 'rgba(255,255,255,0.8)' },
  balance: { ...typography.hero, color: '#fff', fontSize: 28, marginVertical: 4 },
  row: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.md },
  mini: { flex: 1, backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: radius.md, padding: spacing.md },
  miniLabel: { ...typography.caption, color: 'rgba(255,255,255,0.75)' },
  miniValue: { ...typography.body, fontWeight: '700', color: '#fff' },
  note: { ...typography.caption, color: 'rgba(255,255,255,0.7)', marginTop: spacing.md },
  txn: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    alignItems: 'center',
  },
  txnType: { ...typography.body, fontWeight: '700' },
  txnDesc: { ...typography.caption, color: colors.text.secondary },
  txnAmt: { ...typography.body, fontWeight: '700', color: colors.primary[700] },
});
