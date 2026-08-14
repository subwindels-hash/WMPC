import React from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { HomeLiveStream } from '../../types';
import { colors, radius, shadows, spacing, typography } from '../../theme/tokens';
import { formatViewers } from '../../utils/format';

export function LiveNowRow({
  streams,
  onWatch,
}: {
  streams: HomeLiveStream[];
  onWatch?: (s: HomeLiveStream) => void;
}) {
  if (!streams.length) return null;
  return (
    <View>
      <View style={styles.header}>
        <Text style={styles.title}>🔴 Live Now</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {streams.map((s) => (
          <Pressable key={s.id} onPress={() => onWatch?.(s)} style={styles.card}>
            <View style={styles.thumbWrap}>
              {s.thumbnail_url ? (
                <Image source={{ uri: s.thumbnail_url }} style={styles.thumb} />
              ) : (
                <View style={[styles.thumb, styles.ph]} />
              )}
              <View style={styles.liveBadge}>
                <Text style={styles.liveText}>LIVE</Text>
              </View>
              <View style={styles.viewers}>
                <Text style={styles.viewersText}>{formatViewers(s.viewer_count)} watching</Text>
              </View>
            </View>
            <Text numberOfLines={2} style={styles.streamTitle}>
              {s.title}
            </Text>
            <Text numberOfLines={1} style={styles.vendor}>
              {s.vendor?.vendor_profile?.business_name ?? 'WMPC Live'}
            </Text>
            <Text style={styles.watch}>Watch Now →</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: spacing.lg, marginBottom: spacing.sm },
  title: { ...typography.subtitle, color: colors.text.primary },
  row: { paddingHorizontal: spacing.lg, gap: spacing.md },
  card: {
    width: 200,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    ...shadows.card,
  },
  thumbWrap: { height: 110, backgroundColor: '#111' },
  thumb: { width: '100%', height: '100%' },
  ph: { backgroundColor: colors.primary[900] },
  liveBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    backgroundColor: colors.live,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  liveText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  viewers: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  viewersText: { color: '#fff', fontSize: 10 },
  streamTitle: { ...typography.caption, fontWeight: '700', color: colors.text.primary, padding: spacing.sm, paddingBottom: 2 },
  vendor: { ...typography.caption, color: colors.text.secondary, paddingHorizontal: spacing.sm },
  watch: { ...typography.caption, fontWeight: '700', color: colors.primary[600], padding: spacing.sm, paddingTop: 4 },
});
