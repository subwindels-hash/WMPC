import React, { useCallback, useMemo, useRef, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppHeader, Screen, InlineSpinner } from "../../components/ui/Layout";
import { ProductCard } from "../../components/catalog/ProductCard";
import { SearchInput } from "../../components/catalog/SearchInput";
import { EmptyState, ErrorState } from "../../components/ui/EmptyState";
import { ProductSkeletonRow } from "../../components/ui/Loading";
import { Button } from "../../components/ui/Button";
import { Input, OptionChips, SwitchRow } from "../../components/ui/Input";
import { BottomSheet } from "../../components/ui/Sheet";
import { Segmented } from "../../components/ui/Segmented";
import { ScreenFooter } from "../../components/footer/ScreenFooter";
import { usePagedList } from "../../hooks/usePagedList";
import { matchesRealtimeTypes, useRealtimeRefresh } from "../../realtime/useRealtimeRefresh";
import {
  searchCatalog,
  CATALOG_SORTS,
  PRODUCT_TYPE_FILTERS,
} from "../../services/catalog.service";
import { useAppSelector } from "../../store";
import { colors, radius, spacing, typography } from "../../theme/tokens";
import type { RootStackParamList } from "../../navigation/types";
import type { Product, ProductType } from "../../types";

type Props = NativeStackScreenProps<RootStackParamList, "ProductList">;

type SortKey = "relevance" | "price_asc" | "price_desc" | "rating" | "newest";

export function ProductListScreen({ navigation, route }: Props) {
  const insets = useSafeAreaInsets();
  const listRef = useRef<FlatList<Product>>(null);
  const params = route.params ?? {};
  const currency = useAppSelector((s) => s.prefs.currency);
  const [query, setQuery] = useState(params.q ?? "");
  const [appliedQuery, setAppliedQuery] = useState(params.q ?? "");
  const [sort, setSort] = useState<SortKey>(params.sort ?? "relevance");
  const [productType, setProductType] = useState<ProductType | "ALL">("ALL");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [inStockOnly, setInStockOnly] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const list = usePagedList<Product>(
    async (page) => {
      const result = await searchCatalog({
        q: appliedQuery || undefined,
        categoryId: params.categoryId,
        vendorId: params.vendorId,
        productType: productType === "ALL" ? undefined : productType,
        minPrice: minPrice ? Number(minPrice) : undefined,
        maxPrice: maxPrice ? Number(maxPrice) : undefined,
        sort,
        page,
        limit: 20,
      });
      return {
        items: inStockOnly
          ? result.products.filter((product) => Number(product.stock) > 0)
          : result.products,
        pagination: result.pagination,
      };
    },
    [
      appliedQuery,
      params.categoryId,
      params.vendorId,
      productType,
      minPrice,
      maxPrice,
      sort,
      inStockOnly,
    ],
  );
  useRealtimeRefresh(list.refresh, matchesRealtimeTypes("product.", "inventory."));

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (productType !== "ALL") count += 1;
    if (minPrice || maxPrice) count += 1;
    if (inStockOnly) count += 1;
    return count;
  }, [productType, minPrice, maxPrice, inStockOnly]);

  // Stable identities so memoised ProductCards don't re-render on every
  // parent state change (filter toggles, pagination appends).
  const keyExtractor = useCallback((item: Product) => String(item.id), []);
  const renderProduct = useCallback(
    ({ item }: { item: Product }) => (
      <ProductCard
        product={item}
        width="48%"
        onPress={() => navigation.navigate("Product", { id: item.id })}
      />
    ),
    [navigation],
  );

  const title = params.deals
    ? "Deals & flash sales"
    : (params.title ??
      params.categoryName ??
      params.vendorName ??
      "Shop products");

  return (
    <Screen edges={false}>
      <AppHeader
        title={title}
        subtitle={params.categoryName ? "Category" : undefined}
        onBack={navigation.canGoBack() ? () => navigation.goBack() : undefined}
      />
      <View style={styles.toolbar}>
        <View style={{ flex: 1 }}>
          <SearchInput
            value={query}
            onChangeText={setQuery}
            onSubmit={() => setAppliedQuery(query.trim())}
            onClear={() => {
              setQuery("");
              setAppliedQuery("");
            }}
            placeholder="Search in this collection"
          />
        </View>
        <Pressable
          onPress={() => setFiltersOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={`Filters${activeFilterCount ? `, ${activeFilterCount} active` : ""}`}
          style={styles.filterButton}
        >
          <Ionicons
            name="options-outline"
            size={20}
            color={colors.text.primary}
          />
          {activeFilterCount ? (
            <View style={styles.filterDot}>
              <Text style={styles.filterDotText}>{activeFilterCount}</Text>
            </View>
          ) : null}
        </Pressable>
      </View>

      <View style={styles.sortRow}>
        <Segmented<SortKey>
          value={sort}
          onChange={setSort}
          scrollable
          options={CATALOG_SORTS.map((option) => ({
            value: option.value as SortKey,
            label: option.label,
          }))}
        />
      </View>

      {activeFilterCount ? (
        <View style={styles.chips}>
          {productType !== "ALL" ? (
            <Chip
              label={
                PRODUCT_TYPE_FILTERS.find((item) => item.value === productType)
                  ?.label ?? productType
              }
              onClear={() => setProductType("ALL")}
            />
          ) : null}
          {minPrice || maxPrice ? (
            <Chip
              label={`${currency} ${minPrice || "0"} – ${maxPrice || "∞"}`}
              onClear={() => {
                setMinPrice("");
                setMaxPrice("");
              }}
            />
          ) : null}
          {inStockOnly ? (
            <Chip label="In stock" onClear={() => setInStockOnly(false)} />
          ) : null}
        </View>
      ) : null}

      {list.loading ? (
        <View style={{ padding: spacing.lg }}>
          <ProductSkeletonRow />
          <ProductSkeletonRow />
          <ProductSkeletonRow />
        </View>
      ) : list.error ? (
        <ErrorState
          title="Products could not load"
          message={list.error}
          onRetry={list.reload}
        />
      ) : (
        <FlatList
          ref={listRef}
          data={list.items}
          keyExtractor={keyExtractor}
          numColumns={2}
          // Low-end tuning: render just above one viewport initially and keep
          // a 7-viewport recycling window (RN default is 21), trading a small
          // scroll-in distance for much lower mount work and memory on long
          // catalogs.
          initialNumToRender={6}
          maxToRenderPerBatch={6}
          windowSize={7}
          updateCellsBatchingPeriod={50}
          columnWrapperStyle={{
            gap: spacing.md,
            paddingHorizontal: spacing.lg,
          }}
          contentContainerStyle={{
            gap: spacing.md,
            paddingVertical: spacing.md,
            paddingBottom: insets.bottom + 90,
          }}
          renderItem={renderProduct}
          onEndReachedThreshold={0.4}
          onEndReached={list.loadMore}
          refreshing={list.refreshing}
          onRefresh={list.refresh}
          ListHeaderComponent={
            <Text style={styles.count}>
              {list.total > 0
                ? `${list.total.toLocaleString()} product${list.total === 1 ? "" : "s"}`
                : ""}
            </Text>
          }
          ListEmptyComponent={
            <EmptyState
              icon="search-outline"
              title="No products found"
              message="Try fewer filters, a different keyword, or browse the full catalogue."
              actionLabel="Clear filters"
              onAction={() => {
                setProductType("ALL");
                setMinPrice("");
                setMaxPrice("");
                setInStockOnly(false);
                setAppliedQuery("");
                setQuery("");
              }}
              secondaryLabel="Browse all products"
              onSecondary={() =>
                navigation.navigate("ProductList", {
                  title: "Shop all products",
                })
              }
            />
          }
          ListFooterComponent={
            <>
              {list.loadingMore ? (
                <View style={{ paddingVertical: spacing.lg }}>
                  <InlineSpinner label="Loading more products" />
                </View>
              ) : list.loadMoreError ? (
                <View style={{ padding: spacing.lg }}>
                  <Button
                    title="Retry loading more"
                    variant="secondary"
                    onPress={list.loadMore}
                  />
                </View>
              ) : undefined}
              <ScreenFooter
                navigation={navigation}
                onBackToTop={() =>
                  listRef.current?.scrollToOffset({ offset: 0, animated: true })
                }
                style={{ marginTop: spacing.lg }}
              />
            </>
          }
        />
      )}

      <BottomSheet
        visible={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title="Filter products"
        maxHeight="88%"
      >
        <View style={{ padding: spacing.lg, gap: spacing.lg }}>
          <OptionChips<ProductType | "ALL">
            label="Product type"
            value={productType}
            onChange={setProductType}
            options={PRODUCT_TYPE_FILTERS.map((item) => ({
              value: item.value,
              label: item.label,
              icon: item.icon as keyof typeof Ionicons.glyphMap,
            }))}
          />
          <View style={styles.priceRow}>
            <Input
              label="Min price"
              value={minPrice}
              onChangeText={(value) =>
                setMinPrice(value.replace(/[^0-9.]/g, ""))
              }
              keyboardType="decimal-pad"
              placeholder="0"
              containerStyle={{ flex: 1 }}
            />
            <Input
              label="Max price"
              value={maxPrice}
              onChangeText={(value) =>
                setMaxPrice(value.replace(/[^0-9.]/g, ""))
              }
              keyboardType="decimal-pad"
              placeholder="Any"
              containerStyle={{ flex: 1 }}
            />
          </View>
          <SwitchRow
            label="In stock only"
            description="Hide products that are currently sold out"
            value={inStockOnly}
            onChange={setInStockOnly}
          />
          <View style={styles.sheetActions}>
            <Button
              title="Reset"
              variant="secondary"
              onPress={() => {
                setProductType("ALL");
                setMinPrice("");
                setMaxPrice("");
                setInStockOnly(false);
              }}
              style={{ flex: 1 }}
            />
            <Button
              title="Apply filters"
              onPress={() => {
                setAppliedQuery(query.trim());
                setFiltersOpen(false);
              }}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </BottomSheet>
    </Screen>
  );
}

function Chip({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <Pressable
      onPress={onClear}
      accessibilityRole="button"
      accessibilityLabel={`Remove filter ${label}`}
      style={styles.chip}
    >
      <Text style={styles.chipText}>{label}</Text>
      <Ionicons name="close" size={13} color={colors.primary[800]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  toolbar: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  filterButton: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  filterDot: {
    position: "absolute",
    top: -5,
    right: -5,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.primary[600],
    alignItems: "center",
    justifyContent: "center",
  },
  filterDotText: { color: "#fff", fontSize: 9, fontWeight: "800" },
  sortRow: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.primary[50],
    borderWidth: 1,
    borderColor: colors.primary[200],
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: radius.full,
  },
  chipText: {
    ...typography.micro,
    color: colors.primary[800],
    fontWeight: "700",
    letterSpacing: 0,
  },
  count: {
    ...typography.small,
    color: colors.text.muted,
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.xs,
  },
  priceRow: { flexDirection: "row", gap: spacing.md },
  sheetActions: {
    flexDirection: "row",
    gap: spacing.md,
    paddingBottom: spacing.lg,
  },
});
