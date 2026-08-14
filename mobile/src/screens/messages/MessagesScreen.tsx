import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { useAppSelector } from '../../store';
import { colors, spacing, typography } from '../../theme/tokens';

export function MessagesScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const user = useAppSelector((s) => s.auth.user);

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text style={styles.title}>Messages</Text>
        <Text style={styles.sub}>Customer ↔ Vendor · Support · AI Care · Order threads</Text>
      </View>
      {!user ? (
        <EmptyState icon="💬" title="Sign in to message" actionLabel="Sign in" onAction={() => navigation.navigate('Auth')} />
      ) : (
        <View style={styles.body}>
          <EmptyState
            icon="💬"
            title="Your WMPC inbox"
            message="Conversations use the same Communication Hub as web. AI Customer Care (200 agents) is available below."
          />
          <Button title="🤖 Talk to AI Customer Care" onPress={() => navigation.navigate('Support')} />
        </View>
      )}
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
  body: { padding: spacing.lg, gap: spacing.md },
});
