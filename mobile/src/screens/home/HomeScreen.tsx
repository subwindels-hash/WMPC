import React, { useCallback, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { HomeHeader } from "../../components/home/HomeHeader";
import {
  HeroCarousel,
  SubscriptionPromo,
  slidesFromHomepage,
} from "../../components/home/HeroCarousel";
import { CategoryStrip } from "../../components/catalog/CategoryStrip";
import { ProductCard } from "../../components/catalog/ProductCard";
import { ProductRail } from "../../components/catalog/ProductRail";
import {
  SectionHeader,
  Badge,
  Panel,
  ListRow,
} from "../../components/ui/Layout";
import { RefreshScrollView } from "../../components/ui/Layout";
import { ProductSkeletonRow } from "../../components/ui/Loading";
import { ErrorState, EmptyState } from "../../components/ui/EmptyState";
import { Button } from "../../components/ui/Button";
import { useAsync } from "../../hooks/useAsync";
import {
  getActiveHomepage,
  getAnnouncementBar,
  getPersonalizedRecommendations,
  getServerRecentlyViewed,
  getStorefrontFeed,
  listAnnouncements,
  listCategories,
  listLiveStreams,
} from "../../services/catalog.service";
import { listEvents, listFoodVendors } from "../../services/content.service";
import { getWallet } from "../../services/account.service";
import { useAppSelector } from "../../store";
import type { RootStackParamList } from "../../navigation/types";
import { openPath } from "../../navigation/linkRouter";
import {
  colors,
  radius,
  shadows,
  spacing,
  typography,
} from "../../theme/tokens";
import { formatMoney, truncate } from "../../theme/format";
import type { HomeAnnouncement, Product, HomeVendor } from "../../types";

type RootNav = NativeStackNavigationProp<RootStackParamList>;

interface HomeData {
  homepage: Awaited<ReturnType<typeof getActiveHomepage>>;
  categories: Awaited<ReturnType<typeof listCategories>>;
  products: Product[];
  streams: Awaited<ReturnType<typeof listLiveStreams>>;
  announcements: HomeAnnouncement[];
  bar: HomeAnnouncement | null;
  events: Awaited<ReturnType<typeof listEvents>>;
  foodVendors: Awaited<ReturnType<typeof listFoodVendors>>;
  walletBalance: number | null;
  personalized: Product[];
  recentlyViewed: Product[];
}

export function HomeScreen() {
  const navigation = useNavigation<RootNav>();
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const currency = useAppSelector((s) => s.prefs.currency);
  const user = useAppSelector((s) => s.auth.user);
  const [expandedAnnouncements, setExpandedAnnouncements] = useState(false);

  const { data, loading, refreshing, error, refresh, reload } =
    useAsync<HomeData>(async () => {
      const [
        homepage,
        categories,
        products,
        streams,
        announcements,
        bar,
        events,
        foodVendors,
        wallet,
        personalized,
        recentlyViewed,
      ] = await Promise.all([
        getActiveHomepage(),
        listCategories(),
        getStorefrontFeed(30),
        listLiveStreams(6),
        listAnnouncements(4),
        getAnnouncementBar(),
        listEvents(1, 4),
        listFoodVendors().catch(() => []),
        isAuthenticated ? getWallet() : Promise.resolve(null),
        isAuthenticated
          ? getPersonalizedRecommendations(10)
          : Promise.resolve([]),
        isAuthenticated ? getServerRecentlyViewed(10) : Promise.resolve([]),
      ]);
      return {
        homepage,
        categories,
        products,
        streams,
        announcements,
        bar,
        events,
        foodVendors,
        walletBalance: wallet ? Number(wallet.balance ?? 0) : null,
        personalized,
        recentlyViewed,
      };
    }, [isAuthenticated]);

  useFocusEffect(
    useCallback(() => {
      // Wallet balance is refreshed when returning from checkout/wallet.
      if (isAuthenticated) void refresh();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isAuthenticated]),
  );

  const sections = useMemo(() => {
    const configured = data?.homepage?.config?.sections ?? [];
    const map = new Map(configured.map((section) => [section.key, section]));
    return {
      enabled: (key: string) => map.get(key)?.enabled !== false,
      order: (key: string, fallback: number) => map.get(key)?.order ?? fallback,
    };
  }, [data?.homepage?.config?.sections]);

  const slides = useMemo(
    () => slidesFromHomepage(data?.homepage ?? null),
    [data?.homepage],
  );
  const bestSellers = useMemo(
    () =>
      [...(data?.products ?? [])]
        .sort((a, b) => Number(b.sales_count ?? 0) - Number(a.sales_count ?? 0))
        .slice(0, 10),
    [data?.products],
  );
  const deals = useMemo(
    () =>
      (data?.products ?? []).filter(
        (product) => Number(product.display_price ?? 0) < Number(product.price),
      ),
    [data?.products],
  );
  const vendors = useMemo<HomeVendor[]>(() => {
    const map = new Map<number, HomeVendor>();
    for (const product of data?.products ?? []) {
      if (!product.vendor_id || map.has(product.vendor_id)) continue;
      const name =
        product.vendor?.vendor_profile?.business_name ?? "WMPC vendor";
      map.set(product.vendor_id, {
        id: product.vendor_id,
        name,
        rating: Number(product.average_rating ?? 0),
        reviews: Number(product.rating_count ?? 0),
        logo: product.vendor?.vendor_profile?.logo_url ?? null,
        initials: name.slice(0, 2).toUpperCase(),
        isVerified: Boolean(product.vendor?.vendor_profile?.is_verified),
      });
    }
    return Array.from(map.values()).slice(0, 12);
  }, [data?.products]);
  const liveNow = (data?.streams ?? []).filter(
    (stream) => stream.status === "LIVE",
  );

  if (loading && !data) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <HomeHeader onSearch={() => navigation.navigate("Search")} />
        <View style={{ padding: spacing.lg, gap: spacing.md }}>
          <View style={styles.heroSkeleton} />
          <ProductSkeletonRow />
          <ProductSkeletonRow />
        </View>
      </View>
    );
  }

  if (error && !data) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <HomeHeader onSearch={() => navigation.navigate("Search")} />
        <ErrorState
          title="WMPC is unavailable right now"
          message={error}
          onRetry={reload}
        />
      </View>
    );
  }

  const announcement = data?.bar;
  const canSell = !isAuthenticated || user?.roleName === "VENDOR";

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <HomeHeader
        onSearch={(query) =>
          navigation.navigate("ProductList", {
            q: query,
            title: `Results for “${query}”`,
          })
        }
        onCategorySearch={() => navigation.navigate("Categories")}
        onImageSearch={() => navigation.navigate("Search", { mode: "image" })}
        onVoiceSearch={() => navigation.navigate("Search")}
      />

      {announcement ? (
        <Pressable
          onPress={() =>
            openPath(
              navigation as never,
              announcement.internal_url ?? "/products?deals=1",
            )
          }
          accessibilityRole="button"
          accessibilityLabel={`${announcement.title}. ${announcement.message}`}
          style={styles.announcement}
        >
          <Ionicons
            name="megaphone-outline"
            size={15}
            color={colors.chrome[900]}
          />
          <Text style={styles.announcementText} numberOfLines={1}>
            <Text style={{ fontWeight: "800" }}>{announcement.title} · </Text>
            {announcement.message}
          </Text>
          <Ionicons
            name="chevron-forward"
            size={14}
            color={colors.chrome[900]}
          />
        </Pressable>
      ) : null}

      <CategoryStrip
        categories={data?.categories ?? []}
        onAll={() => navigation.navigate("Categories")}
        onSelect={(category) =>
          navigation.navigate("ProductList", {
            categoryId: category.id,
            title: category.name,
            categoryName: category.name,
          })
        }
      />

      <RefreshScrollView
        refreshing={refreshing}
        onRefresh={refresh}
        contentContainerStyle={styles.scrollBody}
      >
        {sections.enabled("hero") ? (
          <View style={{ marginTop: spacing.md }}>
            <HeroCarousel
              slides={slides}
              onPressCta={(url) => openPath(navigation as never, url)}
            />
          </View>
        ) : null}

        {isAuthenticated && data?.walletBalance != null ? (
          <Pressable
            onPress={() => navigation.navigate("Wallet")}
            accessibilityRole="button"
            accessibilityLabel={`Wallet balance ${formatMoney(data.walletBalance, currency)}. Open wallet`}
            style={styles.walletStrip}
          >
            <View style={styles.walletIcon}>
              <Ionicons name="wallet-outline" size={18} color="#ffffff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.walletLabel}>WMPC Wallet</Text>
              <Text style={styles.walletValue}>
                {formatMoney(data.walletBalance, currency)}
              </Text>
            </View>
            <Badge label="Top up" tone="primary" />
            <Ionicons
              name="chevron-forward"
              size={16}
              color={colors.text.muted}
            />
          </Pressable>
        ) : null}

        {liveNow.length ? (
          <View style={styles.section}>
            <SectionHeader
              title="Live now"
              subtitle="Shop while vendors are on air"
              actionLabel="See all"
              onAction={() => navigation.navigate("Live")}
            />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{
                gap: spacing.md,
                paddingHorizontal: spacing.lg,
              }}
            >
              {liveNow.map((stream) => (
                <Pressable
                  key={stream.id}
                  onPress={() =>
                    navigation.navigate("LivePlayer", { id: stream.id })
                  }
                  accessibilityRole="button"
                  accessibilityLabel={`Watch live: ${stream.title}`}
                  style={styles.liveCard}
                >
                  <View style={styles.liveThumb}>
                    <Ionicons name="play-circle" size={30} color="#ffffff" />
                    <View style={styles.liveBadge}>
                      <Text style={styles.liveBadgeText}>● LIVE</Text>
                    </View>
                  </View>
                  <Text style={styles.liveTitle} numberOfLines={2}>
                    {stream.title}
                  </Text>
                  <Text style={styles.liveMeta} numberOfLines={1}>
                    {stream.vendor?.vendor_profile?.business_name ??
                      "WMPC vendor"}{" "}
                    · {stream.viewer_count} watching
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        ) : null}

        {sections.enabled("foodVendors") &&
        (data?.foodVendors.length ?? 0) > 0 ? (
          <View style={styles.section}>
            <SectionHeader
              title="Food vendors"
              subtitle="Hot meals and local dishes near you"
              actionLabel="See all"
              onAction={() => navigation.navigate("Food")}
            />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{
                gap: spacing.md,
                paddingHorizontal: spacing.lg,
              }}
            >
              {data?.foodVendors.slice(0, 8).map((vendor) => (
                <Pressable
                  key={vendor.id}
                  onPress={() =>
                    navigation.navigate("FoodVendor", {
                      id: vendor.id,
                      name: vendor.business_name,
                    })
                  }
                  accessibilityRole="button"
                  accessibilityLabel={`Order from ${vendor.business_name}`}
                  style={styles.foodCard}
                >
                  <View style={styles.foodAvatar}>
                    <Ionicons
                      name="restaurant-outline"
                      size={20}
                      color={colors.primary[700]}
                    />
                  </View>
                  <Text style={styles.foodName} numberOfLines={1}>
                    {vendor.business_name}
                  </Text>
                  <Text style={styles.foodMeta} numberOfLines={1}>
                    {vendor.delivery_time_minutes
                      ? `${vendor.delivery_time_minutes} min`
                      : "Menu available"}
                    {vendor.is_open === false ? " · Closed" : ""}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        ) : null}

        {vendors.length ? (
          <View style={styles.section}>
            <SectionHeader
              title="Top rated vendors"
              actionLabel="All stores"
              onAction={() => navigation.navigate("StoreList")}
            />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{
                gap: spacing.md,
                paddingHorizontal: spacing.lg,
              }}
            >
              {vendors.map((vendor) => (
                <Pressable
                  key={vendor.id}
                  onPress={() =>
                    navigation.navigate("VendorStore", {
                      id: vendor.id,
                      name: vendor.name,
                    })
                  }
                  accessibilityRole="button"
                  accessibilityLabel={`Visit ${vendor.name}`}
                  style={styles.vendorCard}
                >
                  <View style={styles.vendorAvatar}>
                    <Text style={styles.vendorInitials}>{vendor.initials}</Text>
                  </View>
                  <Text style={styles.vendorName} numberOfLines={1}>
                    {vendor.name}
                  </Text>
                  <Text style={styles.vendorMeta}>
                    ★ {vendor.rating > 0 ? vendor.rating.toFixed(1) : "New"}
                    {vendor.reviews ? ` (${vendor.reviews})` : ""}
                  </Text>
                  {vendor.isVerified ? (
                    <Badge label="Verified" tone="success" />
                  ) : null}
                </Pressable>
              ))}
            </ScrollView>
          </View>
        ) : null}

        {sections.enabled("featuredProducts") ? (
          <View style={styles.section}>
            <SectionHeader
              title="Featured products"
              actionLabel="Shop all"
              onAction={() =>
                navigation.navigate("ProductList", {
                  title: "Shop all products",
                })
              }
            />
            {(data?.products.length ?? 0) === 0 ? (
              <EmptyState
                title="No products published yet"
                message="Published marketplace products will appear here as vendors list them."
              />
            ) : (
              <View style={styles.grid}>
                {(data?.products ?? []).slice(0, 6).map((product) => (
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
            )}
          </View>
        ) : null}

        {deals.length ? (
          <View style={styles.section}>
            <SectionHeader
              title="Deals & price offers"
              subtitle="Live discounts from verified vendors"
              actionLabel="All deals"
              onAction={() =>
                navigation.navigate("ProductList", {
                  deals: true,
                  title: "Deals & flash sales",
                })
              }
            />
            <ProductRail
              products={deals}
              onSelect={(product) =>
                navigation.navigate("Product", { id: product.id })
              }
            />
          </View>
        ) : null}

        {sections.enabled("discoverBestSellers") ? (
          <View style={styles.section}>
            <SectionHeader
              title="Discover best sellers"
              subtitle="What shoppers are buying most"
            />
            <ProductRail
              products={bestSellers}
              onSelect={(product) =>
                navigation.navigate("Product", { id: product.id })
              }
            />
          </View>
        ) : null}

        {isAuthenticated && (data?.personalized.length ?? 0) > 0 ? (
          <View style={styles.section}>
            <SectionHeader
              title="Picked for you"
              subtitle={`Based on your activity, ${user?.firstName ?? "shopper"}`}
              actionLabel="More"
              onAction={() => navigation.navigate("Recommendations")}
            />
            <ProductRail
              products={data?.personalized ?? []}
              onSelect={(product) =>
                navigation.navigate("Product", { id: product.id })
              }
            />
          </View>
        ) : null}

        {sections.enabled("upcomingEvents") &&
        (data?.events.length ?? 0) > 0 ? (
          <View style={styles.section}>
            <SectionHeader
              title="Upcoming events & tickets"
              actionLabel="See all"
              onAction={() => navigation.navigate("Events")}
            />
            <Panel padded={false}>
              {data?.events.slice(0, 3).map((event, index) => (
                <ListRow
                  key={event.id}
                  icon="calendar-outline"
                  title={event.title}
                  subtitle={`${event.venue ?? event.location ?? "Venue to be announced"} · ${new Date(event.start_at).toLocaleDateString("en-NG", { dateStyle: "medium" })}`}
                  onPress={() =>
                    navigation.navigate("EventDetail", { id: event.id })
                  }
                  last={index === Math.min(data?.events.length ?? 0, 3) - 1}
                />
              ))}
            </Panel>
          </View>
        ) : null}

        {sections.enabled("announcements") &&
        (data?.announcements.length ?? 0) > 0 ? (
          <View style={styles.section}>
            <SectionHeader
              title="Marketplace announcements"
              actionLabel={expandedAnnouncements ? "Show less" : "Read more"}
              onAction={() => setExpandedAnnouncements((value) => !value)}
            />
            <Panel padded={false}>
              {(expandedAnnouncements
                ? data?.announcements
                : data?.announcements.slice(0, 2)
              )?.map((item, index) => (
                <ListRow
                  key={item.id}
                  icon="megaphone-outline"
                  title={item.title}
                  subtitle={
                    expandedAnnouncements
                      ? item.message
                      : truncate(item.message, 80)
                  }
                  onPress={
                    item.internal_url
                      ? () => openPath(navigation as never, item.internal_url)
                      : undefined
                  }
                  last={
                    index ===
                    (expandedAnnouncements
                      ? (data?.announcements.length ?? 0)
                      : 2) -
                      1
                  }
                />
              ))}
            </Panel>
          </View>
        ) : null}

        {canSell ? (
          <View style={styles.section}>
            <SubscriptionPromo
              onPress={() => navigation.navigate("Subscriptions")}
            />
          </View>
        ) : null}

        {isAuthenticated && (data?.recentlyViewed.length ?? 0) > 0 ? (
          <View style={styles.section}>
            <SectionHeader
              title="Recently viewed"
              actionLabel="View all"
              onAction={() => navigation.navigate("RecentlyViewed")}
            />
            <ProductRail
              products={data?.recentlyViewed ?? []}
              onSelect={(product) =>
                navigation.navigate("Product", { id: product.id })
              }
            />
          </View>
        ) : null}

        <View style={styles.section}>
          <SectionHeader
            title="Grow on WMPC"
            subtitle="Tools for vendors, creators and partners"
          />
          <View style={styles.promoGrid}>
            <PromoTile
              icon="storefront-outline"
              title="Sell on WMPC"
              body="Open a store, list every product type and get paid through WMPC settlements."
              action="Open my workspace"
              onPress={() =>
                user?.roleName === "VENDOR"
                  ? navigation.navigate("VendorWorkspace")
                  : navigation.navigate("Register")
              }
            />
            <PromoTile
              icon="radio-outline"
              title="Go live"
              body="Broadcast a live shopping show and sell while viewers watch."
              action="Live studio"
              onPress={() =>
                user?.roleName === "VENDOR"
                  ? navigation.navigate("VendorWorkspace")
                  : navigation.navigate("Live")
              }
            />
            <PromoTile
              icon="book-outline"
              title="Help Center"
              body="Guides for buying, selling, payments, delivery and account security."
              action="Read guides"
              onPress={() => navigation.navigate("Help")}
            />
            <PromoTile
              icon="bicycle-outline"
              title="Deliver with WMPC"
              body="Accept delivery jobs, update shipment status and upload proof of delivery."
              action="Delivery hub"
              onPress={() =>
                user?.roleName === "DELIVERY"
                  ? navigation.navigate("DeliveryWorkspace")
                  : navigation.navigate("Register")
              }
            />
          </View>
        </View>

        <View style={styles.trust}>
          {[
            {
              icon: "shield-checkmark-outline" as const,
              label: "Buyer protection",
            },
            { icon: "card-outline" as const, label: "Secure payments" },
            { icon: "cube-outline" as const, label: "Tracked delivery" },
            { icon: "people-outline" as const, label: "Verified vendors" },
          ].map((item) => (
            <View key={item.label} style={styles.trustItem}>
              <Ionicons
                name={item.icon}
                size={18}
                color={colors.primary[700]}
              />
              <Text style={styles.trustLabel}>{item.label}</Text>
            </View>
          ))}
        </View>

        <Pressable
          onPress={() => navigation.navigate("Info", { page: "about" })}
          style={styles.footer}
          accessibilityRole="link"
        >
          <Text style={styles.footerText}>
            © {new Date().getFullYear()} WINDELS Marketplace Community
          </Text>
          <Text style={styles.footerSub}>Shop. Sell. Succeed.</Text>
        </Pressable>
      </RefreshScrollView>

      {error && data ? (
        <View style={styles.offlineBar}>
          <Ionicons name="cloud-offline-outline" size={15} color="#ffffff" />
          <Text style={styles.offlineText} numberOfLines={1}>
            Showing saved results — pull to retry
          </Text>
        </View>
      ) : null}
    </View>
  );
}

function PromoTile({
  icon,
  title,
  body,
  action,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  body: string;
  action: string;
  onPress: () => void;
}) {
  return (
    <View style={styles.promoTile}>
      <View style={styles.promoIcon}>
        <Ionicons name={icon} size={19} color={colors.primary[700]} />
      </View>
      <Text style={styles.promoTitle}>{title}</Text>
      <Text style={styles.promoBody}>{body}</Text>
      <Button
        title={action}
        size="sm"
        variant="secondary"
        onPress={onPress}
        style={{ marginTop: spacing.sm, alignSelf: "flex-start" }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  scrollBody: { paddingBottom: 110 },
  heroSkeleton: {
    height: 208,
    borderRadius: radius.xl,
    backgroundColor: colors.silver[200],
  },
  announcement: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: "#fce588",
    paddingHorizontal: spacing.md,
    paddingVertical: 9,
  },
  announcementText: {
    ...typography.small,
    color: colors.chrome[900],
    flex: 1,
    fontWeight: "600",
  },
  walletStrip: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.card,
  },
  walletIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    backgroundColor: colors.chrome[900],
    alignItems: "center",
    justifyContent: "center",
  },
  walletLabel: {
    ...typography.micro,
    color: colors.text.muted,
    fontWeight: "700",
  },
  walletValue: { ...typography.subtitle, color: colors.text.primary },
  section: { marginTop: spacing.xl },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    justifyContent: "space-between",
  },
  liveCard: { width: 168 },
  liveThumb: {
    height: 100,
    borderRadius: radius.lg,
    backgroundColor: colors.chrome[900],
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  liveBadge: {
    position: "absolute",
    top: 7,
    left: 7,
    backgroundColor: colors.live,
    borderRadius: radius.xs,
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  liveBadgeText: { color: "#ffffff", fontSize: 8, fontWeight: "800" },
  liveTitle: {
    ...typography.small,
    fontWeight: "700",
    color: colors.text.primary,
    marginTop: 5,
  },
  liveMeta: { ...typography.small, color: colors.text.muted },
  foodCard: {
    width: 124,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: "center",
    gap: 4,
  },
  foodAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primary[50],
    alignItems: "center",
    justifyContent: "center",
  },
  foodName: {
    ...typography.small,
    fontWeight: "700",
    color: colors.text.primary,
    textAlign: "center",
  },
  foodMeta: {
    ...typography.micro,
    color: colors.text.muted,
    textAlign: "center",
    letterSpacing: 0,
  },
  vendorCard: {
    width: 132,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: "center",
    gap: 4,
  },
  vendorAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary[100],
    alignItems: "center",
    justifyContent: "center",
  },
  vendorInitials: { ...typography.subtitle, color: colors.primary[800] },
  vendorName: {
    ...typography.small,
    fontWeight: "700",
    color: colors.text.primary,
    textAlign: "center",
  },
  vendorMeta: {
    ...typography.micro,
    color: colors.text.muted,
    letterSpacing: 0,
  },
  promoGrid: { paddingHorizontal: spacing.lg, gap: spacing.sm },
  promoTile: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: 4,
    ...shadows.card,
  },
  promoIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    backgroundColor: colors.primary[50],
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  promoTitle: { ...typography.subtitle, color: colors.text.primary },
  promoBody: {
    ...typography.caption,
    color: colors.text.muted,
    lineHeight: 17,
  },
  trust: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    marginTop: spacing.xl,
  },
  trustItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    flexGrow: 1,
  },
  trustLabel: {
    ...typography.small,
    color: colors.text.secondary,
    fontWeight: "600",
  },
  footer: { alignItems: "center", marginTop: spacing.xxl, gap: 2 },
  footerText: { ...typography.small, color: colors.text.muted },
  footerSub: {
    ...typography.micro,
    color: colors.text.faint,
    letterSpacing: 0.6,
  },
  offlineBar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: colors.chrome[900],
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  offlineText: { ...typography.small, color: "#ffffff", flex: 1 },
});
