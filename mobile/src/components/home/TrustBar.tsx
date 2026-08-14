import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '../../theme/tokens';

const ITEMS = [
  { icon: '🚚', title: 'Fast Delivery', sub: 'Across Nigeria' },
  { icon: '🔒', title: 'Secure Payments', sub: '100% Protected' },
  { icon: '💰', title: 'Customer Wallet', sub: 'Pay & Save More' },
  { icon: '↩️', title: 'Easy Returns', sub: '7-Day Return' },
  { icon: '💬', title: 'Vendor Support', sub: "We're Here to Help" },
  { icon: '✅', title: 'Quality Guarantee', sub: 'Best Products Only' },
];

export function TrustBar() {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {ITEMS.map((it) => (
        <View key={it.title} style={styles.item}>
          <Text style={styles.icon}>{it.icon}</Text>
          <View>
            <Text style={styles.title}>{it.title}</Text>
            <Text style={styles.sub}>{it.sub}</Text>
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { paddingHorizontal: spacing.lg, gap: spacing.sm },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    minWidth: 160,
  },
  icon: { fontSize: 18 },
  title: { ...typography.caption, fontWeight: '700', color: colors.text.primary },
  sub: { ...typography.caption, color: colors.text.secondary, fontSize: 10 },
});
