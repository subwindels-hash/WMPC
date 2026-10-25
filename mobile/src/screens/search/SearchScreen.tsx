import React, { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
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
import { useAppSelector } from "../../store";
import { apiErrorMessage } from "../../api/client";
import {
  autocomplete,
  clearSearchHistory,
  listCategories,
  searchByImage,
  searchUnifiedCatalog,
  searchHistory,
  trendingSearches,
} from "../../services/catalog.service";
import { colors, radius, spacing, typography } from "../../theme/tokens";
import type { RootStackParamList } from "../../navigation/types";
import { VoiceSearchSheet } from "../../components/catalog/VoiceSearchSheet";
import { BarcodeScanSheet } from "../../components/catalog/BarcodeScanSheet";
import type { BarcodeProductMatch } from "../../services/catalog.service";
import type { CatalogVendorMatch, Product, ProductCategory } from "../../types";

type Props = NativeStackScreenProps<RootStackParamList, "Search">;

function optionalPrice(value: string): number | undefined {
  const parsed = Number(value);
  return value.trim() && Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
}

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
  const [serviceResults, setServiceResults] = useState<Product[]>([]);
  const [vendorResults, setVendorResults] = useState<CatalogVendorMatch[]>([]);
  const [entityType, setEntityType] = useState<'all' | 'product' | 'service' | 'vendor'>('all');
  const [filterPanelOpen, setFilterPanelOpen] = useState(false);
  // The microphone listens over this screen and drops the transcript straight
  // into the field it belongs to — no round trip through another route.
  const [voiceOpen, setVoiceOpen] = useState(false);
  // Mode 4 of the unified search surface: barcode / QR. The sheet owns the
  // camera, the photo-decode fallback and manual entry; this screen only
  // renders what the backend resolved.
  const [barcodeOpen, setBarcodeOpen] = useState(false);
  const [barcodePhoto, setBarcodePhoto] = useState<string | null>(null);
  const locale = useAppSelector((state) => state.prefs.locale);
  const [categories, setCategories] = useState<ProductCategory[]>([]);
  const [categoryId, setCategoryId] = useState<number | undefined>();
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [city, setCity] = useState('');
  const [minRating, setMinRating] = useState<number | undefined>();
  const [vendorType, setVendorType] = useState<string | undefined>();
  const [availableOnly, setAvailableOnly] = useState(false);
  const [sort, setSort] = useState<'relevance' | 'price_asc' | 'rating'>('relevance');
  const [searching, setSearching] = useState(false);
  const [imageSearching, setImageSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Stale-response guards: a slow older request must never overwrite a newer
  // keystroke's suggestions or a newer search's results on throttled networks.
  const suggestionRequestId = useRef(0);
  const searchRequestId = useRef(0);
  const autocompleteAbort = useRef<AbortController | null>(null);
  const inFlightTerm = useRef<string | null>(null);

  const loadMeta = useCallback(async () => {
    const [trendingResult, historyResult, categoryResult] = await Promise.allSettled([
      trendingSearches(),
      searchHistory(),
      listCategories(),
    ]);
    if (trendingResult.status === "fulfilled")
      setTrending(trendingResult.value);
    if (historyResult.status === "fulfilled") setHistory(historyResult.value);
    if (categoryResult.status === "fulfilled") setCategories(categoryResult.value);
  }, []);

  useEffect(() => {
    void loadMeta();
  }, [loadMeta]);

  useEffect(() => {
    if (route.params?.mode === "image") {
      void pickImage();
    }
    // A barcode deep link (or the home shortcut) opens the scanner directly.
    if (route.params?.mode === "barcode") {
      setBarcodeOpen(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (debounce.current) clearTimeout(debounce.current);
    if (query.trim().length < 2) {
      autocompleteAbort.current?.abort();
      autocompleteAbort.current = null;
      setSuggestions({ vendors: [], suggestions: [] });
      return;
    }
    const term = query.trim();
    const requestId = ++suggestionRequestId.current;
    debounce.current = setTimeout(async () => {
      // Cancel the previous in-flight autocomplete so only the newest phrase
      // spends mobile radio time (and can resolve into the suggestion panel).
      autocompleteAbort.current?.abort();
      const controller = new AbortController();
      autocompleteAbort.current = controller;
      try {
        const next = await autocomplete(term, { signal: controller.signal });
        if (requestId === suggestionRequestId.current && !controller.signal.aborted) {
          setSuggestions(next);
        }
      } catch {
        if (requestId === suggestionRequestId.current && !controller.signal.aborted) {
          setSuggestions({ vendors: [], suggestions: [] });
        }
      }
    }, 260);
    return () => {
      if (debounce.current) clearTimeout(debounce.current);
    };
  }, [query]);

  // Release any in-flight autocomplete when leaving the screen.
  useEffect(() => () => {
    autocompleteAbort.current?.abort();
  }, []);

  async function runSearch(term?: string, kind: 'all' | 'product' | 'service' | 'vendor' = entityType) {
    const value = (term ?? query).trim();
    if (!value) return;
    // Duplicate-tap protection: the same phrase/filter already in flight must
    // not fire a second request or reset the visible results.
    const flightKey = `${kind}:${value}`;
    if (inFlightTerm.current === flightKey) return;
    inFlightTerm.current = flightKey;
    const requestId = ++searchRequestId.current;
    setQuery(value);
    setSearching(true);
    setError(null);
    setServiceResults([]);
    setVendorResults([]);
    setSuggestions({ vendors: [], suggestions: [] });
    try {
      const result = await searchUnifiedCatalog({
        q: value, limit: 30, entityType: kind, categoryId, city: city.trim() || undefined,
        minPrice: optionalPrice(minPrice),
        maxPrice: optionalPrice(maxPrice),
        minRating, vendorType, availableOnly: availableOnly || undefined, sort,
      });
      // A newer search (or a screen-level reset) supersedes this response.
      if (requestId !== searchRequestId.current) return;
      setResults(result.products);
      setServiceResults(result.services);
      setVendorResults(result.vendors);
    } catch (err) {
      if (requestId !== searchRequestId.current) return;
      setError(apiErrorMessage(err, "Search failed"));
      setResults([]);
    } finally {
      if (requestId === searchRequestId.current) {
        setSearching(false);
        inFlightTerm.current = null;
      }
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
    // Image search supersedes any text search still on the wire.
    const requestId = ++searchRequestId.current;
    setImageSearching(true);
    setError(null);
    try {
      const products = await searchByImage(
        asset.uri,
        asset.fileName ?? "search.jpg",
        asset.mimeType ?? "image/jpeg",
      );
      if (requestId !== searchRequestId.current) return;
      setResults(products);
      setServiceResults([]);
      setVendorResults([]);
      setQuery("");
      if (!products.length) toast.info("No matching products for that image");
    } catch (err) {
      if (requestId !== searchRequestId.current) return;
      setError(apiErrorMessage(err, "Image search failed"));
    } finally {
      if (requestId === searchRequestId.current) setImageSearching(false);
    }
  }

  /** A barcode/QR scan resolved to a REAL listing — navigate to it. */
  function openBarcodeMatch(match: BarcodeProductMatch) {
    const kind = String(match.product_type ?? "").toUpperCase();
    if (kind === "SERVICE" || kind === "BOOKING") {
      navigation.navigate("ServiceListing", { id: match.id });
      return;
    }
    navigation.navigate("Product", { id: match.id });
  }

  async function pickBarcodePhoto() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      toast.info("Camera roll access is needed to read a barcode photo");
      return;
    }
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.8,
    });
    if (picked.canceled || !picked.assets?.length) return;
    // The sheet performs the decode + lookup and shows the honest result,
    // including "no barcode in that photo" and "product not found".
    setBarcodePhoto(picked.assets[0].uri);
    setBarcodeOpen(true);
  }

  // Arriving with a phrase already in hand — voice search, a deep link, the
  // header — should run that search, not leave the shopper on an empty screen
  // with the words sitting unsubmitted in the field.
  const seededQuery = useRef((route.params?.initialQuery ?? "").trim());
  useEffect(() => {
    const term = seededQuery.current;
    if (term.length < 2) return;
    seededQuery.current = "";
    void runSearch(term);
    // Runs once for the phrase this screen was opened with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
            // Invalidate any search still in flight so its late response
            // cannot repopulate the panel the shopper just emptied.
            searchRequestId.current += 1;
            inFlightTerm.current = null;
            setQuery("");
            setResults(null);
            setServiceResults([]);
            setVendorResults([]);
            setError(null);
          }}
          onImageSearch={pickImage}
          onVoiceSearch={() => setVoiceOpen(true)}
          onBarcodeScan={() => setBarcodeOpen(true)}
          autoFocus={!route.params?.mode}
        />
        <View style={styles.typeFilters} accessibilityLabel="Filter search by listing type">
          {([{ id: 'all', label: 'Everything' }, { id: 'product', label: 'Products' }, { id: 'service', label: 'Services' }, { id: 'vendor', label: 'Vendors' }] as const).map((item) => (
            <Pressable key={item.id} onPress={() => { setEntityType(item.id); if (query.trim()) void runSearch(query, item.id); }} accessibilityRole="button" accessibilityState={{ selected: entityType === item.id }} style={[styles.typeChip, entityType === item.id && styles.typeChipSelected]}>
              <Text style={[styles.typeChipText, entityType === item.id && styles.typeChipTextSelected]}>{item.label}</Text>
            </Pressable>
          ))}
        </View>
        <Pressable onPress={() => setFilterPanelOpen((value) => !value)} style={styles.filterToggle} accessibilityRole="button" accessibilityState={{ expanded: filterPanelOpen }}>
          <Ionicons name="options-outline" size={17} color={colors.primary[700]} />
          <Text style={styles.filterToggleText}>{filterPanelOpen ? 'Hide filters' : 'Location, price, rating & more'}</Text>
          <Ionicons name={filterPanelOpen ? 'chevron-up' : 'chevron-down'} size={15} color={colors.text.muted} />
        </Pressable>
        {filterPanelOpen ? <View style={styles.filterPanel}>
          <View style={styles.inputRow}>
            <TextInput value={minPrice} onChangeText={setMinPrice} keyboardType="decimal-pad" placeholder="Min price" accessibilityLabel="Minimum price" style={styles.filterInput} />
            <TextInput value={maxPrice} onChangeText={setMaxPrice} keyboardType="decimal-pad" placeholder="Max price" accessibilityLabel="Maximum price" style={styles.filterInput} />
          </View>
          <TextInput value={city} onChangeText={setCity} placeholder="City or town" accessibilityLabel="Filter by city" style={styles.filterInput} />
          <Text style={styles.filterLabel}>Category</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterChips}>
            {[{ id: undefined, name: 'All' }, ...categories.filter((item) => item.parent_id == null).slice(0, 12)].map((item) => <Pressable key={item.id ?? 'all-category'} onPress={() => setCategoryId(item.id)} style={[styles.filterChip, categoryId === item.id && styles.filterChipSelected]}><Text style={[styles.filterChipText, categoryId === item.id && styles.filterChipTextSelected]}>{item.name}</Text></Pressable>)}
          </ScrollView>
          <Text style={styles.filterLabel}>Minimum rating</Text>
          <View style={styles.filterChips}>{[undefined, 3, 4, 4.5].map((value) => <Pressable key={value ?? 'any-rating'} onPress={() => setMinRating(value)} style={[styles.filterChip, minRating === value && styles.filterChipSelected]}><Text style={[styles.filterChipText, minRating === value && styles.filterChipTextSelected]}>{value === undefined ? 'Any' : `${value}+ ★`}</Text></Pressable>)}</View>
          <Text style={styles.filterLabel}>Vendor type</Text>
          <View style={styles.filterChips}>{[{ value: undefined, label: 'Any' }, { value: 'GENERAL', label: 'General' }, { value: 'FOOD', label: 'Food' }, { value: 'SERVICE', label: 'Service' }, { value: 'DIGITAL', label: 'Digital' }].map((item) => <Pressable key={item.value ?? 'any-vendor'} onPress={() => setVendorType(item.value)} style={[styles.filterChip, vendorType === item.value && styles.filterChipSelected]}><Text style={[styles.filterChipText, vendorType === item.value && styles.filterChipTextSelected]}>{item.label}</Text></Pressable>)}</View>
          <View style={styles.filterActionRow}>
            <Pressable onPress={() => setAvailableOnly((value) => !value)} style={[styles.filterChip, availableOnly && styles.filterChipSelected]} accessibilityRole="checkbox" accessibilityState={{ checked: availableOnly }}><Text style={[styles.filterChipText, availableOnly && styles.filterChipTextSelected]}>{availableOnly ? '✓ ' : ''}In stock</Text></Pressable>
            <View style={styles.filterChips}>{[{ value: 'relevance' as const, label: 'Relevant' }, { value: 'price_asc' as const, label: 'Price ↑' }, { value: 'rating' as const, label: 'Rating' }].map((item) => <Pressable key={item.value} onPress={() => setSort(item.value)} style={[styles.filterChip, sort === item.value && styles.filterChipSelected]}><Text style={[styles.filterChipText, sort === item.value && styles.filterChipTextSelected]}>{item.label}</Text></Pressable>)}</View>
          </View>
          <Pressable onPress={() => { setFilterPanelOpen(false); if (query.trim()) void runSearch(); }} style={styles.applyFilters}><Text style={styles.applyFiltersText}>Apply filters</Text></Pressable>
        </View> : null}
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
                  subtitle="Speak your search — the transcript lands in the field so you can check it"
                  onPress={() => setVoiceOpen(true)}
                />
                <ListRow
                  icon="barcode-outline"
                  title="Barcode & QR search"
                  subtitle="Scan a code, photograph it, or type the digits or SKU"
                  onPress={() => setBarcodeOpen(true)}
                />
                <ListRow
                  icon="images-outline"
                  title="Read a barcode from a photo"
                  subtitle="WMPC decodes the photo on the server and discards it"
                  onPress={pickBarcodePhoto}
                  last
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

        {!searching && results !== null && results.length === 0 && serviceResults.length === 0 && vendorResults.length === 0 && !error ? (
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

        {!searching && results !== null && (results.length > 0 || serviceResults.length > 0 || vendorResults.length > 0) ? (
          <View style={{ paddingTop: spacing.md, gap: spacing.lg }}>
            <Text style={styles.resultCount}>
              {results.length + serviceResults.length + vendorResults.length} results for “{query || "your image"}”
            </Text>
            {vendorResults.length > 0 ? <View style={{ paddingHorizontal: spacing.lg }}><SectionHeader title="Vendors and providers"/><Panel padded={false}>{vendorResults.map((vendor, index) => <ListRow key={vendor.id} icon="storefront-outline" title={vendor.name ?? vendor.label} subtitle={`${vendor.vendor_type ?? 'Vendor'}${vendor.product_count ? ` · ${vendor.product_count} listings` : ''}${vendor.is_verified ? ' · Verified' : ''}`} onPress={() => navigation.navigate('VendorStore', { id: vendor.id, name: vendor.name ?? vendor.label })} last={index === vendorResults.length - 1}/>)}</Panel></View> : null}
            {serviceResults.length > 0 ? <View><Text style={[styles.resultHeading, { paddingHorizontal: spacing.lg }]}>Professional services and bookings</Text><View style={styles.grid}>{serviceResults.map((service) => <ProductCard key={`service-${service.id}`} product={service} width="48%" showCart={false} onPress={() => navigation.navigate('Product', { id: service.id })}/>)}</View></View> : null}
            {results.length > 0 ? <View><Text style={[styles.resultHeading, { paddingHorizontal: spacing.lg }]}>Products</Text><View style={styles.grid}>{results.map((product) => <ProductCard key={`product-${product.id}`} product={product} width="48%" onPress={() => navigation.navigate('Product', { id: product.id })}/>)}</View></View> : null}
          </View>
        ) : null}
      </ScrollView>
      <VoiceSearchSheet
        visible={voiceOpen}
        onClose={() => setVoiceOpen(false)}
        locale={locale}
        onResult={(text) => {
          setQuery(text);
          void runSearch(text);
        }}
      />
      <BarcodeScanSheet
        visible={barcodeOpen}
        initialPhotoUri={barcodePhoto}
        onClose={() => { setBarcodeOpen(false); setBarcodePhoto(null); }}
        onProduct={openBarcodeMatch}
        onSearchText={(text) => {
          setQuery(text);
          void runSearch(text);
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  typeFilters: { flexDirection: 'row', gap: spacing.sm, paddingTop: spacing.sm },
  typeChip: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, borderRadius: radius.full, paddingHorizontal: spacing.md, paddingVertical: 7 },
  typeChipSelected: { borderColor: colors.primary[700], backgroundColor: colors.primary[700] },
  typeChipText: { ...typography.caption, color: colors.text.secondary, fontWeight: '700' },
  typeChipTextSelected: { color: '#ffffff' },
  filterToggle: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.md },
  filterToggleText: { ...typography.caption, color: colors.primary[700], fontWeight: '700', flex: 1 },
  filterPanel: { gap: spacing.sm, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, backgroundColor: colors.surface, padding: spacing.md, marginBottom: spacing.md },
  inputRow: { flexDirection: 'row', gap: spacing.sm },
  filterInput: { minHeight: 42, flex: 1, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background, borderRadius: radius.md, paddingHorizontal: spacing.md, color: colors.text.primary, ...typography.caption },
  filterLabel: { ...typography.small, color: colors.text.secondary, fontWeight: '700', marginTop: 2 },
  filterChips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  filterChip: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background, borderRadius: radius.full, paddingHorizontal: spacing.sm, paddingVertical: 6 },
  filterChipSelected: { backgroundColor: colors.primary[700], borderColor: colors.primary[700] },
  filterChipText: { ...typography.small, color: colors.text.secondary, fontWeight: '600' },
  filterChipTextSelected: { color: '#ffffff' },
  filterActionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  applyFilters: { alignItems: 'center', borderRadius: radius.md, backgroundColor: colors.primary[700], paddingVertical: spacing.sm },
  applyFiltersText: { ...typography.caption, color: '#ffffff', fontWeight: '800' },
  resultHeading: { ...typography.small, color: colors.text.primary, fontWeight: '800', marginBottom: spacing.sm },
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
