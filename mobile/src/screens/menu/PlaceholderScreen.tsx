import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing, typography } from '../../theme/tokens';

/** Lightweight shell for secondary destinations that call existing WMPC modules. */
export function PlaceholderScreen({ title, body }: { title?: string; body?: string }) {
  const insets = useSafeAreaInsets();
  const route = useRoute<any>();
  const heading = title || route.name || 'WMPC';
  return (
    <View style={[styles.root, { paddingTop: insets.top + 16 }]}>
      <Text style={styles.title}>{heading}</Text>
      <Text style={styles.body}>
        {body ||
          'This section connects to the existing WMPC backend module. UI is wired for navigation, deep links and feature flags; full native polish continues in later sessions without duplicating services.'}
      </Text>
      <Text style={styles.note}>Client: mobile · Same account · Same catalog · Same wallet · Same orders</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background, padding: spacing.xl, gap: spacing.md },
  title: { ...typography.hero, color: colors.text.primary },
  body: { ...typography.body, color: colors.text.secondary },
  note: { ...typography.caption, color: colors.text.muted, marginTop: spacing.xl },
});
