import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppDispatch, useAppSelector } from '../../store';
import { logout } from '../../store/authSlice';
import { colors, radius, spacing, typography } from '../../theme/tokens';

const SECTIONS: Array<{
  title: string;
  items: Array<{ label: string; icon: string; route?: string; action?: string }>;
}> = [
  {
    title: 'Account',
    items: [
      { label: 'Profile', icon: '👤', route: 'Account' },
      { label: 'Orders', icon: '📦', route: 'Orders' },
      { label: 'Wallet', icon: '💰', route: 'Wallet' },
      { label: 'Cart', icon: '🛒', route: 'Cart' },
      { label: 'Wishlist', icon: '❤️', route: 'Wishlist' },
      { label: 'Messages', icon: '💬', route: 'Messages' },
      { label: 'Notifications', icon: '🔔', route: 'Notifications' },
    ],
  },
  {
    title: 'Commerce',
    items: [
      { label: 'Subscriptions', icon: '⭐', route: 'Subscriptions' },
      { label: 'Digital Products', icon: '📚', route: 'DigitalLibrary' },
      { label: 'Events & Tickets', icon: '🎫', route: 'Events' },
      { label: 'Bookings', icon: '📅', route: 'Bookings' },
      { label: 'Affiliate Center', icon: '🔗', route: 'Affiliate' },
      { label: 'Live Now', icon: '📺', route: 'Live' },
    ],
  },
  {
    title: 'Support',
    items: [
      { label: 'AI Customer Care', icon: '🤖', route: 'Support' },
      { label: 'Help Center', icon: '❓', route: 'Help' },
      { label: 'Delivery location', icon: '📍', route: 'Location' },
    ],
  },
  {
    title: 'Business',
    items: [
      { label: 'Vendor Center', icon: '🏪', route: 'Vendor' },
      { label: 'Admin (authorized)', icon: '🛡️', route: 'Admin' },
    ],
  },
  {
    title: 'Channels',
    items: [
      { label: 'Telegram & WhatsApp', icon: '✈️', route: 'Channels' },
      { label: 'Settings & Security', icon: '⚙️', route: 'Settings' },
      { label: 'Language & Currency', icon: '🌍', route: 'Locale' },
      { label: 'Log out', icon: '🚪', action: 'logout' },
    ],
  },
];

export function MenuScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const dispatch = useAppDispatch();
  const user = useAppSelector((s) => s.auth.user);

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text style={styles.title}>Menu</Text>
        <Text style={styles.sub}>
          {user ? `${user.firstName} ${user.lastName} · ${user.roleName}` : 'Guest — sign in for full access'}
        </Text>
      </View>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 100, gap: spacing.lg }}>
        {SECTIONS.map((section) => (
          <View key={section.title} style={styles.section}>
            <Text style={styles.sectionTitle}>{section.title}</Text>
            {section.items.map((item) => (
              <Pressable
                key={item.label}
                style={styles.row}
                onPress={() => {
                  if (item.action === 'logout') {
                    void dispatch(logout());
                    return;
                  }
                  if ((item.route === 'Account' || item.route === 'Orders' || item.route === 'Wallet') && !user) {
                    navigation.navigate('Auth');
                    return;
                  }
                  // Tab routes
                  if (item.route === 'Orders' || item.route === 'Wallet') {
                    navigation.navigate('MainTabs', { screen: item.route });
                    return;
                  }
                  navigation.navigate(item.route);
                }}
              >
                <Text style={styles.icon}>{item.icon}</Text>
                <Text style={styles.label}>{item.label}</Text>
                <Text style={styles.chev}>›</Text>
              </Pressable>
            ))}
          </View>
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
  section: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  sectionTitle: {
    ...typography.label,
    color: colors.text.muted,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: 4,
    textTransform: 'uppercase',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    gap: spacing.md,
  },
  icon: { fontSize: 18, width: 28 },
  label: { ...typography.body, flex: 1, color: colors.text.primary },
  chev: { color: colors.text.muted, fontSize: 20 },
});
