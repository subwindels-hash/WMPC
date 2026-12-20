import { Image } from "expo-image";
import React, { useRef, useState } from "react";
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { ScrollViewInstance } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import {
  AppHeader,
  Screen,
  Panel,
  ListRow,
  SectionHeader,
  InlineSpinner,
} from "../../components/ui/Layout";
import { Button } from "../../components/ui/Button";
import { SearchInput } from "../../components/catalog/SearchInput";
import { ProductCard } from "../../components/catalog/ProductCard";
import { EmptyState, ErrorState } from "../../components/ui/EmptyState";
import { ListSkeleton, ProductSkeletonRow } from "../../components/ui/Loading";
import { useAsync } from "../../hooks/useAsync";
import { usePagedList } from "../../hooks/usePagedList";
import { useAuthGuard } from "../../hooks/useAuthGuard";
import { useToast } from "../../components/feedback/Toast";
import {
  getVendorDirectory,
  getVendorPublicProfile,
  listVendorProducts,
} from "../../services/catalog.service";
import { startVendorConversation } from "../../services/account.service";
import { ScreenFooter } from "../../components/footer/ScreenFooter";
import { initials } from "../../theme/format";
import {
  colors,
  radius,
  shadows,
  spacing,
  typography,
} from "../../theme/tokens";
import type { RootStackParamList } from "../../navigation/types";
import type { Product } from "../../types";

type StoreListProps = NativeStackScreenProps<RootStackParamList, "StoreList">;
type VendorStoreProps = NativeStackScreenProps<
  RootStackParamList,
  "VendorStore"
>;

export function StoreListScreen({ navigation }: StoreListProps) {
  const [query, setQuery] = useState("");
  const listRef = useRef<FlatList<{ id: number; name: string; productCount: number }>>(null);
  const { data, loading, error, reload, refreshing, refresh } = useAsync(
    getVendorDirectory,
    [],
  );
  const vendors = (data ?? []).filter((vendor) =>
    vendor.name.toLowerCase().includes(query.trim().toLowerCase()),
  );

  return (
    <Screen edges={false}>
      <AppHeader
        title="Stores"
        subtitle="Verified WMPC vendors"
        onBack={navigation.canGoBack() ? () => navigation.goBack() : undefined}
      >
        <View style={{ marginTop: spacing.sm }}>
          <SearchInput
            value={query}
            onChangeText={setQuery}
            onClear={() => setQuery("")}
            placeholder="Search stores"
          />
        </View>
      </AppHeader>
      {loading ? (
        <ListSkeleton rows={8} />
      ) : error ? (
        <ErrorState
          title="Stores could not load"
          message={error}
          onRetry={reload}
        />
      ) : (
        <FlatList
          ref={listRef}
          data={vendors}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={{
            padding: spacing.lg,
            gap: spacing.sm,
            paddingBottom: 60,
          }}
          refreshing={refreshing}
          onRefresh={refresh}
          renderItem={({ item }) => (
            <Pressable
              onPress={() =>
                navigation.navigate("VendorStore", {
                  id: item.id,
                  name: item.name,
                })
              }
              accessibilityRole="button"
              accessibilityLabel={`Visit ${item.name}, ${item.productCount} products`}
              style={styles.vendorRow}
            >
              <View style={styles.vendorAvatar}>
                <Text style={styles.vendorInitials}>
                  {initials(
                    item.name.split(" ")[0],
                    item.name.split(" ")[1],
                    "W",
                  )}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.vendorName}>{item.name}</Text>
                <Text style={styles.vendorMeta}>
                  {item.productCount} published product(s)
                </Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={17}
                color={colors.text.faint}
              />
            </Pressable>
          )}
          ListEmptyComponent={
            <EmptyState
              icon="storefront-outline"
              title={
                query ? "No stores match your search" : "No vendor stores yet"
              }
              message={
                query
                  ? "Try a different store name."
                  : "Vendor stores appear as soon as they publish their first product."
              }
              actionLabel="Browse products"
              onAction={() =>
                navigation.navigate("ProductList", {
                  title: "Shop all products",
                })
              }
            />
          }
          ListFooterComponent={
            <ScreenFooter
              navigation={navigation}
              onBackToTop={() =>
                listRef.current?.scrollToOffset({ offset: 0, animated: true })
              }
              style={{ marginHorizontal: -spacing.lg, marginTop: spacing.md }}
            />
          }
        />
      )}
    </Screen>
  );
}

export function VendorStoreScreen({ navigation, route }: VendorStoreProps) {
  const { id } = route.params;
  const scrollRef = useRef<ScrollViewInstance>(null);
  const guard = useAuthGuard();
  const toast = useToast();
  const [tab, setTab] = useState<"products" | "about">("products");
  const [chatBusy, setChatBusy] = useState(false);

  const profile = useAsync(() => getVendorPublicProfile(id), [id]);
  const products = usePagedList<Product>(
    async (page) => {
      const result = await listVendorProducts(id, page, 20);
      return { items: result.items, pagination: result.pagination };
    },
    [id],
  );

  const name =
    profile.data?.business_name ??
    profile.data?.name ??
    route.params.name ??
    "WMPC vendor";

  async function chat() {
    if (!guard("message this vendor")) return;
    setChatBusy(true);
    try {
      const conversation = await startVendorConversation(id);
      navigation.navigate("Chat", {
        conversationId: conversation.id,
        title: name,
      });
    } catch {
      toast.error("Could not start the conversation");
    } finally {
      setChatBusy(false);
    }
  }

  return (
    <Screen edges={false}>
      <AppHeader
        title={name}
        subtitle="Vendor store"
        onBack={navigation.canGoBack() ? () => navigation.goBack() : undefined}
      />
      <ScrollView ref={scrollRef} contentContainerStyle={{ paddingBottom: 60 }}>
        <View style={styles.cover}>
          {profile.data?.cover_url ? (
            <Image
              source={{ uri: profile.data.cover_url }}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
            />
          ) : undefined}
          <View style={styles.coverOverlay} />
          <View style={styles.profileCard}>
            <View style={styles.storeLogo}>
              {profile.data?.logo_url ? (
                <Image
                  source={{ uri: profile.data.logo_url }}
                  style={{ width: "100%", height: "100%" }}
                  contentFit="cover"
                />
              ) : (
                <Text style={styles.storeInitials}>
                  {initials(name.split(" ")[0], name.split(" ")[1], "W")}
                </Text>
              )}
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
              >
                <Text style={styles.storeName} numberOfLines={1}>
                  {name}
                </Text>
                {profile.data?.is_verified ? (
                  <Ionicons
                    name="checkmark-circle"
                    size={16}
                    color={colors.primary[600]}
                  />
                ) : null}
              </View>
              <Text style={styles.storeMeta}>
                {profile.data?.rating
                  ? `★ ${Number(profile.data.rating).toFixed(1)} · `
                  : ""}
                {profile.data?.product_count ?? products.total} products
                {profile.data?.city ? ` · ${profile.data.city}` : ""}
              </Text>
            </View>
            <Button
              title="Chat"
              size="sm"
              variant="secondary"
              onPress={chat}
              loading={chatBusy}
              icon="chatbubble-outline"
            />
          </View>
        </View>

        <View style={styles.tabs}>
          {(["products", "about"] as const).map((item) => (
            <Pressable
              key={item}
              onPress={() => setTab(item)}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === item }}
              style={[styles.tab, tab === item && styles.tabActive]}
            >
              <Text
                style={[styles.tabLabel, tab === item && styles.tabLabelActive]}
              >
                {item === "products" ? "Products" : "About"}
              </Text>
            </Pressable>
          ))}
        </View>

        {tab === "products" ? (
          products.loading ? (
            <View style={{ padding: spacing.lg }}>
              <ProductSkeletonRow />
              <ProductSkeletonRow />
            </View>
          ) : products.error ? (
            <ErrorState
              title="Products could not load"
              message={products.error}
              onRetry={products.reload}
            />
          ) : products.items.length ? (
            <View style={{ padding: spacing.lg }}>
              <View style={styles.grid}>
                {products.items.map((product) => (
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
              {products.loadingMore ? (
                <InlineSpinner label="Loading more" />
              ) : null}
            </View>
          ) : (
            <EmptyState
              icon="storefront-outline"
              title="No products listed yet"
              message="This vendor has not published products to the marketplace yet."
              actionLabel="Browse other stores"
              onAction={() => navigation.navigate("StoreList")}
            />
          )
        ) : (
          <View style={{ padding: spacing.lg, gap: spacing.lg }}>
            <Panel>
              <SectionHeader title="About this store" />
              <Text style={styles.about}>
                {profile.data?.description?.trim() ||
                  profile.data?.whatAreYouSelling?.trim() ||
                  "This vendor has not added a store description yet."}
              </Text>
            </Panel>
            <Panel padded={false}>
              {profile.data?.vendorType ? (
                <ListRow
                  icon="pricetag-outline"
                  title="Vendor type"
                  value={profile.data.vendorType}
                  chevron={false}
                />
              ) : null}
              <ListRow
                icon="location-outline"
                title="Location"
                subtitle={
                  [
                    profile.data?.city,
                    profile.data?.state,
                    profile.data?.country,
                  ]
                    .filter(Boolean)
                    .join(", ") || "Not provided"
                }
                chevron={false}
              />
              <ListRow
                icon="shield-checkmark-outline"
                title="Verification"
                subtitle={
                  profile.data?.is_verified
                    ? "Verified by WMPC"
                    : "Verification in progress"
                }
                chevron={false}
                last
              />
            </Panel>
            <Button
              title="Message this vendor"
              variant="secondary"
              onPress={chat}
              loading={chatBusy}
            />
          </View>
        )}

        <ScreenFooter
          navigation={navigation}
          onBackToTop={() => scrollRef.current?.scrollTo({ y: 0, animated: true })}
          style={{ marginTop: spacing.md }}
        />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  vendorRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.card,
  },
  vendorAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary[100],
    alignItems: "center",
    justifyContent: "center",
  },
  vendorInitials: {
    ...typography.caption,
    fontWeight: "800",
    color: colors.primary[800],
  },
  vendorName: {
    ...typography.body,
    fontWeight: "700",
    color: colors.text.primary,
  },
  vendorMeta: { ...typography.small, color: colors.text.muted },
  cover: {
    height: 168,
    backgroundColor: colors.chrome[900],
    justifyContent: "flex-end",
  },
  coverOverlay: {
    position: "absolute" as const, top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: "rgba(19,26,34,0.35)",
  },
  profileCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.surface,
    margin: spacing.lg,
    marginBottom: -22,
    padding: spacing.md,
    borderRadius: radius.lg,
    ...shadows.raised,
  },
  storeLogo: {
    width: 52,
    height: 52,
    borderRadius: radius.md,
    backgroundColor: colors.primary[100],
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  storeInitials: { ...typography.subtitle, color: colors.primary[800] },
  storeName: {
    ...typography.subtitle,
    color: colors.text.primary,
    flexShrink: 1,
  },
  storeMeta: { ...typography.small, color: colors.text.muted },
  tabs: {
    flexDirection: "row",
    gap: spacing.lg,
    paddingHorizontal: spacing.lg,
    marginTop: spacing.xxl,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  tab: {
    paddingVertical: spacing.sm,
    borderBottomWidth: 2,
    borderBottomColor: "transparent",
  },
  tabActive: { borderBottomColor: colors.primary[600] },
  tabLabel: { ...typography.body, fontWeight: "600", color: colors.text.muted },
  tabLabelActive: { color: colors.text.primary, fontWeight: "800" },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.md,
    justifyContent: "space-between",
  },
  about: { ...typography.body, color: colors.text.secondary, lineHeight: 21 },
});
