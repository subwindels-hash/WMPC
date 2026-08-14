import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { useAppSelector } from '../../store';
import { colors, spacing, typography } from '../../theme/tokens';

const ACTIONS = [
  { title: 'Add / edit products', body: 'Manage physical, digital, services, tickets, courses & more.', route: 'VendorProducts' },
  { title: 'Inventory', body: 'Stock levels sync with the WMPC catalog.', route: 'VendorInventory' },
  { title: 'Orders', body: 'Fulfill multi-channel orders (web, mobile, Telegram, WhatsApp).', route: 'VendorOrders' },
  { title: 'Earnings & settlement', body: 'Pending / available balance via existing settlement engine (T+1 / T+7 rules).', route: 'VendorSettlement' },
  { title: 'Livestreams', body: 'Go live and attach products to sell in real time.', route: 'VendorLive' },
  { title: '360° / 3D media', body: 'Capture multi-angle product media for richer listings.', route: 'VendorMedia' },
  { title: 'Affiliate settings', body: 'Commission % and product eligibility.', route: 'VendorAffiliate' },
  { title: 'Messages', body: 'Respond to customers from the Communication Hub.', route: 'Messages' },
  { title: 'Analytics', body: 'Sales, views and conversion from WMPC analytics.', route: 'VendorAnalytics' },
];

export function VendorScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const user = useAppSelector((s) => s.auth.user);
  const isVendor = user?.roleName === 'VENDOR' || user?.roleName === 'ADMIN' || user?.roleName === 'SUPER_ADMIN';

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text style={styles.title}>Vendor Center</Text>
        <Text style={styles.sub}>
          {user?.vendorProfile?.businessName || 'WMPC Vendor'} · same backend as web vendor dashboard
        </Text>
      </View>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: 100 }}>
        {!user ? (
          <Card>
            <Text style={styles.cardTitle}>Sign in as a vendor</Text>
            <Text style={styles.cardBody}>Vendor tools require a WMPC vendor account.</Text>
            <Button title="Sign in" onPress={() => navigation.navigate('Auth')} style={{ marginTop: 12 }} />
          </Card>
        ) : !isVendor ? (
          <Card>
            <Text style={styles.cardTitle}>Become a vendor</Text>
            <Text style={styles.cardBody}>
              Open the web Vendor onboarding or register with role VENDOR. Mobile reuses the same KYC / store
              creation flows — no second vendor system.
            </Text>
          </Card>
        ) : null}

        {ACTIONS.map((a) => (
          <Card key={a.title}>
            <Text style={styles.cardTitle}>{a.title}</Text>
            <Text style={styles.cardBody}>{a.body}</Text>
            <Button
              title="Open"
              size="sm"
              variant="secondary"
              style={{ marginTop: 10, alignSelf: 'flex-start' }}
              onPress={() => navigation.navigate(a.route)}
            />
          </Card>
        ))}
      </ScrollView>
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
  sub: { ...typography.caption, color: colors.text.secondary },
  cardTitle: { ...typography.subtitle },
  cardBody: { ...typography.body, color: colors.text.secondary, marginTop: 4 },
});
