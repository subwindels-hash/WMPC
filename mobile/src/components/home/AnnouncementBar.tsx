import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { HomeAnnouncement } from '../../types';
import { colors, spacing, typography } from '../../theme/tokens';

export function AnnouncementBar({
  announcement,
  onPress,
}: {
  announcement: HomeAnnouncement | null;
  onPress?: () => void;
}) {
  if (!announcement) return null;
  return (
    <Pressable onPress={onPress} style={styles.bar} accessibilityRole="button">
      <Text style={styles.icon}>{announcement.icon ?? '🎉'}</Text>
      <View style={styles.textWrap}>
        <Text numberOfLines={1} style={styles.title}>
          {announcement.title}
        </Text>
        <Text numberOfLines={1} style={styles.message}>
          {announcement.message}
        </Text>
      </View>
      <Text style={styles.cta}>Shop Now →</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: colors.primary[700],
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm + 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  icon: { fontSize: 16 },
  textWrap: { flex: 1 },
  title: { ...typography.caption, fontWeight: '700', color: '#fff' },
  message: { ...typography.caption, color: 'rgba(255,255,255,0.85)' },
  cta: { ...typography.caption, fontWeight: '700', color: '#fdba74' },
});
