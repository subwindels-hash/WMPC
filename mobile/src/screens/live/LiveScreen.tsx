import React, { useEffect, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LiveNowRow } from '../../components/home/LiveNowRow';
import { Loading } from '../../components/ui/Loading';
import { fetchLiveStreams } from '../../services/wmpc.service';
import type { HomeLiveStream } from '../../types';
import { colors, spacing, typography } from '../../theme/tokens';

export function LiveScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const [streams, setStreams] = useState<HomeLiveStream[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchLiveStreams(20)
      .then(setStreams)
      .finally(() => setLoading(false));
  }, []);

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text style={styles.title}>Live Now</Text>
        <Text style={styles.sub}>Watch · comment · buy without leaving the stream</Text>
      </View>
      {loading ? (
        <Loading />
      ) : (
        <FlatList
          data={[1]}
          keyExtractor={() => 'live'}
          contentContainerStyle={{ paddingVertical: spacing.lg, paddingBottom: 100 }}
          renderItem={() => (
            <LiveNowRow
              streams={streams}
              onWatch={(s) => navigation.navigate('LivePlayer', { id: s.id })}
            />
          )}
        />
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
});
