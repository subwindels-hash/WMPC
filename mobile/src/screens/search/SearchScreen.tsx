import React, { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import {
  AppHeader,
  Screen,
  SectionHeader,
  Panel,
  ListRow,
  InlineSpinner,
} from "../../components/ui/Layout";
import { SearchInput } from "../../components/catalog/SearchInput";
import { ProductCard } from "../../components/catalog/ProductCard";
import { EmptyState, ErrorState } from "../../components/ui/EmptyState";
import { useToast } from "../../components/feedback/Toast";
import { apiErrorMessage } from "../../api/client";
import {
  autocomplete,
  clearSearchHistory,
  searchByImage,
  searchCatalog,
  searchHistory,
  trendingSearches,
} from "../../services/catalog.service";
import { colors, radius, spacing, typography } from "../../theme/tokens";
import type { RootStackParamList } from "../../navigation/types";
import type { CatalogVendorMatch, DiscoveryItem, Product } from "../../types";

type Props = NativeStackScreenProps<RootStackParamList, "Search">;

export function SearchScreen({ navigation, route }: Props) {
  const toast = useToast();
  const [query, setQuery] = useState(route.params?.initialQuery ?? "");
  const [suggestions, setSuggestions] = useState<{
    vendors: CatalogVendorMatch[];
    suggestions: string[];
  }>({
    vendors: [],
    suggestions: [],
  });
  const [trending, setTrending] = useState<string[]>([]);
  const [history, setHistory] = useState<string[]>([]);
  const [results, setResults] = useState<Product[] | null>(null);
  const [services, setServices] = useState<DiscoveryItem[]>([]);
  const [providers, setProviders] = useState<DiscoveryItem[]>([]);
  const [corrected, setCorrected] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [imageSearching, setImageSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadMeta = useCallback(async () => {
    const [trendingResult, historyResult] = await Promise.allSettled([
      trendingSearches(),
      searchHistory(),
    ]);
    if (trendingResult.status === "fulfilled")
      setTrending(trendingResult.value);
    if (historyResult.status === "fulfilled") setHistory(historyResult.value);
  }, []);

  useEffect(() => {
    void loadMeta();
  }, [loadMeta]);

  useEffect(() => {
    if (route.params?.mode === "image") {
      void pickImage();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (debounce.current) clearTimeout(debounce.current);
    if (query.trim().length < 2) {
      setSuggestions({ vendors: [], suggestions: [] });
      return;
    }
    debounce.current = setTimeout(async () => {
      try {
        setSuggestions(await autocomplete(query.trim()));
      } catch {
        setSuggestions({ vendors: [], suggestions: [] });
      }
    }, 260);
    return () => {
      if (debounce.current) clearTimeout(debounce.current);
    };
  }, [query]);

  async function runSearch(term?: string) {
    const value = (term ?? query).trim();
    if (!value) return;
    setQuery(value);
    setSearching(true);
    setError(null);
    setSuggestions({ vendors: [], suggestions: [] });
    try {
      const result = await searchCatalog({ q: value, limit: 30 });
      setResults(result.products);
      // Labelled mixed results from the SAME /search call — the product grid
      // above is unchanged, services/providers are additional groups.
      setServices(result.services);
      setProviders(result.providers);
      setCorrected(result.correctedQuery);
    } catch (err) {
      setError(apiErrorMessage(err, "Search failed"));
      setResults([]);
      setServices([]);
      setProviders([]);
      setCorrected(null);
    } finally {
      setSearching(false);
    }
  }

  async function pickImage() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      toast.info("Camera roll access is needed to search by image");
      return;
    }
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.7,
      allowsEditing: true,
    });
    if (picked.canceled || !picked.assets?.length) return;
    const asset = picked.assets[0];
    setImageSearching(true);
    setError(null);
    try {
      const products = await searchByImage(
        asset.uri,
        asset.fileName ?? "search.jpg",
        asset.mimeType ?? "image/jpeg",
      );
      setResults(products);
      setServices([]);
      setProviders([]);
      setCorrected(null);
      setQuery("");
      if (!products.length) toast.info("No matching products for that image");
    } catch (err) {
      setError(apiErrorMessage(err, "Image search failed"));
    } finally {
      setImageSearching(false);
    }
  }

  const hasSuggestions =
    suggestions.suggestions.length + suggestions.vendors.length > 0;

  return (
    <Screen edges={false}>
      <AppHeader
        title="Search"
        onBack={navigation.canGoBack() ? () => navigation.goBack() : undefined}
      />
      <View style={{ paddingHorizontal: spacing.lg }}>
        <SearchInput
          value={query}
          onChangeText={setQuery}
          onSubmit={() => runSearch()}
          onClear={() => {
            setQuery("");
            setResults(null);
            setServices([]);
            setProviders([]);
            setCorrected(null);
            setError(null);
          }}
          onImageSearch={pickImage}
          autoFocus={!route.params?.mode}
        />
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: 60 }}
      >
        {imageSearching ? (
          <View style={{ padding: spacing.xxl }}>
            <InlineSpinner label="Searching by image…" />
          </View>
        ) : null}

        {searching ? (
          <View style={{ padding: spacing.xxl }}>
            <InlineSpinner label={`Searching for “${query}”`} />
          </View>
        ) : null}

        {!searching && !imageSearching && hasSuggestions ? (
          <Panel padded={false} style={{ margin: spacing.lg }}>
            {suggestions.suggestions.slice(0, 6).map((suggestion, index) => (
              <ListRow
                key={`s-${suggestion}`}
                icon="search-outline"
                title={suggestion}
                onPress={() => runSearch(suggestion)}
                last={false}
                chevron={false}
                right={
                  <Ionicons
                    name="arrow-up-outline"
                    size={15}
                    color={colors.text.faint}
                    style={{ transform: [{ rotate: "45deg" }] }}
                  />
                }
              />
            ))}
            {suggestions.vendors.slice(0, 4).map((vendor, index) => (
              <ListRow
                key={`v-${vendor.id}`}
                icon="storefront-outline"
                title={vendor.name ?? vendor.label}
                subtitle={
                  vendor.product_count
                    ? `${vendor.product_count} products`
                    : "Vendor store"
                }
                onPress={() =>
                  navigation.navigate("VendorStore", {
                    id: vendor.id,
                    name: vendor.name ?? vendor.label,
                  })
                }
                last={index === Math.min(suggestions.vendors.length, 4) - 1}
              />
            ))}
          </Panel>
        ) : null}

        {!searching && results === null ? (
          <View style={{ padding: spacing.lg, gap: spacing.xl }}>
            {history.length ? (
              <View>
                <SectionHeader
                  title="Recent searches"
                  actionLabel="Clear"
                  onAction={async () => {
                    await clearSearchHistory().catch(() => undefined);
                    setHistory([]);
                  }}
                />
                <View style={styles.wrap}>
                  {history.slice(0, 10).map((term) => (
                    <Pressable
                      key={term}
                      onPress={() => runSearch(term)}
                      style={styles.pill}
                      accessibilityRole="button"
                    >
                      <Ionicons
                        name="time-outline"
                        size={13}
                        color={colors.text.muted}
                      />
                      <Text style={styles.pillText}>{term}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : null}
            <View>
              <SectionHeader
                title="Trending on WMPC"
                subtitle="What shoppers are searching today"
              />
              <View style={styles.wrap}>
                {trending.slice(0, 12).map((term) => (
                  <Pressable
                    key={term}
                    onPress={() => runSearch(term)}
                    style={styles.pill}
                    accessibilityRole="button"
                  >
                    <Ionicons
                      name="trending-up-outline"
                      size={13}
                      color={colors.primary[700]}
                    />
                    <Text style={styles.pillText}>{term}</Text>
                  </Pressable>
                ))}
                {!trending.length ? (
                  <Text style={styles.hint}>
                    Trending searches appear here once shoppers start searching.
                    Try a product, brand or vendor name.
                  </Text>
                ) : null}
              </View>
            </View>
            <View>
              <SectionHeader title="Search tools" />
              <Panel padded={false}>
                <ListRow
                  icon="camera-outline"
                  title="Search by image"
                  subtitle="Snap or upload a photo to find similar products"
                  onPress={pickImage}
                />
                <ListRow
                  icon="mic-outline"
                  title="Voice search"
                  subtitle="Voice search needs microphone access and the WMPC speech service"
                  onPress={() =>
                    toast.info(
                      "Voice search is not available in this build yet",
                    )
                  }
                  last
                />
                <ListRow
                  icon="sparkles-outline"
                  title="Ask the WMPC assistant"
                  subtitle="Products, services, vendors and bookings in plain words"
                  onPress={() =>
                    navigation.navigate("Assistant", {
                      screen: "SEARCH",
                      initialQuery: query.trim() || undefined,
                    })
                  }
                />
                <ListRow
                  icon="grid-outline"
                  title="Browse by category"
                  subtitle="Explore the full marketplace tree"
                  onPress={() => navigation.navigate("Categories")}
                  last
                />
              </Panel>
            </View>
          </View>
        ) : null}

        {error && !searching ? (
          <ErrorState
            title="Search unavailable"
            message={error}
            onRetry={() => runSearch()}
          />
        ) : null}

        {!searching && results !== null && results.length === 0 && !error ? (
          <EmptyState
            icon="sad-outline"
            title={`No results for “${query}”`}
            message="Check the spelling, use fewer words, or browse categories instead."
            actionLabel="Browse categories"
            onAction={() => navigation.navigate("Categories")}
            secondaryLabel="Search by image"
            onSecondary={pickImage}
          />
        ) : null}

        {!searching && !imageSearching && corrected && corrected !== query ? (
          <Text style={[styles.resultCount, { paddingTop: spacing.md }]}>
            Showing results for “{corrected}” instead of “{query}”.
          </Text>
        ) : null}

        {!searching && !imageSearching && services.length > 0 ? (
          <View style={{ paddingTop: spacing.md }}>
            <SectionHeader
              title={`Professional services (${services.length})`}
              subtitle="Bookable · real provider prices"
            />
            <Panel padded={false} style={{ marginHorizontal: spacing.lg }}>
              {services.slice(0, 6).map((service, index) => (
                <ListRow
                  key={`svc-${service.id}`}
                  icon="construct-outline"
                  title={service.title}
                  subtitle={[
                    service.price != null
                      ? `${service.currency === "NGN" ? "₦" : `${service.currency} `}${Number(service.price).toLocaleString()}${service.priceUnit ? ` / ${service.priceUnit.toLowerCase()}` : ""}`
                      : "Price on request",
                    service.location?.city ?? null,
                    service.nextAvailable
                      ? `next ${new Date(service.nextAvailable).toDateString()}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  onPress={() =>
                    navigation.navigate("ServiceListing", { id: service.id })
                  }
                  last={index === Math.min(services.length, 6) - 1}
                />
              ))}
            </Panel>
          </View>
        ) : null}

        {!searching && !imageSearching && providers.length > 0 ? (
          <View style={{ paddingTop: spacing.md }}>
            <SectionHeader
              title={`Service providers (${providers.length})`}
              subtitle="Freelancers, agencies and businesses"
            />
            <Panel padded={false} style={{ marginHorizontal: spacing.lg }}>
              {providers.slice(0, 6).map((provider, index) => (
                <ListRow
                  key={`prov-${provider.id}`}
                  icon="person-outline"
                  title={provider.title}
                  subtitle={[
                    provider.providerKind?.replace(/_/g, " ").toLowerCase(),
                    provider.location?.city ?? null,
                    provider.verified ? "✓ Verified" : null,
                    provider.rating ? `★ ${Number(provider.rating).toFixed(1)}` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  onPress={() =>
                    navigation.navigate("VendorStore", {
                      id: provider.vendorId ?? provider.id,
                      name: provider.title,
                    })
                  }
                  last={index === Math.min(providers.length, 6) - 1}
                />
              ))}
            </Panel>
          </View>
        ) : null}

        {!searching && results?.length ? (
          <View style={{ paddingTop: spacing.md }}>
            <Text style={styles.resultCount}>
              {results.length} results for “{query || "your image"}”
            </Text>
            <View style={styles.grid}>
              {results.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  width="48%"
                  onPress={() =>
                    navigation.navigate("Product", { id: product.id })
                  }
                />
              ))}
            </View>
          </View>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
  },
  pillText: {
    ...typography.caption,
    color: colors.text.secondary,
    fontWeight: "600",
  },
  hint: { ...typography.caption, color: colors.text.muted, lineHeight: 18 },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    justifyContent: "space-between",
  },
  resultCount: {
    ...typography.small,
    color: colors.text.muted,
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.sm,
  },
});
