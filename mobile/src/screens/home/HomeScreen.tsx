import React, { useCallback, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import type { ScrollViewInstance } from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { HomeHeader } from "../../components/home/HomeHeader";
import { VoiceSearchSheet } from "../../components/catalog/VoiceSearchSheet";
import { CategoryStrip } from "../../components/catalog/CategoryStrip";
import { RefreshScrollView } from "../../components/ui/Layout";
import { ProductSkeletonRow } from "../../components/ui/Loading";
import { ErrorState } from "../../components/ui/EmptyState";
import { useAsync } from "../../hooks/useAsync";
import { matchesRealtimeTypes, useRealtimeRefresh } from "../../realtime/useRealtimeRefresh";
import {
  getActiveHomepage,
  getPersonalizedRecommendations,
  getStorefrontFeed,
  listAnnouncements,
  listCategories,
  listLiveStreams,
} from "../../services/catalog.service";
import {
  getBanners,
  listFoodVendors,
  listUpcomingEvents,
} from "../../services/content.service";
import {
  toSponsoredAds,
  type SponsoredAd,
} from "../../components/home/sections/sponsoredAds";
import { getWallet } from "../../services/account.service";
import { useAppSelector } from "../../store";
import type { RootStackParamList } from "../../navigation/types";
import { openPath } from "../../navigation/linkRouter";
import { serviceCategoryForTile } from "../../constants/serviceCategories";
import { colors, radius, spacing, typography } from "../../theme/tokens";
import { shuffleProducts } from "../../utils/shuffle";
import type {
  EventSummary,
  FoodVendor,
  HomeAnnouncement,
  HomeVendor,
  Product,
  ProductCategory,
} from "../../types";
import { SideBySide } from "../../components/home/sections/primitives";
import {
  MarketplaceHeroSlider,
  SponsoredAdBanners,
  heroLayout,
  heroSlides,
} from "../../components/home/sections/hero";
import {
  AnnouncementsCard,
  FoodVendorsCard,
  HomeFooter,
  LiveNowCard,
  OtherServicesRail,
  PopularCategoriesCard,
  VendorSubscriptionCard,
} from "../../components/home/sections/discovery";
import { BrowsingHistoryRecommendationsCard } from "../../components/home/sections/browsingHistory";
import {
  CategoryShowcase,
  DiscoverBestSellersCard,
  FeaturedProductsCard,
  ProductShelfCard,
  PromoCards,
  newestProducts,
  pickProductsForYou,
} from "../../components/home/sections/commerce";
import { GiftCardsCard } from "../../components/home/sections/giftCards";
import {
  ProfessionalServicesCard,
  RfqRequestCard,
  TopRatedVendorsCard,
  TrustServiceBar,
  UpcomingEventsSection,
  WalletStrip,
} from "../../components/home/sections/engage";

type RootNav = NativeStackNavigationProp<RootStackParamList>;

interface HomeData {
  homepage: Awaited<ReturnType<typeof getActiveHomepage>>;
  categories: ProductCategory[];
  products: Product[];
  streams: Awaited<ReturnType<typeof listLiveStreams>>;
  announcements: HomeAnnouncement[];
  events: EventSummary[];
  foodVendors: FoodVendor[];
  walletBalance: number | null;
  personalized: Product[];
  /** Real active campaign banners; empty when none are live or the load failed. */
  sponsoredAds: SponsoredAd[];
}

type SectionNode = {
  key: string;
  order: number;
  node: React.ReactNode;
};

export function HomeScreen() {
  const navigation = useNavigation<RootNav>();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const currency = useAppSelector((state) => state.prefs.currency);
  const { width: windowWidth } = useWindowDimensions();
  /**
   * The hero row's own width, measured after layout.
   *
   * `useWindowDimensions` reports the window, which on web includes the
   * scrollbar and can be wider than the element the hero renders into. Sizing
   * the ad column from the window then left it wider than the space it had, so
   * it pushed past the right edge on tablets. Measuring the row instead makes
   * the columns add up to the space that actually exists.
   */
  const [heroRowWidth, setHeroRowWidth] = useState<number | null>(null);
  // Dictation is a sheet over the current page: the shopper speaks, then lands
  // on Search already filled in. Nothing is submitted until a final transcript
  // arrives, so cancelling leaves the page untouched.
  const [voiceOpen, setVoiceOpen] = useState(false);
  const locale = useAppSelector((state) => state.prefs.locale);
  // One source of truth for the hero's responsive maths (breakpoint, widths,
  // phone-scaled slider height) — see `heroLayout` in sections/hero.
  const {
    wide: wideHero,
    adColumnWidth,
    sliderHeight,
    sliderWidth,
  } = heroLayout(windowWidth, heroRowWidth ?? undefined);

  const { data, loading, refreshing, error, refresh, reload } =
    useAsync<HomeData>(async () => {
      const [
        homepage,
        categories,
        products,
        streams,
        announcements,
        events,
        foodVendors,
        wallet,
        personalized,
        bannerLoad,
      ] = await Promise.all([
        getActiveHomepage().catch(() => null),
        listCategories().catch(() => [] as ProductCategory[]),
        getStorefrontFeed(24).catch(() => [] as Product[]),
        listLiveStreams(8).catch(() => []),
        listAnnouncements(6).catch(() => []),
        listUpcomingEvents(4).catch(() => []),
        listFoodVendors().catch(() => [] as FoodVendor[]),
        isAuthenticated ? getWallet().catch(() => null) : Promise.resolve(null),
        isAuthenticated
          ? getPersonalizedRecommendations(12).catch(() => [] as Product[])
          : Promise.resolve([] as Product[]),
        getBanners("STOREFRONT_TOP"),
      ]);
      // A failed banner load hides the ads (logged in getBanners); it must not
      // fail the whole home screen.
      const sponsoredAds = bannerLoad.ok ? toSponsoredAds(bannerLoad.banners) : [];
      return {
        homepage,
        categories,
        products,
        streams,
        announcements,
        events,
        foodVendors,
        walletBalance: wallet ? Number(wallet.balance ?? 0) : null,
        personalized,
        sponsoredAds,
      };
    }, [isAuthenticated]);
  // Stale-while-revalidate window for focus-driven refetches. Every tab
  // switch back to Home used to re-fire all nine home endpoints; realtime
  // invalidations and pull-to-refresh stay immediate, only the automatic
  // focus refetch is skipped while the data is younger than this window.
  const HOME_FOCUS_STALE_MS = 30_000;
  // Stamp at mount: the useAsync initial load already covers the first focus.
  const lastHomeFetchAt = useRef(Date.now());
  const stampedRefresh = useCallback(async () => {
    lastHomeFetchAt.current = Date.now();
    await refresh();
  }, [refresh]);

  useRealtimeRefresh(stampedRefresh, matchesRealtimeTypes("product.", "inventory.", "announcement.", "featureFlag.", "settings.", "order.", "payment.", "wallet."));

  useFocusEffect(
    useCallback(() => {
      // Wallet balance and catalog change while the shopper is away, but not
      // when the home payload is still fresh (and never for guests, whose
      // home contains nothing account-specific).
      if (!isAuthenticated) return;
      if (Date.now() - lastHomeFetchAt.current < HOME_FOCUS_STALE_MS) return;
      lastHomeFetchAt.current = Date.now();
      void refresh();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isAuthenticated, refresh]),
  );

  const open = useCallback(
    (url: string) => openPath(navigation as never, url),
    [navigation],
  );

  const configSections = useMemo(
    () => data?.homepage?.config?.sections ?? [],
    [data?.homepage],
  );
  const sections = useMemo(() => {
    const map = new Map(configSections.map((section) => [section.key, section]));
    return {
      enabled: (key: string) => map.get(key)?.enabled !== false,
      order: (key: string, fallback: number) => map.get(key)?.order ?? fallback,
    };
  }, [configSections]);

  const products = useMemo(() => data?.products ?? [], [data?.products]);
  const slides = useMemo(
    () => heroSlides(data?.homepage ?? null),
    [data?.homepage],
  );
  const vendors = useMemo<HomeVendor[]>(() => {
    const map = new Map<number, HomeVendor>();
    for (const product of products) {
      if (!product.vendor_id || map.has(product.vendor_id)) continue;
      const name = product.vendor?.vendor_profile?.business_name ?? "WMPC vendor";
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
    return Array.from(map.values()).sort((a, b) => b.rating - a.rating);
  }, [products]);

  const featured = useMemo(() => shuffleProducts(products).slice(0, 24), [products]);
  const picks = useMemo(() => {
    const source =
      (data?.personalized ?? []).length > 0
        ? data?.personalized ?? []
        : pickProductsForYou(products, products.length);
    return shuffleProducts(source).slice(0, 12);
  }, [data?.personalized, products]);
  // More products should preserve chronological order (newest first), not shuffled randomness — mirrors web MoreProducts
  const moreProducts = useMemo(() => newestProducts(products, 12), [products]);

  const goProduct = useCallback(
    (product: Product) => navigation.navigate("Product", { id: product.id }),
    [navigation],
  );
  const goCategory = useCallback(
    (category: ProductCategory) =>
      navigation.navigate("ProductList", {
        categoryId: category.id,
        categoryName: category.name,
        title: category.name,
      }),
    [navigation],
  );
  const search = useCallback(
    (query: string) =>
      navigation.navigate("ProductList", {
        q: query,
        title: `Results for “${query}”`,
      }),
    [navigation],
  );

  if (loading && !data) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <HomeHeader onSearch={() => navigation.navigate("Search")} />
        <View style={{ padding: spacing.md, gap: spacing.md }}>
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

  const eventsLoading = loading && !data?.events.length;

  /* ---- sections, ordered exactly like the web MarketplaceHome ---- */
  const nodes: SectionNode[] = [];

  const heroExtras = (
    <View style={{ gap: spacing.md }}>
      {/* Legacy stored layout key; the customer-facing section is Other Services. */}
      {sections.enabled("nigeriaServices") ? (
        <OtherServicesRail
          onOpen={(service) => {
            // Identity / business tiles are services providers post into a
            // category; airtime, data and bills keep the purchase screen.
            const category = serviceCategoryForTile(
              service.type,
              service.label ?? service.type,
            );
            if (category) {
              navigation.navigate("ServiceCategory", { slug: category.slug });
              return;
            }
            navigation.navigate("Services", { type: service.type });
          }}
          onSeeAll={() => navigation.navigate("Services")}
        />
      ) : null}
      <LiveNowCard
        streams={data?.streams ?? []}
        onOpen={(stream) =>
          navigation.navigate("LivePlayer", { id: stream.id })
        }
        onSeeAll={() => navigation.navigate("Live")}
      />
    </View>
  );

  const vendorSubscriptionsCard = (
    <VendorSubscriptionCard
      vendors={vendors}
      onPress={() => navigation.navigate("Subscriptions")}
      onOpenVendor={(vendor) =>
        navigation.navigate("VendorStore", { id: vendor.id, name: vendor.name })
      }
      // Fills the row it shares with the announcements on tablets, so both
      // cards end on the same line; a no-op when it stacks on phones.
      style={{ flexGrow: 1 }}
    />
  );

  const announcementsPanel = (
    <AnnouncementsCard
      style={{ flexGrow: 1 }}
      announcements={data?.announcements ?? []}
      onOpen={(announcement) =>
        open(
          announcement.internal_url ??
            announcement.cta_destination ??
            "/notification-center",
        )
      }
      onViewAll={() => navigation.navigate("Notifications")}
    />
  );

  if (sections.enabled("hero")) {
    nodes.push({
      key: "hero",
      order: sections.order("hero", 10),
      node: (
        <View style={{ gap: spacing.md }}>
          {/* Phones: the slider first at full content width, then the two
              sponsored banners stacked underneath it. From 768px the banners
              sit in a 280–360px column beside the slider, exactly like the web
              `MarketplaceHero` — the tablet/desktop arrangement is untouched. */}
          <View
            onLayout={(event) => {
              const next = Math.round(event.nativeEvent.layout.width);
              setHeroRowWidth((current) => (current === next ? current : next));
            }}
            style={{
              flexDirection: wideHero ? "row" : "column",
              gap: spacing.md,
              alignItems: "stretch",
              // The row can never push past its parent: children may shrink.
              width: "100%",
              minWidth: 0,
            }}
          >
            <View
              style={
                wideHero
                  ? { flex: 1, minWidth: 0 }
                  : { width: "100%", minWidth: 0 }
              }
            >
              <MarketplaceHeroSlider
                slides={slides}
                onPressCta={open}
                width={sliderWidth}
                height={sliderHeight}
              />
            </View>
            {(data?.sponsoredAds ?? []).length > 0 ? (
            <View
              style={
                wideHero
                  ? {
                      // Basis (not a hard width) plus `flexShrink` lets the
                      // column give way instead of overflowing when the row is
                      // narrower than the maths assumed.
                      flexBasis: adColumnWidth,
                      flexGrow: 0,
                      flexShrink: 1,
                      width: adColumnWidth,
                      maxWidth: adColumnWidth,
                      minWidth: 0,
                    }
                  : { width: "100%", minWidth: 0 }
              }
            >
              <SponsoredAdBanners
                ads={data?.sponsoredAds ?? []}
                onOpen={open}
                layout={wideHero ? "column" : "auto"}
              />
            </View>
            ) : null}
          </View>
          {heroExtras}
          {/*
            From tablet up the announcements sit beside the vendor
            subscriptions card instead of stacked below it, so the two
            half-height panels share one row. Phones keep them stacked — two
            cards side by side there would squeeze both into ~180px.
          */}
          {sections.enabled("announcements") ? (
            wideHero ? (
              <SideBySide>
                {vendorSubscriptionsCard}
                {announcementsPanel}
              </SideBySide>
            ) : (
              <>
                {vendorSubscriptionsCard}
                {announcementsPanel}
              </>
            )
          ) : (
            vendorSubscriptionsCard
          )}
        </View>
      ),
    });
  } else if (sections.enabled("announcements")) {
    nodes.push({
      key: "announcements",
      order: sections.order("announcements", 20),
      node: announcementsPanel,
    });
  }

  if (isAuthenticated && data?.walletBalance != null) {
    nodes.push({
      key: "wallet",
      order: sections.order("hero", 10) + 1,
      node: (
        <WalletStrip
          balance={data.walletBalance}
          currency={currency}
          onPress={() => navigation.navigate("Wallet")}
        />
      ),
    });
  }

  if (sections.enabled("foodVendors")) {
    nodes.push({
      key: "foodVendors",
      order: sections.order("foodVendors", 25),
      node: (
        <FoodVendorsCard
          vendors={data?.foodVendors ?? []}
          onOpen={(vendor) =>
            navigation.navigate("FoodVendor", {
              id: vendor.id,
              name: vendor.business_name,
            })
          }
          onSeeAll={() => navigation.navigate("Food")}
        />
      ),
    });
  }

  if (sections.enabled("popularCategories")) {
    nodes.push({
      key: "popularCategories",
      order: sections.order("popularCategories", 30),
      node: (
        <PopularCategoriesCard
          categories={data?.categories ?? []}
          onSelect={goCategory}
          onViewAll={() => navigation.navigate("Categories")}
        />
      ),
    });
  }

  if (sections.enabled("discoverBestSellers")) {
    nodes.push({
      key: "discoverBestSellers",
      order: sections.order("discoverBestSellers", 35),
      node: (
        <DiscoverBestSellersCard
          products={products}
          onSelect={goProduct}
          onViewAll={() => navigation.navigate("ProductList", { title: "Shop all products" })}
        />
      ),
    });
  }

  if (sections.enabled("featuredProducts")) {
    nodes.push({
      key: "featuredProducts",
      order: sections.order("featuredProducts", 40),
      node: (
        <FeaturedProductsCard
          products={featured}
          onSelect={goProduct}
          onViewAll={() => navigation.navigate("ProductList", { title: "Shop all products" })}
        />
      ),
    });
  }

  if (sections.enabled("productPickForYou")) {
    nodes.push({
      key: "productPickForYou",
      order: sections.order(
        "productPickForYou",
        sections.order("moreProducts", 45) - 1,
      ),
      node: (
        <ProductShelfCard
          title="Product pick for you"
          subtitle={
            isAuthenticated && (data?.personalized ?? []).length
              ? "Personal picks based on your marketplace activity."
              : "Top-rated and popular picks from the marketplace."
          }
          products={picks}
          onSelect={goProduct}
          onViewAll={() => navigation.navigate("Recommendations")}
          actionLabel="View all →"
          emptyText="Published marketplace products will appear here."
        />
      ),
    });
  }

  if (sections.enabled("categoryShowcase")) {
    nodes.push({
      key: "categoryShowcase",
      order: sections.order(
        "categoryShowcase",
        sections.order(
          "productPickForYou",
          sections.order("moreProducts", 45) - 1,
        ),
      ),
      node: <CategoryShowcase onSearch={search} />,
    });
  }

  if (sections.enabled("moreProducts")) {
    nodes.push({
      key: "moreProducts",
      order: sections.order("moreProducts", 45),
      node: (
        <ProductShelfCard
          title="More products to explore"
          subtitle="Newly added on the marketplace."
          products={moreProducts}
          onSelect={goProduct}
          onViewAll={() => navigation.navigate("ProductList", { title: "Shop all products" })}
          actionLabel="View all →"
        />
      ),
    });
  }

  if (sections.enabled("giftCards")) {
    nodes.push({
      key: "giftCards",
      // Gift-card line sits on a straight line directly below More products
      // to explore — WMPC native gift cards + external gift card brands,
      // just like the web marketplace.
      order: sections.order("moreProducts", 45) + 0.01,
      node: <GiftCardsCard onOpen={open} />,
    });
  }

  nodes.push({
    key: "browsingHistoryRecommendations",
    // Keep this rail just below the gift-card line (and directly below More
    // products to explore when the gift-card section is disabled) on every
    // homepage configuration, just like the web marketplace.
    order: sections.order("moreProducts", 45) + 0.02,
    node: <BrowsingHistoryRecommendationsCard onSelect={goProduct} />,
  });

  if (sections.enabled("promotions")) {
    nodes.push({
      key: "promotions",
      order: sections.order("promotions", 50),
      node: <PromoCards isAuthenticated={isAuthenticated} onOpen={open} />,
    });
  }

  if (sections.enabled("upcomingEvents")) {
    nodes.push({
      key: "upcomingEvents",
      order: sections.order("upcomingEvents", 65),
      node: (
        <UpcomingEventsSection
          events={data?.events ?? []}
          loading={eventsLoading}
          onOpenEvent={(event) =>
            navigation.navigate("EventDetail", { id: event.id })
          }
          onViewAll={() => navigation.navigate("Events")}
        />
      ),
    });
  }

  if (sections.enabled("rfqRequest")) {
    nodes.push({
      key: "rfqRequest",
      order: sections.order("rfqRequest", 66),
      node: (
        <RfqRequestCard
          onOpenMessages={() => navigation.navigate("Messages")}
          onSignIn={() => navigation.navigate("Auth")}
        />
      ),
    });
  }

  if (sections.enabled("professionalServices")) {
    nodes.push({
      key: "professionalServices",
      order: sections.order("professionalServices", 67),
      node: (
        <ProfessionalServicesCard
          onOpenCategory={(slug) => navigation.navigate("ServiceCategory", { slug })}
          onSeeAll={() => navigation.navigate("ServiceCategory")}
          onRegister={() => navigation.navigate("PostService")}
        />
      ),
    });
  }

  if (sections.enabled("topVendors")) {
    nodes.push({
      key: "topVendors",
      order: 1000,
      node: (
        <TopRatedVendorsCard
          vendors={vendors}
          onOpenVendor={(vendor) =>
            navigation.navigate("VendorStore", {
              id: vendor.id,
              name: vendor.name,
            })
          }
          onViewAll={() => navigation.navigate("StoreList")}
          onSignIn={() => navigation.navigate("Auth")}
        />
      ),
    });
  }

  if (sections.enabled("trust")) {
    nodes.push({
      key: "trust",
      order: 1100,
      node: <TrustServiceBar onOpen={open} />,
    });
  }

  const ordered = nodes.sort((a, b) => a.order - b.order);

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
        onVoiceSearch={() => setVoiceOpen(true)}
      />

      <VoiceSearchSheet
        visible={voiceOpen}
        onClose={() => setVoiceOpen(false)}
        locale={locale}
        onResult={(text) => navigation.navigate("Search", { initialQuery: text })}
      />

      <CategoryStrip
        categories={data?.categories ?? []}
        onAll={() => navigation.navigate("Categories")}
        onSelect={goCategory}
      />

      <RefreshScrollView
        ref={scrollRef}
        refreshing={refreshing}
        onRefresh={refresh}
        contentContainerStyle={styles.scrollBody}
      >
        <View style={styles.stack}>
          {ordered.map((section) => (
            <View key={section.key}>{section.node}</View>
          ))}

          <HomeFooter
            flush
            onOpen={open}
            onBackToTop={() =>
              scrollRef.current?.scrollTo({ y: 0, animated: true })
            }
          />
        </View>
      </RefreshScrollView>

      {error && data ? (
        <View style={styles.offlineBar}>
          <Ionicons name="cloud-offline-outline" size={15} color="#ffffff" />
          <Text style={styles.offlineText} numberOfLines={1}>
            Showing saved results — pull to retry
          </Text>
        </View>
      ) : null}

      {loading && data ? (
        <View style={styles.refreshPill}>
          <ActivityIndicator size="small" color="#ffffff" />
        </View>
      ) : null}
    </View>
  );
}


const styles = StyleSheet.create({
  // No trailing padding: the footer is the last block and must meet the icon
  // bar flush (its own legal band supplies the bottom breathing room).
  scrollBody: { paddingBottom: 0 },
  stack: { gap: spacing.md, paddingHorizontal: spacing.md, paddingTop: spacing.md },
  heroSkeleton: {
    height: 312,
    borderRadius: 18,
    backgroundColor: colors.silver[200],
  },
  offlineBar: {
    position: "absolute",
    bottom: 82,
    left: spacing.md,
    right: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.chrome[900],
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    shadowColor: "#000",
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
  },
  offlineText: { ...typography.small, color: "#ffffff", flex: 1 },
  refreshPill: {
    position: "absolute",
    top: 64,
    alignSelf: "center",
    backgroundColor: "rgba(35,47,62,0.85)",
    borderRadius: 16,
    padding: 6,
  },
});
