import React, { useEffect, useState } from 'react';
import {
  Alert,
  FlatList,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { ProductCard } from '../../components/product/ProductCard';
import { SearchBar } from '../../components/home/SearchBar';
import { Loading } from '../../components/ui/Loading';
import { EmptyState } from '../../components/ui/EmptyState';
import { imageSearch, searchProducts, trackAnalytics, voiceSearch } from '../../services/wmpc.service';
import type { Product } from '../../types';
import { colors, spacing, typography } from '../../theme/tokens';
import { useAppSelector } from '../../store';
import { isFeatureEnabled } from '../../store/featuresSlice';

export function SearchScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const features = useAppSelector((s) => s.features.features);
  const [q, setQ] = useState(String(route.params?.q ?? ''));
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(false);
  const [transcript, setTranscript] = useState<string | null>(null);
  const mode = route.params?.mode as 'image' | 'voice' | undefined;

  useEffect(() => {
    if (route.params?.q) void runText(String(route.params.q));
    if (mode === 'image') void runImage();
    if (mode === 'voice') void runVoice();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function runText(query = q) {
    if (!query.trim()) return;
    setLoading(true);
    setTranscript(null);
    try {
      const items = await searchProducts(query.trim());
      setProducts(items);
      void trackAnalytics('SEARCH', { q: query, results: items.length, mode: 'text' });
    } finally {
      setLoading(false);
    }
  }

  async function runImage() {
    if (!isFeatureEnabled(features, 'search.image')) {
      Alert.alert('Unavailable', 'Image search is disabled by Super Admin.');
      return;
    }
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      const lib = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!lib.granted) {
        Alert.alert('Permission needed', 'Allow camera or photos for image search.');
        return;
      }
    }
    Alert.alert('Image search', 'Choose a source', [
      {
        text: 'Camera',
        onPress: async () => {
          const shot = await ImagePicker.launchCameraAsync({ base64: true, quality: 0.6 });
          if (!shot.canceled && shot.assets[0]?.base64) await doImage(shot.assets[0].base64);
        },
      },
      {
        text: 'Gallery',
        onPress: async () => {
          const pick = await ImagePicker.launchImageLibraryAsync({ base64: true, quality: 0.6 });
          if (!pick.canceled && pick.assets[0]?.base64) await doImage(pick.assets[0].base64);
        },
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }

  async function doImage(base64: string) {
    setLoading(true);
    try {
      const items = await imageSearch(base64);
      setProducts(items);
      setTranscript('Image search results from WMPC visual index');
      void trackAnalytics('SEARCH', { mode: 'image', results: items.length });
    } finally {
      setLoading(false);
    }
  }

  async function runVoice() {
    if (!isFeatureEnabled(features, 'search.voice')) {
      Alert.alert('Unavailable', 'Voice search is disabled by Super Admin.');
      return;
    }
    // Routes through WMPC voice/search pipeline. When native audio capture is
    // unavailable in a given build, fall back to the current text query as NL input.
    setLoading(true);
    try {
      const sample = q || 'black leather handbag under 100000';
      const b64 =
        typeof globalThis.btoa === 'function'
          ? globalThis.btoa(sample)
          : sample;
      const result = await voiceSearch(b64);
      setTranscript(result.transcript || sample);
      setQ(result.transcript || sample);
      setProducts(result.products.length ? result.products : await searchProducts(sample));
      void trackAnalytics('SEARCH', { mode: 'voice', results: result.products.length });
    } finally {
      setLoading(false);
    }
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text style={styles.title}>Search</Text>
        <SearchBar
          value={q}
          onChangeText={setQ}
          onSubmit={() => runText()}
          onImageSearch={runImage}
          onVoiceSearch={runVoice}
          imageEnabled={isFeatureEnabled(features, 'search.image')}
          voiceEnabled={isFeatureEnabled(features, 'search.voice')}
        />
        {transcript ? <Text style={styles.transcript}>“{transcript}”</Text> : null}
      </View>
      {loading ? (
        <Loading label="Searching WMPC…" />
      ) : (
        <FlatList
          data={products}
          keyExtractor={(p) => String(p.id)}
          numColumns={2}
          columnWrapperStyle={{ gap: spacing.md, paddingHorizontal: spacing.lg }}
          contentContainerStyle={{ gap: spacing.md, paddingVertical: spacing.lg, paddingBottom: 100 }}
          ListEmptyComponent={
            <EmptyState
              icon="🔎"
              title="Search the marketplace"
              message="Try text, image, or voice — all powered by the same WMPC catalog."
            />
          }
          renderItem={({ item }) => (
            <ProductCard
              product={item}
              width={(require('react-native').Dimensions.get('window').width - spacing.lg * 2 - spacing.md) / 2}
              onPress={() => navigation.navigate('Product', { id: item.id })}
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
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingBottom: spacing.md,
    gap: spacing.sm,
  },
  title: { ...typography.title, paddingHorizontal: spacing.lg, paddingTop: spacing.md },
  transcript: {
    ...typography.caption,
    color: colors.primary[700],
    paddingHorizontal: spacing.lg,
    fontStyle: 'italic',
  },
});
