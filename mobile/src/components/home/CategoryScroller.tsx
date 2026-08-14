import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { ProductCategory } from '../../types';
import { colors, radius, spacing, typography } from '../../theme/tokens';

export function CategoryScroller({
  categories,
  onSelect,
  onViewAll,
}: {
  categories: ProductCategory[];
  onSelect?: (c: ProductCategory) => void;
  onViewAll?: () => void;
}) {
  return (
    <View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        <Pressable onPress={onViewAll} style={styles.item}>
          <View style={[styles.circle, { backgroundColor: colors.primary[100] }]}>
            <Text style={styles.emoji}>▦</Text>
          </View>
          <Text numberOfLines={1} style={styles.label}>
            All
          </Text>
        </Pressable>
        {categories.map((c) => (
          <Pressable key={c.id} onPress={() => onSelect?.(c)} style={styles.item}>
            <View style={styles.circle}>
              <Text style={styles.emoji}>{c.icon ?? '◈'}</Text>
            </View>
            <Text numberOfLines={1} style={styles.label}>
              {c.name}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { paddingHorizontal: spacing.lg, gap: spacing.md, paddingVertical: spacing.sm },
  item: { width: 72, alignItems: 'center', gap: 6 },
  circle: {
    width: 56,
    height: 56,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emoji: { fontSize: 22 },
  label: { ...typography.caption, color: colors.text.secondary, textAlign: 'center', width: 72 },
});
