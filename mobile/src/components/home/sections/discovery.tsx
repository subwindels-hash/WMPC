import { Image } from "expo-image";
import React, { useMemo } from "react";
import {
  Pressable,
  StyleSheet,
  StyleProp,
  Text,
  View,
  ViewStyle,
  useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import type {
  FoodVendor,
  HomeAnnouncement,
  HomeLiveStream,
  HomeVendor,
  ProductCategory,
} from "../../../types";
import {
  colors,
  goldGradient,
  radius,
  spacing,
  typography,
} from "../../../theme/tokens";
import { formatMoney } from "../../../theme/format";
import { useAppSelector } from "../../../store";
import useDetectedCountry from "../../../hooks/useDetectedCountry";
import CountryFlag from "../../ui/CountryFlag";
import {
  CardHeader,
  EmptyNote,
  HomeCard,
  RatingStars,
  Rail,
} from "./primitives";
import {
  CATEGORY_EMOJI,
  HERO_ADS,
  OTHER_SERVICES,
  ServiceTile,
} from "./data";
import { MobileFooter } from "../../footer/MobileFooter";

/* ------------------------------------------------------------- hero ads */

/** Two sponsored banners that sit beside the slider on web (stacked on phones). */
export function HeroAdBanners({ onOpen }: { onOpen: (url: string) => void }) {
  const { width } = useWindowDimensions();
  const cardHeight = width >= 640 ? 150 : 118;
  return (
    <View style={styles.adRow}>
      {HERO_ADS.map((ad) => (
        <Pressable
          key={ad.heading}
          onPress={() => onOpen(ad.href)}
          accessibilityRole="button"
          accessibilityLabel={`${ad.eyebrow}: ${ad.heading}`}
          style={[styles.adCard, { height: cardHeight }]}
        >
          <Image source={ad.image} style={StyleSheet.absoluteFill} contentFit="cover" />
          <LinearGradient
            colors={[...ad.gradient]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.adContent}>
            <Text
              style={[styles.adEyebrow, ad.dark && { color: "#ffffff" }]}
              numberOfLines={1}
            >
              {ad.eyebrow.toUpperCase()}
            </Text>
            <Text
              style={[styles.adHeading, ad.dark && { color: "#ffffff" }]}
              numberOfLines={2}
            >
              {ad.heading}
            </Text>
            <View style={styles.adCta}>
              <Text style={styles.adCtaText}>{ad.cta}</Text>
            </View>
          </View>
        </Pressable>
      ))}
    </View>
  );
}

/* -------------------------------------------------- other services */

/**
 * "Other services" rail — airtime, data, bills, identity, business and
 * messaging services, exactly the tiles the web strip renders. The flag
 * beside the title mirrors web: it shows the visitor's detected country
 * (flag pill / account country), defaulting to Nigeria, so a visitor from
 * another market sees their own flag just like the desktop footer does.
 */
export function OtherServicesRail({
  onOpen,
  onSeeAll,
}: {
  onOpen: (service: ServiceTile) => void;
  onSeeAll: () => void;
}) {
  const { width } = useWindowDimensions();
  const country = useDetectedCountry();
  const tileWidth = Math.max(72, (width - spacing.md * 2 - spacing.md * 2 - spacing.sm * 3) / 4);
  return (
    <HomeCard>
      <View style={styles.serviceHeader}>
        <View style={styles.serviceTitleRow}>
          <View style={styles.flag} accessibilityElementsHidden>
            <CountryFlag code={country} size={12} />
          </View>
          <Text style={styles.serviceTitle} accessibilityRole="header">
            Other services
          </Text>
        </View>
        <Pressable
          onPress={onSeeAll}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="See all services"
        >
          <Text style={styles.serviceAction}>See all services</Text>
        </Pressable>
      </View>
      <Rail accessibilityLabel="Other service links" gap={spacing.sm}>
        {OTHER_SERVICES.map((service) => (
          <Pressable
            key={service.type}
            onPress={() => onOpen(service)}
            accessibilityRole="button"
            accessibilityLabel={service.name ?? service.label}
            style={[styles.serviceTile, { width: tileWidth }]}
          >
            <Text style={styles.serviceIcon}>{service.icon}</Text>
            <Text style={styles.serviceLabel} numberOfLines={1}>
              {service.label}
            </Text>
          </Pressable>
        ))}
      </Rail>
    </HomeCard>
  );
}

/* --------------------------------------------------- popular categories */

/**
 * White card with a single horizontal line of circular category icons.
 * The categories never wrap onto a second row: on narrow screens the row
 * scrolls sideways instead.
 */
export function PopularCategoriesCard({
  categories,
  onSelect,
  onViewAll,
}: {
  categories: ProductCategory[];
  onSelect: (category: ProductCategory) => void;
  onViewAll: () => void;
}) {
  const items = categories.slice(0, 8);
  return (
    <HomeCard>
      <CardHeader
        title="Popular Categories"
        actionLabel="View All"
        onAction={onViewAll}
      />
      {items.length ? (
        <Rail
          accessibilityLabel="Popular categories"
          gap={spacing.sm}
          contentStyle={styles.categoryRail}
        >
          {items.map((category) => (
            <Pressable
              key={category.id}
              onPress={() => onSelect(category)}
              accessibilityRole="button"
              accessibilityLabel={category.name}
              style={styles.categoryCell}
            >
              <View style={styles.categoryCircle}>
                <Text style={styles.categoryEmoji}>
                  {CATEGORY_EMOJI[(category.slug || "").toLowerCase()] ??
                    CATEGORY_EMOJI[(category.name || "").toLowerCase().split(/\s+/)[0]] ??
                    "◈"}
                </Text>
              </View>
              <Text style={styles.categoryLabel} numberOfLines={1}>
                {category.name}
              </Text>
            </Pressable>
          ))}
        </Rail>
      ) : (
        <EmptyNote text="Categories will appear when the catalog is published." />
      )}
    </HomeCard>
  );
}

/* ----------------------------------------------------- announcements */

function shortDate(value?: string) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-NG", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function AnnouncementsCard({
  announcements,
  onOpen,
  onViewAll,
  style,
}: {
  announcements: HomeAnnouncement[];
  onOpen: (announcement: HomeAnnouncement) => void;
  onViewAll: () => void;
  /** Lets a parent size the card, e.g. to share a row's height. */
  style?: StyleProp<ViewStyle>;
}) {
  const items = announcements.slice(0, 3);
  return (
    <HomeCard style={style as ViewStyle}>
      <CardHeader
        title="Announcements"
        actionLabel="View All"
        onAction={onViewAll}
      />
      {items.length ? (
        <View>
          {items.map((item, index) => (
            <Pressable
              key={item.id}
              onPress={() => onOpen(item)}
              accessibilityRole="button"
              accessibilityLabel={`${item.title}. ${item.message}`}
              style={[styles.announcementRow, index > 0 && styles.divider]}
            >
              <View style={styles.announcementIcon}>
                <Text style={{ fontSize: 13 }}>{item.icon || "📣"}</Text>
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.announcementTitle} numberOfLines={1}>
                  {item.title}
                </Text>
                <Text style={styles.announcementBody} numberOfLines={2}>
                  {item.message}
                </Text>
                <Text style={styles.announcementDate}>
                  {shortDate(item.created_at)}
                </Text>
              </View>
            </Pressable>
          ))}
          <Pressable
            onPress={onViewAll}
            accessibilityRole="button"
            accessibilityLabel="See all announcements"
            style={[styles.announcementFooter, styles.divider]}
          >
            <Text style={styles.announcementFooterText}>
              See All Announcements
            </Text>
          </Pressable>
        </View>
      ) : (
        <EmptyNote text="No announcements right now." />
      )}
    </HomeCard>
  );
}

/* -------------------------------------------------------------- live now */

function viewerLabel(count: number) {
  if (!count) return "0";
  if (count >= 10000) return `${Math.round(count / 1000)}K`;
  if (count >= 1000) return `${(count / 1000).toFixed(1)}K`;
  return String(count);
}

export function LiveNowCard({
  streams,
  onOpen,
  onSeeAll,
}: {
  streams: HomeLiveStream[];
  onOpen: (stream: HomeLiveStream) => void;
  onSeeAll: () => void;
}) {
  const live = streams.filter((stream) => stream.status === "LIVE").slice(0, 6);
  return (
    <HomeCard>
      <CardHeader title="Live Now" actionLabel="See All" onAction={onSeeAll} />
      {live.length ? (
        <Rail accessibilityLabel="Live shopping streams" gap={spacing.md}>
          {live.map((stream) => (
            <Pressable
              key={stream.id}
              onPress={() => onOpen(stream)}
              accessibilityRole="button"
              accessibilityLabel={`${stream.title}, ${stream.viewer_count} watching`}
              style={styles.liveCard}
            >
              <View style={styles.liveThumb}>
                {stream.thumbnail_url ? (
                  <Image
                    source={{ uri: stream.thumbnail_url }}
                    style={StyleSheet.absoluteFill}
                    contentFit="cover"
                  />
                ) : (
                  <View style={styles.liveFallback}>
                    <Ionicons
                      name="videocam-outline"
                      size={22}
                      color={colors.silver[600]}
                    />
                  </View>
                )}
                <View style={[styles.liveBadge, { backgroundColor: colors.live }]}>
                  <Text style={styles.liveBadgeText}>LIVE</Text>
                </View>
                <View style={styles.viewerBadge}>
                  <Text style={styles.viewerText}>
                    ● {viewerLabel(stream.viewer_count)}
                  </Text>
                </View>
              </View>
              <View style={styles.liveBody}>
                <Text style={styles.liveTitle} numberOfLines={2}>
                  {stream.title}
                </Text>
                <Text style={styles.liveVendor} numberOfLines={1}>
                  By {stream.vendor?.vendor_profile?.business_name ?? "WMPC Vendor"}
                </Text>
                <View style={styles.liveWatch}>
                  <Text style={styles.liveWatchText}>Watch Now</Text>
                  <Ionicons
                    name="arrow-forward"
                    size={10}
                    color={colors.primary[700]}
                  />
                </View>
              </View>
            </Pressable>
          ))}
        </Rail>
      ) : (
        <View style={styles.liveEmpty}>
          <View style={styles.liveEmptyIcon}>
            <Ionicons name="play" size={18} color={colors.primary[700]} />
          </View>
          <Text style={styles.liveEmptyTitle}>No one is live right now</Text>
          <Pressable onPress={onSeeAll} hitSlop={8} accessibilityRole="button">
            <Text style={styles.liveEmptyLink}>See upcoming streams</Text>
          </Pressable>
        </View>
      )}
    </HomeCard>
  );
}

/* ---------------------------------------------------------- food vendors */

export function FoodVendorsCard({
  vendors,
  onOpen,
  onSeeAll,
}: {
  vendors: FoodVendor[];
  onOpen: (vendor: FoodVendor) => void;
  onSeeAll: () => void;
}) {
  const currency = useAppSelector((s) => s.prefs.currency);
  const items = vendors.slice(0, 4);
  return (
    <HomeCard>
      <CardHeader
        title="Food vendors · Quick food order"
        actionLabel="See All"
        onAction={onSeeAll}
      />
      {items.length ? (
        <Rail accessibilityLabel="Food vendors" gap={spacing.md}>
          {items.map((vendor) => (
            <Pressable
              key={vendor.id}
              onPress={() => onOpen(vendor)}
              accessibilityRole="button"
              accessibilityLabel={`${vendor.business_name}, open menu`}
              style={styles.foodCard}
            >
              <View style={styles.foodThumb}>
                {vendor.logo_url ? (
                  <Image
                    source={{ uri: vendor.logo_url }}
                    style={StyleSheet.absoluteFill}
                    contentFit="cover"
                  />
                ) : (
                  <View style={styles.foodFallback}>
                    <Ionicons
                      name="restaurant-outline"
                      size={22}
                      color={colors.accent[700]}
                    />
                  </View>
                )}
                <View
                  style={[
                    styles.foodBadge,
                    {
                      backgroundColor:
                        vendor.is_open === false ? colors.silver[700] : "#059669",
                    },
                  ]}
                >
                  <Text style={styles.foodBadgeText}>
                    {vendor.is_open === false ? "CLOSED" : "OPEN"}
                  </Text>
                </View>
              </View>
              <View style={styles.foodBody}>
                <Text style={styles.foodName} numberOfLines={1}>
                  {vendor.business_name}
                </Text>
                <Text style={styles.foodMeta} numberOfLines={1}>
                  {vendor.delivery_time_minutes
                    ? `${vendor.delivery_time_minutes} min`
                    : "Menu available"}
                  {vendor.delivery_fee
                    ? ` · ${formatMoney(Number(vendor.delivery_fee), currency)}`
                    : ""}
                </Text>
                <RatingStars rating={Number(vendor.rating ?? 0)} />
              </View>
            </Pressable>
          ))}
        </Rail>
      ) : (
        <EmptyNote text="No published food menus are available right now." />
      )}
    </HomeCard>
  );
}

/* --------------------------------------------------- vendor subscriptions */

/** Gold "Support. Save. Succeed." panel with the top vendor avatars. */
export function VendorSubscriptionCard({
  vendors,
  onPress,
  onOpenVendor,
  style,
}: {
  vendors: HomeVendor[];
  onPress: () => void;
  onOpenVendor: (vendor: HomeVendor) => void;
  /** Lets a parent size the panel, e.g. to share a row's height. */
  style?: StyleProp<ViewStyle>;
}) {
  const top = useMemo(() => vendors.slice(0, 4), [vendors]);
  return (
    <LinearGradient
      colors={[...goldGradient]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[styles.gold, style]}
    >
      <Text style={styles.goldEyebrow}>VENDOR SUBSCRIPTIONS</Text>
      <Text style={styles.goldTitle}>Support. Save. Succeed.</Text>
      <Text style={styles.goldBody}>
        Subscribe to your favorite vendors and unlock exclusive products,
        discounts and community perks.
      </Text>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel="Explore subscriptions"
        style={styles.goldCta}
      >
        <Text style={styles.goldCtaText}>Explore Subscriptions</Text>
      </Pressable>
      {top.length ? (
        <View style={styles.goldVendors}>
          {top.map((vendor) => (
            <Pressable
              key={vendor.id}
              onPress={() => onOpenVendor(vendor)}
              accessibilityRole="button"
              accessibilityLabel={vendor.name}
              style={styles.goldVendor}
            >
              <View style={styles.goldAvatar}>
                {vendor.logo ? (
                  <Image
                    source={{ uri: vendor.logo }}
                    style={StyleSheet.absoluteFill}
                    contentFit="cover"
                  />
                ) : (
                  <Text style={styles.goldInitials}>{vendor.initials}</Text>
                )}
              </View>
              <Text style={styles.goldVendorName} numberOfLines={1}>
                {vendor.name}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      <Text style={styles.goldMark} accessibilityElementsHidden>
        ♛
      </Text>
    </LinearGradient>
  );
}

/* ---------------------------------------------------------------- footer */

/**
 * Mobile-native footer — mirrors the web GlobalFooter bands but compact and
 * thumb-friendly: Back-to-top, brand + locale + social, 4-column links,
 * secure-payments strip, app-badge row, ecosystem directory and legal.
 * Dark chrome keeps the storefront reading as one product across web + app.
 */
export function HomeFooter({
  onOpen,
  onBackToTop,
  flush,
}: {
  onOpen: (path: string) => void;
  onBackToTop?: () => void;
  /** Sit flush against the icon bar below (see MobileFooter). */
  flush?: boolean;
}) {
  // The Amazon-style stacked footer lives in its own component so every screen
  // (home, catalogue, product, services, storefront, cart, checkout, account)
  // renders exactly the same footer. `HomeFooter` keeps its historical name and
  // props for the home screen and older call sites.
  return (
    <MobileFooter
      onOpen={onOpen}
      onBackToTop={onBackToTop}
      flush={flush}
      style={{ marginHorizontal: -spacing.md }}
    />
  );
}

const styles = StyleSheet.create({
  adRow: { flexDirection: "row", gap: spacing.sm },
  adCard: {
    flex: 1,
    minWidth: 0,
    borderRadius: radius.xl,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.silver[100],
  },
  adContent: { flex: 1, justifyContent: "space-between", padding: spacing.md },
  adEyebrow: {
    ...typography.micro,
    fontSize: 8,
    color: colors.silver[900],
    letterSpacing: 1,
  },
  adHeading: {
    ...typography.caption,
    fontWeight: "900",
    color: colors.silver[900],
    marginTop: 2,
  },
  adCta: {
    alignSelf: "flex-start",
    backgroundColor: "#ffffff",
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 5,
    marginTop: spacing.sm,
  },
  adCtaText: { ...typography.micro, fontSize: 9, color: colors.silver[900] },

  serviceHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    marginBottom: spacing.sm + 2,
  },
  serviceTitleRow: { flexDirection: "row", alignItems: "center", gap: 6, flex: 1, minWidth: 0 },
  serviceTitle: {
    ...typography.bodyStrong,
    fontWeight: "800",
    color: colors.text.primary,
  },
  serviceAction: { ...typography.small, fontWeight: "800", color: colors.primary[700] },
  flag: {
    width: 22,
    height: 16,
    borderRadius: 2,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.silver[300],
    backgroundColor: "#ffffff",
  },
  serviceTile: {
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingVertical: spacing.sm,
    paddingHorizontal: 2,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.silver[100],
    backgroundColor: colors.silver[50],
  },
  serviceIcon: { fontSize: 20 },
  serviceLabel: {
    ...typography.micro,
    fontSize: 9,
    fontWeight: "600",
    color: colors.silver[800],
    letterSpacing: 0,
    textAlign: "center",
  },

  // Single-line category rail: fixed-width cells so items never wrap.
  categoryRail: { paddingRight: spacing.xs, paddingTop: spacing.xs },
  categoryCell: {
    width: 62,
    alignItems: "center",
    gap: 5,
  },
  categoryCircle: {
    width: 48,
    height: 48,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.silver[100],
    borderWidth: 1,
    borderColor: colors.silver[200],
  },
  categoryEmoji: { fontSize: 21 },
  categoryLabel: {
    ...typography.micro,
    fontSize: 9,
    fontWeight: "600",
    color: colors.silver[800],
    letterSpacing: 0,
    textAlign: "center",
    maxWidth: "96%",
  },

  announcementRow: { flexDirection: "row", gap: spacing.sm, paddingVertical: spacing.sm + 2 },
  divider: { borderTopWidth: 1, borderTopColor: colors.silver[100] },
  announcementIcon: {
    width: 28,
    height: 28,
    borderRadius: radius.md,
    backgroundColor: "#fff1f2",
    alignItems: "center",
    justifyContent: "center",
  },
  announcementTitle: {
    ...typography.micro,
    fontSize: 11,
    fontWeight: "800",
    color: colors.text.primary,
    letterSpacing: 0,
  },
  announcementBody: {
    ...typography.micro,
    fontSize: 9,
    lineHeight: 14,
    fontWeight: "400",
    color: colors.text.muted,
    letterSpacing: 0,
    marginTop: 1,
  },
  announcementDate: { ...typography.micro, fontSize: 8, color: colors.text.faint, letterSpacing: 0, marginTop: 2 },
  announcementFooter: { paddingTop: spacing.sm + 2, alignItems: "center" },
  announcementFooterText: { ...typography.micro, fontSize: 9, fontWeight: "800", color: colors.primary[700], letterSpacing: 0 },

  liveCard: { width: 250, flexDirection: "row", gap: spacing.sm },
  liveThumb: {
    width: 112,
    height: 73,
    borderRadius: radius.lg,
    overflow: "hidden",
    backgroundColor: colors.silver[100],
  },
  liveFallback: { flex: 1, alignItems: "center", justifyContent: "center" },
  liveBadge: {
    position: "absolute",
    left: 4,
    top: 4,
    borderRadius: 3,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  liveBadgeText: { color: "#ffffff", fontSize: 8, fontWeight: "900" },
  viewerBadge: {
    position: "absolute",
    right: 4,
    top: 4,
    borderRadius: 3,
    paddingHorizontal: 5,
    paddingVertical: 1,
    backgroundColor: "rgba(0,0,0,0.65)",
  },
  viewerText: { color: "#ffffff", fontSize: 8, fontWeight: "700" },
  liveBody: { flex: 1, minWidth: 0, justifyContent: "center", gap: 2 },
  liveTitle: {
    ...typography.micro,
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "800",
    color: colors.text.primary,
    letterSpacing: 0,
  },
  liveVendor: { ...typography.micro, fontSize: 9, fontWeight: "400", color: colors.text.muted, letterSpacing: 0 },
  liveWatch: { flexDirection: "row", alignItems: "center", gap: 3, marginTop: 2 },
  liveWatchText: { ...typography.micro, fontSize: 9, fontWeight: "800", color: colors.primary[700], letterSpacing: 0 },
  liveEmpty: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: spacing.xl,
    borderRadius: radius.lg,
    backgroundColor: colors.silver[200],
    gap: 4,
  },
  liveEmptyIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    backgroundColor: "#ffffff",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  liveEmptyTitle: { ...typography.micro, fontSize: 11, fontWeight: "800", color: colors.text.primary, letterSpacing: 0 },
  liveEmptyLink: { ...typography.micro, fontSize: 10, fontWeight: "800", color: colors.primary[700], letterSpacing: 0 },

  foodCard: { width: 274, flexDirection: "row", gap: spacing.sm, alignItems: "center" },
  foodThumb: {
    width: 112,
    height: 73,
    borderRadius: radius.lg,
    overflow: "hidden",
    backgroundColor: colors.accent[50],
    borderWidth: 1,
    borderColor: colors.silver[500],
  },
  foodFallback: { flex: 1, alignItems: "center", justifyContent: "center" },
  foodBadge: {
    position: "absolute",
    left: 4,
    top: 4,
    borderRadius: 3,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  foodBadgeText: { color: "#ffffff", fontSize: 8, fontWeight: "900" },
  foodBody: { flex: 1, minWidth: 0, gap: 1 },
  foodName: { ...typography.micro, fontSize: 11, fontWeight: "800", color: colors.text.primary, letterSpacing: 0 },
  foodMeta: { ...typography.micro, fontSize: 9, fontWeight: "400", color: colors.text.muted, letterSpacing: 0 },

  gold: {
    borderRadius: radius.xl,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: "rgba(184,134,11,0.6)",
    overflow: "hidden",
  },
  goldEyebrow: { ...typography.micro, fontSize: 9, color: "#3b2a05", letterSpacing: 1.4 },
  goldTitle: { ...typography.hero, color: "#2b1f06", marginTop: 6 },
  goldBody: { ...typography.caption, color: "#3b2a05", marginTop: 6, maxWidth: "82%", lineHeight: 17 },
  goldCta: {
    marginTop: spacing.md,
    alignSelf: "flex-start",
    backgroundColor: "#2b1f06",
    paddingHorizontal: spacing.lg,
    paddingVertical: 9,
    borderRadius: radius.md,
  },
  goldCtaText: { ...typography.small, fontWeight: "800", color: "#f7e084" },
  goldVendors: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.md },
  goldVendor: { flex: 1, alignItems: "center", minWidth: 0, gap: 3 },
  goldAvatar: {
    width: 32,
    height: 32,
    borderRadius: radius.full,
    backgroundColor: "#2b1f06",
    borderWidth: 2,
    borderColor: "#ffffff",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  goldInitials: { ...typography.micro, fontSize: 9, color: "#f7e084", fontWeight: "800", letterSpacing: 0 },
  goldVendorName: { ...typography.micro, fontSize: 8, fontWeight: "700", color: "#2b1f06", letterSpacing: 0, textAlign: "center" },
  goldMark: {
    position: "absolute",
    right: spacing.md,
    bottom: -16,
    fontSize: 78,
    color: "rgba(43,31,6,0.16)",
  },

  // ———————————————————  Mobile App Footer (chrome bands)  ———————————————————
  footerShell: {
    marginHorizontal: -spacing.md,
    marginTop: spacing.lg,
    overflow: "hidden",
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
    // subtle raised shadow so it reads as a sheet above the catalog
    shadowColor: "#131A22",
    shadowOffset: { width: 0, height: -6 },
    shadowOpacity: 0.14,
    shadowRadius: 18,
    elevation: 10,
  },
  footerBackTop: {
    backgroundColor: colors.chrome[800],
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 13,
    paddingHorizontal: spacing.md,
  },
  footerBackTopText: {
    ...typography.small,
    fontSize: 12,
    fontWeight: "700",
    color: "#ffffff",
    letterSpacing: 0.2,
  },
  footerBandPrimary: {
    backgroundColor: colors.chrome[900],
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
    gap: spacing.md,
  },
  footerBrandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  footerBrandLogoWrap: {
    flex: 1,
    minWidth: 0,
    alignItems: "flex-start",
    justifyContent: "center",
  },
  footerBrandLogo: {
    height: 34,
    width: 145,
    borderRadius: radius.xs,
  },
  footerDesc: {
    ...typography.small,
    fontSize: 11.5,
    lineHeight: 16,
    color: colors.chrome.text,
  },
  footerLocaleRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  footerLocalePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderWidth: 1,
    borderColor: "#848688",
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    backgroundColor: "transparent",
  },
  footerLocalePillMuted: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderColor: colors.chrome.border,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    backgroundColor: colors.chrome[800],
  },
  footerLocaleText: {
    ...typography.micro,
    fontSize: 10.5,
    fontWeight: "600",
    color: colors.chrome.text,
    letterSpacing: 0,
  },
  footerAppCard: {
    backgroundColor: "rgba(255,255,255,0.06)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.14)",
    borderRadius: radius.xl,
    padding: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  footerAppTitle: {
    ...typography.bodyStrong,
    fontSize: 13,
    fontWeight: "800",
    color: "#ffffff",
  },
  footerAppSub: {
    ...typography.micro,
    fontSize: 10,
    color: colors.chrome.muted,
    marginTop: 2,
  },
  footerStoreRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  footerStoreBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#111827",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
    borderRadius: radius.md,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  footerStoreText: {
    ...typography.micro,
    fontSize: 9.5,
    fontWeight: "800",
    color: "#ffffff",
    letterSpacing: 0.2,
  },
  footerSocialRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    paddingTop: 2,
  },
  footerSectionLabel: {
    ...typography.micro,
    fontSize: 9,
    fontWeight: "800",
    color: colors.chrome.muted,
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  footerSocialIcons: {
    flexDirection: "row",
    gap: 7,
  },
  footerSocialBtn: {
    width: 34,
    height: 34,
    borderRadius: radius.full,
    backgroundColor: colors.chrome[800],
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  footerSocialBtnLight: {
    width: 34,
    height: 34,
    borderRadius: radius.full,
    backgroundColor: "#ffffff",
    alignItems: "center",
    justifyContent: "center",
  },
  footerBandLinks: {
    backgroundColor: colors.chrome[900],
    borderTopWidth: 1,
    borderTopColor: colors.chrome.border,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
    gap: spacing.lg,
  },
  footerColumns: {
    flexDirection: "row",
    flexWrap: "wrap",
    rowGap: spacing.lg,
    columnGap: spacing.md,
  },
  footerColumn: { width: "47%", gap: 7 },
  footerColumnHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 2,
  },
  footerTitle: {
    ...typography.micro,
    fontSize: 10.5,
    fontWeight: "900",
    color: "#ffffff",
    letterSpacing: 0.9,
    textTransform: "uppercase",
  },
  footerLink: {
    ...typography.small,
    fontSize: 12.5,
    lineHeight: 18,
    color: colors.chrome.text,
  },
  footerSecure: {
    backgroundColor: "rgba(255,255,255,0.04)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.1)",
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  footerSecureHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexWrap: "wrap",
  },
  footerSecureTitle: {
    ...typography.micro,
    fontSize: 10.5,
    fontWeight: "800",
    color: "#ffffff",
    letterSpacing: 0.3,
  },
  footerSecureDot: { color: colors.chrome.muted, fontSize: 10 },
  footerSecureSub: {
    ...typography.micro,
    fontSize: 10,
    color: colors.chrome.muted,
  },
  footerPayRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  footerPayPill: {
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
    backgroundColor: "rgba(255,255,255,0.06)",
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  footerPayText: {
    fontSize: 9,
    fontWeight: "800",
    color: "#ffffff",
    letterSpacing: 0.6,
  },
  footerTrustRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 2 },
  footerTrustBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.chrome[800],
    borderRadius: radius.full,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  footerTrustText: {
    ...typography.micro,
    fontSize: 9,
    fontWeight: "700",
    color: colors.chrome.muted,
  },
  footerDeptRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7,
  },
  footerDeptPill: {
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.14)",
    backgroundColor: "transparent",
    borderRadius: radius.full,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  footerDeptText: {
    fontSize: 10,
    fontWeight: "700",
    color: colors.chrome.text,
  },
  footerBandDirectory: {
    backgroundColor: colors.chrome[950],
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
    gap: spacing.md,
  },
  footerDirectoryTitle: {
    ...typography.micro,
    fontSize: 9,
    fontWeight: "800",
    color: colors.chrome.muted,
    letterSpacing: 1.2,
    textTransform: "uppercase",
  },
  footerDirectoryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  footerDirectoryItem: {
    width: "48%",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.06)",
    backgroundColor: "rgba(255,255,255,0.02)",
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 9,
  },
  footerDirectoryLabel: {
    fontSize: 11.5,
    fontWeight: "800",
    color: colors.chrome.text,
    letterSpacing: 0,
  },
  footerDirectorySub: {
    fontSize: 10,
    color: "#8b95a3",
    marginTop: 1,
  },
  footerBandLegal: {
    backgroundColor: colors.chrome[950],
    borderTopWidth: 1,
    borderTopColor: "#1f2a36",
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    alignItems: "center",
    gap: 8,
  },
  footerLegalLinks: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 14,
  },
  footerLegalLink: {
    fontSize: 11,
    fontWeight: "600",
    color: colors.chrome.text,
    textDecorationLine: "underline",
    textDecorationColor: "rgba(255,255,255,0.15)",
  },
  footerCopy: {
    ...typography.micro,
    fontSize: 10.5,
    color: colors.chrome.muted,
    textAlign: "center",
    marginTop: 4,
  },
  footerPowered: {
    fontSize: 10,
    color: "#8b95a3",
    textAlign: "center",
  },
  footerPoweredStrong: {
    fontWeight: "800",
    color: colors.chrome.text,
  },
  footerHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#485769",
    marginTop: 10,
    opacity: 0.9,
  },
});
