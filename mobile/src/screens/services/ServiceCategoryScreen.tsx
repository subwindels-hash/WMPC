import React, { useCallback, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { ScrollViewInstance } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { AppHeader, Panel, Screen, SectionHeader } from "../../components/ui/Layout";
import { Button } from "../../components/ui/Button";
import { colors, radius, shadows, spacing, typography } from "../../theme/tokens";
import { formatMoney } from "../../theme/format";
import { useAsync } from "../../hooks/useAsync";
import {
  SERVICE_CATEGORIES,
  getServiceCategory,
  type ServiceCategoryDef,
} from "../../constants/serviceCategories";
import {
  listServiceCategoriesWithListings,
  type ServiceListing,
} from "../../services/serviceListing.service";
import type { RootStackParamList } from "../../navigation/types";
import { ScreenFooter } from "../../components/footer/ScreenFooter";
import useDetectedCountry from "../../hooks/useDetectedCountry";
import { countryName } from "../../lib/countryDetection";

type Props = NativeStackScreenProps<RootStackParamList, "ServiceCategory">;

function vendorName(listing: ServiceListing): string {
  return listing.vendor?.vendor_profile?.business_name ?? "WMPC service provider";
}

function listingPrice(listing: ServiceListing): string {
  const value = listing.display_price ?? listing.price;
  return formatMoney(Number(value ?? 0), listing.currency ?? "NGN");
}

function rating(listing: ServiceListing): string | null {
  const value = Number(listing.average_rating ?? 0);
  if (!Number.isFinite(value) || value <= 0) return null;
  return `${value.toFixed(1)} (${listing.rating_count ?? 0})`;
}

function listingMarket(listing: ServiceListing): string | null {
  const service = listing.service_extension;
  if (!service) return null;
  const delivery = service.delivery_mode === "ONSITE"
    ? "Onsite"
    : service.delivery_mode === "HYBRID"
      ? "Remote or onsite"
      : service.delivery_mode === "REMOTE"
        ? "Remote"
        : null;
  const location = [service.city_name, service.state_name, service.country_name]
    .filter(Boolean)
    .join(", ");
  return [delivery, location].filter(Boolean).join(" · ") || null;
}

/**
 * Service category page — the destination for every service link on the
 * storefront. Shows the category that fits the service, the providers who have
 * posted into it, and the entry point for posting a new service.
 */
export function ServiceCategoryScreen({ navigation, route }: Props) {
  const scrollRef = useRef<ScrollViewInstance>(null);
  const slug = route.params?.slug;
  const category = getServiceCategory(slug);
  const detectedCountry = useDetectedCountry();
  const [international, setInternational] = useState(false);
  const globalMarket = international || !detectedCountry;
  const loadCatalog = useCallback(
    () => listServiceCategoriesWithListings(globalMarket ? {} : { country: detectedCountry }),
    [detectedCountry, globalMarket],
  );
  const catalog = useAsync(loadCatalog, [detectedCountry, globalMarket]);
  const groups = useMemo(() => catalog.data ?? [], [catalog.data]);
  const active = useMemo(
    () => groups.find((group) => group.category.slug === category?.slug) ?? null,
    [groups, category?.slug],
  );
  const total = useMemo(
    () => groups.reduce((sum, group) => sum + group.listings.length, 0),
    [groups],
  );

  const openCategory = useCallback(
    (next: ServiceCategoryDef) => navigation.navigate("ServiceCategory", { slug: next.slug }),
    [navigation],
  );
  const postService = useCallback(
    (options?: { categorySlug?: string; title?: string }) =>
      navigation.navigate("PostService", {
        slug: options?.categorySlug ?? category?.slug,
        title: options?.title,
      }),
    [navigation, category?.slug],
  );

  const headerTitle = category ? category.name : "Other Services";
  const headerSubtitle = category
    ? "Post your service or hire a provider"
    : "Find local and international providers, or post your own service";

  return (
    <Screen edges={false}>
      <AppHeader
        title={headerTitle}
        subtitle={headerSubtitle}
        onBack={() => navigation.goBack()}
        right={
          category ? undefined : (
            <Pressable
              onPress={() => postService()}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Post your service"
            >
              <Text style={styles.headerAction}>Post a service</Text>
            </Pressable>
          )
        }
      />
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.body}
        refreshControl={
          <RefreshControl refreshing={catalog.refreshing} onRefresh={catalog.refresh} />
        }
      >
        <Panel style={styles.marketPanel}>
          <SectionHeader
            title="Service market"
            subtitle={globalMarket
              ? detectedCountry ? "International — all countries" : "Global marketplace"
              : `${countryName(detectedCountry)} · detected or selected country`}
          />
          <Text style={styles.muted}>
            {globalMarket
              ? detectedCountry
                ? "Browsing every service market without an onsite-country filter."
                : "International discovery is active because no visitor country is known. Choose a country in the footer for local onsite discovery."
              : "Onsite services match this country. Remote, hybrid and location-unspecified services remain included."}
          </Text>
          {detectedCountry ? (
            <Button
              title={globalMarket ? `Browse ${countryName(detectedCountry)}` : "Browse internationally"}
              accessibilityLabel={globalMarket ? `Browse services in ${countryName(detectedCountry)}` : "Browse international services"}
              variant="secondary"
              size="sm"
              icon="globe-outline"
              onPress={() => setInternational((value) => !value)}
            />
          ) : null}
        </Panel>

        {category ? (
          <>
            <Panel style={styles.hero}>
              <View style={styles.heroTop}>
                <Text style={styles.heroIcon} accessibilityElementsHidden>
                  {category.icon}
                </Text>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.heroTitle}>{category.name}</Text>
                  <Text style={styles.heroBlurb}>{category.blurb}</Text>
                </View>
              </View>
              <Button
                title={`Post your service in ${category.name}`}
                icon="add-circle-outline"
                fullWidth
                onPress={() => postService()}
                style={{ marginTop: spacing.md }}
                accessibilityLabel={`Post your service in ${category.name}`}
              />
              {category.examples.length ? (
                <View style={styles.exampleRow}>
                  {category.examples.map((example) => (
                    <Pressable
                      key={example.label}
                      onPress={() => postService({ title: example.label })}
                      accessibilityRole="button"
                      accessibilityLabel={`Post ${example.label} in ${category.name}`}
                      style={({ pressed }) => [styles.exampleChip, pressed && { opacity: 0.75 }]}
                    >
                      <Text style={styles.exampleText}>
                        {example.icon} {example.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </Panel>

            <SectionHeader
              title="Service providers"
              subtitle={
                active && active.listings.length
                  ? `${active.listings.length} ${
                      active.listings.length === 1 ? "listing" : "listings"
                    } in this category`
                  : "Be the first to post here"
              }
            />

            {catalog.loading ? (
              <View style={styles.loading}>
                <ActivityIndicator color={colors.primary[700]} />
              </View>
            ) : catalog.error && !groups.length ? (
              <Panel>
                <SectionHeader title="Services are unavailable" />
                <Text style={styles.muted}>{catalog.error}</Text>
                <Button
                  title="Try again"
                  variant="secondary"
                  onPress={catalog.reload}
                  style={{ marginTop: spacing.md }}
                />
              </Panel>
            ) : active && active.listings.length ? (
              <View style={{ gap: spacing.sm }}>
                {active.listings.map((listing) => (
                  <Pressable
                    key={listing.id}
                    onPress={() => navigation.navigate("Product", { id: listing.id })}
                    accessibilityRole="button"
                    accessibilityLabel={`${listing.name} by ${vendorName(listing)}`}
                    style={({ pressed }) => [styles.listing, pressed && { opacity: 0.9 }]}
                  >
                    <View style={styles.listingBadge}>
                      <Text style={styles.listingBadgeText}>{category.icon}</Text>
                    </View>
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <Text style={styles.listingName} numberOfLines={2}>
                        {listing.name}
                      </Text>
                      <Text style={styles.listingVendor} numberOfLines={1}>
                        {vendorName(listing)}
                      </Text>
                      {listingMarket(listing) ? (
                        <Text style={styles.listingVendor} numberOfLines={1}>
                          {listingMarket(listing)}
                        </Text>
                      ) : null}
                      <View style={styles.listingMeta}>
                        {rating(listing) ? (
                          <Text style={styles.listingRating}>★ {rating(listing)}</Text>
                        ) : (
                          <Text style={styles.listingRating}>New provider</Text>
                        )}
                        <Text style={styles.listingPrice}>{listingPrice(listing)}</Text>
                      </View>
                    </View>
                    <Ionicons name="chevron-forward" size={16} color={colors.text.faint} />
                  </Pressable>
                ))}
              </View>
            ) : (
              <Panel>
                <SectionHeader title="No providers yet" />
                <Text style={styles.muted}>
                  Nobody has posted a {category.name.toLowerCase()} service yet. If this is your
                  trade, post your service here so customers can find you.
                </Text>
                <Button
                  title="Post the first service"
                  onPress={() => postService()}
                  style={{ marginTop: spacing.md }}
                />
              </Panel>
            )}
          </>
        ) : (
          <>
            <Panel style={styles.hero}>
              <Text style={styles.heroTitle}>Browse Other Services categories</Text>
              <Text style={styles.heroBlurb}>
                Explore digital, professional, business, home, technical, consulting, educational,
                local, personal and specialised services from providers in supported countries.
              </Text>
              <Button
                title="Post your service"
                icon="add-circle-outline"
                fullWidth
                onPress={() => postService()}
                style={{ marginTop: spacing.md }}
              />
              <Text style={styles.heroFootnote}>
                {total > 0
                  ? `${total} service ${total === 1 ? "listing" : "listings"} published`
                  : "No service listings published yet"}
              </Text>
            </Panel>

            {catalog.loading ? (
              <View style={styles.loading}>
                <ActivityIndicator color={colors.primary[700]} />
              </View>
            ) : (
              <View style={styles.grid}>
                {(groups.length
                  ? groups.map((group) => group)
                  : SERVICE_CATEGORIES.map((entry) => ({ category: entry, listings: [] }))
                ).map((group) => (
                  <Pressable
                    key={group.category.slug}
                    onPress={() => openCategory(group.category)}
                    accessibilityRole="button"
                    accessibilityLabel={`${group.category.name}, ${group.listings.length} listings`}
                    style={({ pressed }) => [styles.categoryCard, pressed && { opacity: 0.9 }]}
                  >
                    <Text style={styles.categoryIcon} accessibilityElementsHidden>
                      {group.category.icon}
                    </Text>
                    <Text style={styles.categoryName} numberOfLines={2}>
                      {group.category.name}
                    </Text>
                    <Text style={styles.categoryCount}>
                      {group.listings.length
                        ? `${group.listings.length} ${
                            group.listings.length === 1 ? "provider" : "providers"
                          }`
                        : "No providers yet"}
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}
          </>
        )}
        <ScreenFooter
          navigation={navigation}
          onBackToTop={() => scrollRef.current?.scrollTo({ y: 0, animated: true })}
          style={{ marginHorizontal: -spacing.md, marginTop: spacing.md }}
        />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { padding: spacing.md, gap: spacing.md, paddingBottom: 40 },
  headerAction: { ...typography.small, fontWeight: "800", color: colors.primary[700] },
  marketPanel: { gap: spacing.sm },
  hero: { gap: spacing.xs },
  heroTop: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm },
  heroIcon: { fontSize: 34 },
  heroTitle: { ...typography.bodyStrong, fontWeight: "800", color: colors.text.primary },
  heroBlurb: {
    ...typography.small,
    color: colors.text.secondary,
    lineHeight: 18,
    marginTop: 2,
  },
  heroFootnote: {
    ...typography.micro,
    color: colors.text.muted,
    marginTop: spacing.sm,
    letterSpacing: 0,
  },
  exampleRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: spacing.md },
  exampleChip: {
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceMuted,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  exampleText: { ...typography.micro, fontSize: 10, fontWeight: "700", color: colors.text.secondary, letterSpacing: 0 },
  loading: { paddingVertical: spacing.xxl, alignItems: "center" },
  muted: { ...typography.small, color: colors.text.secondary, lineHeight: 18 },
  listing: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    ...shadows.card,
  },
  listingBadge: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    backgroundColor: colors.silver[100],
    alignItems: "center",
    justifyContent: "center",
  },
  listingBadgeText: { fontSize: 19 },
  listingName: { ...typography.bodyStrong, fontSize: 13, fontWeight: "800", color: colors.text.primary },
  listingVendor: { ...typography.micro, fontSize: 10, color: colors.text.muted, letterSpacing: 0 },
  listingMeta: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginTop: 2 },
  listingRating: { ...typography.micro, fontSize: 10, fontWeight: "700", color: colors.primary[700], letterSpacing: 0 },
  listingPrice: { ...typography.micro, fontSize: 10, fontWeight: "800", color: colors.text.primary, letterSpacing: 0 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  categoryCard: {
    width: "48.4%",
    minHeight: 104,
    padding: spacing.md,
    gap: 4,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    ...shadows.card,
  },
  categoryIcon: { fontSize: 24 },
  categoryName: { ...typography.caption, fontWeight: "800", color: colors.text.primary },
  categoryCount: { ...typography.micro, fontSize: 9, color: colors.text.muted, letterSpacing: 0 },
});
