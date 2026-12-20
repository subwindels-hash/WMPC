import { ImageBackground } from "expo-image";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import type { ScrollViewInstance } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import type { Homepage } from "../../services/catalog.service";
import {
  colors,
  goldGradient,
  metallicSilver,
  radius,
  spacing,
  typography,
} from "../../theme/tokens";

export interface HeroSlide {
  eyebrow: string;
  heading: string;
  description: string;
  ctaText: string;
  ctaUrl: string;
  image?: string;
}

/** Brand-safe promotional slides — no invented products, prices or vendors. */
const FALLBACK_SLIDES: HeroSlide[] = [
  {
    eyebrow: "WELCOME TO WMPC",
    heading: "Shop. Sell.\nSucceed.",
    description:
      "Verified vendors, secure payments and delivery options across supported countries worldwide.",
    ctaText: "Start shopping",
    ctaUrl: "/products",
  },
  {
    eyebrow: "SELL ON WMPC",
    heading: "Open your\nstorefront.",
    description:
      "List physical goods, digital products, services, courses and food from one dashboard.",
    ctaText: "Start selling",
    ctaUrl: "/vendor/onboarding",
  },
  {
    eyebrow: "LIVE SHOPPING",
    heading: "Watch. Ask.\nBuy.",
    description:
      "Join live shows from WMPC vendors and shop the products while you watch.",
    ctaText: "See live shows",
    ctaUrl: "/live",
  },
];

function slideIsLive(slide: {
  active?: boolean;
  startAt?: string;
  endAt?: string;
}): boolean {
  if (slide.active === false) return false;
  const now = Date.now();
  if (slide.startAt && new Date(slide.startAt).getTime() > now) return false;
  if (slide.endAt && new Date(slide.endAt).getTime() < now) return false;
  return true;
}

export function slidesFromHomepage(homepage: Homepage | null): HeroSlide[] {
  const hero = homepage?.config?.hero;
  if (hero?.slides?.length) {
    const live = hero.slides.filter(slideIsLive).map((slide) => ({
      eyebrow: slide.eyebrow || "WMPC",
      heading: slide.heading || "Shop. Sell. Succeed.",
      description: slide.description || "",
      ctaText: slide.ctaText || "Shop now",
      ctaUrl: slide.ctaUrl || "/products",
      image: slide.image,
    }));
    if (live.length) return live;
  }
  if (hero?.heading) {
    return [
      {
        eyebrow: hero.eyebrow || "WMPC",
        heading: hero.heading,
        description: hero.description || "",
        ctaText: hero.ctaText || "Shop now",
        ctaUrl: hero.ctaUrl || "/products",
        image: hero.image,
      },
      ...FALLBACK_SLIDES.slice(1),
    ];
  }
  return FALLBACK_SLIDES;
}

/**
 * Metallic-silver promotional carousel — mirrors the web `MarketplaceHero`
 * treatment (silver gradient field, dark headline, white CTA, dot pagination).
 */
export function HeroCarousel({
  slides,
  onPressCta,
}: {
  slides: HeroSlide[];
  onPressCta: (url: string) => void;
}) {
  const { width } = useWindowDimensions();
  const cardWidth = width - spacing.md * 2;
  const scrollRef = useRef<ScrollViewInstance>(null);
  const [index, setIndex] = useState(0);
  const data = useMemo(
    () => (slides.length ? slides : FALLBACK_SLIDES),
    [slides],
  );

  useEffect(() => {
    if (data.length <= 1) return;
    const timer = setInterval(() => {
      setIndex((current) => {
        const next = (current + 1) % data.length;
        scrollRef.current?.scrollTo({ x: next * cardWidth, animated: true });
        return next;
      });
    }, 7000);
    return () => clearInterval(timer);
  }, [data.length, cardWidth]);

  return (
    <View>
      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(event) =>
          setIndex(Math.round(event.nativeEvent.contentOffset.x / cardWidth))
        }
        contentContainerStyle={{ paddingHorizontal: spacing.md }}
        accessibilityRole="adjustable"
        accessibilityLabel="Marketplace promotions"
      >
        {data.map((slide, slideIndex) => (
          <View
            key={`${slide.heading}-${slideIndex}`}
            style={{ width: cardWidth }}
          >
            <View style={styles.slide}>
              {slide.image ? (
                <ImageBackground
                  source={{ uri: slide.image }}
                  style={StyleSheet.absoluteFill}
                  imageStyle={{ borderRadius: radius.xl }}
                  contentFit="cover"
                >
                  <View style={[StyleSheet.absoluteFill, styles.overlay]} />
                </ImageBackground>
              ) : (
                <LinearGradient
                  colors={[...metallicSilver]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={[StyleSheet.absoluteFill, { borderRadius: radius.xl }]}
                />
              )}
              <LinearGradient
                colors={
                  slide.image
                    ? [
                        "rgba(229,231,235,0.94)",
                        "rgba(192,192,192,0.55)",
                        "rgba(192,192,192,0.1)",
                      ]
                    : ["rgba(248,250,252,0.35)", "rgba(248,250,252,0)"]
                }
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={[StyleSheet.absoluteFill, { borderRadius: radius.xl }]}
              />
              <View style={styles.slideContent}>
                <Text style={styles.eyebrow}>{slide.eyebrow}</Text>
                <Text style={styles.heading}>{slide.heading}</Text>
                {slide.description ? (
                  <Text style={styles.description}>{slide.description}</Text>
                ) : null}
                <Pressable
                  onPress={() => onPressCta(slide.ctaUrl)}
                  accessibilityRole="button"
                  accessibilityLabel={slide.ctaText}
                  style={styles.cta}
                >
                  <Text style={styles.ctaText}>{slide.ctaText}</Text>
                  <Ionicons
                    name="arrow-forward"
                    size={14}
                    color={colors.primary[900]}
                  />
                </Pressable>
              </View>
            </View>
          </View>
        ))}
      </ScrollView>
      <View style={styles.dots} accessibilityRole="tablist">
        {data.map((slide, dotIndex) => (
          <Pressable
            key={`dot-${dotIndex}`}
            onPress={() => {
              setIndex(dotIndex);
              scrollRef.current?.scrollTo({
                x: dotIndex * cardWidth,
                animated: true,
              });
            }}
            accessibilityRole="button"
            accessibilityLabel={`Show promotion ${dotIndex + 1}: ${slide.eyebrow}`}
            hitSlop={6}
            style={[styles.dot, dotIndex === index && styles.dotActive]}
          />
        ))}
      </View>
    </View>
  );
}

/** Gold panel promoting vendor subscriptions (web `VendorSubscriptions`). */
export function SubscriptionPromo({ onPress }: { onPress: () => void }) {
  return (
    <LinearGradient
      colors={[...goldGradient]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.gold}
    >
      <Text style={styles.goldEyebrow}>VENDOR SUBSCRIPTIONS</Text>
      <Text style={styles.goldTitle}>Support. Save. Succeed.</Text>
      <Text style={styles.goldBody}>
        Subscribe to your favourite vendors and unlock exclusive products,
        discounts and community perks.
      </Text>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel="Explore subscriptions"
        style={styles.goldCta}
      >
        <Text style={styles.goldCtaText}>Explore subscriptions</Text>
      </Pressable>
      <Text style={styles.goldMark}>♛</Text>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  slide: {
    height: 208,
    borderRadius: radius.xl,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#9CA3AF",
    justifyContent: "center",
    backgroundColor: colors.silver[200],
  },
  overlay: { backgroundColor: "rgba(19,26,34,0.18)", borderRadius: radius.xl },
  slideContent: {
    padding: spacing.lg,
    paddingRight: spacing.xxl,
    gap: 6,
    maxWidth: "92%",
  },
  eyebrow: {
    ...typography.micro,
    color: colors.silver[800],
    letterSpacing: 1.4,
  },
  heading: { ...typography.display, color: colors.silver[900], lineHeight: 30 },
  description: {
    ...typography.caption,
    color: colors.silver[800],
    lineHeight: 17,
  },
  cta: {
    marginTop: spacing.sm,
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#ffffff",
    paddingHorizontal: spacing.lg,
    paddingVertical: 10,
    borderRadius: radius.md,
  },
  ctaText: {
    ...typography.caption,
    fontWeight: "800",
    color: colors.primary[900],
  },
  dots: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 5,
    paddingTop: spacing.sm,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.silver[400],
  },
  dotActive: { width: 18, backgroundColor: colors.chrome[900] },
  gold: {
    borderRadius: radius.xl,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: "rgba(184,134,11,0.6)",
    overflow: "hidden",
  },
  goldEyebrow: { ...typography.micro, color: "#3b2a05", letterSpacing: 1.3 },
  goldTitle: { ...typography.hero, color: "#2b1f06", marginTop: 6 },
  goldBody: {
    ...typography.caption,
    color: "#3b2a05",
    marginTop: 6,
    maxWidth: "78%",
    lineHeight: 17,
  },
  goldCta: {
    marginTop: spacing.md,
    alignSelf: "flex-start",
    backgroundColor: "#2b1f06",
    paddingHorizontal: spacing.lg,
    paddingVertical: 9,
    borderRadius: radius.md,
  },
  goldCtaText: { ...typography.small, fontWeight: "800", color: "#f7e084" },
  goldMark: {
    position: "absolute",
    right: spacing.md,
    bottom: -14,
    fontSize: 78,
    color: "rgba(43,31,6,0.16)",
  },
});
