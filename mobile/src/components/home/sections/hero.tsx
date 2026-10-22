import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Image,
  ImageBackground,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  ImageSourcePropType,
  useWindowDimensions,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { colors, radius, spacing, typography } from "../../../theme/tokens";
import { slidesFromHomepage } from "../HeroCarousel";
import type { Homepage } from "../../../services/catalog.service";
import { HERO_ADS, HERO_IMAGES } from "./data";

const BUNDLED_HERO: Record<string, ImageSourcePropType> = {
  "marketplace-hero-purple.jpg": HERO_IMAGES[0],
  "marketplace-hero-new.jpg": HERO_IMAGES[1],
  "marketplace-hero-live.jpg": HERO_IMAGES[2],
  "commerce-hero-deals.jpg": require("../../../../assets/home/hero/commerce-hero-deals.jpg"),
  "commerce-hero-fashion.jpg": require("../../../../assets/home/hero/commerce-hero-fashion.jpg"),
};

/**
 * Web hero images are stored as `/images/<name>.jpg` paths in the homepage
 * config. The app ships those same files, so a config path resolves to the
 * bundled asset and any admin-supplied absolute URL still renders remotely.
 */
export function heroImageSource(
  image: string | undefined,
  index: number,
): ImageSourcePropType {
  if (image && /^https?:\/\//i.test(image)) return { uri: image };
  if (image) {
    const name = image.split("/").pop() ?? "";
    const bundled = BUNDLED_HERO[name];
    if (bundled) return bundled;
  }
  return HERO_IMAGES[index % HERO_IMAGES.length];
}

export interface DisplaySlide {
  eyebrow: string;
  heading: string;
  description: string;
  ctaText: string;
  ctaUrl: string;
  source: ImageSourcePropType;
}

/**
 * The web `MarketplaceHero` DEFAULT_SLIDES, verbatim. A storefront with no
 * configured hero therefore shows the same three promotions — same wording,
 * same artwork — instead of a different app-only set.
 */
export const WEB_DEFAULT_SLIDES: DisplaySlide[] = [
  {
    eyebrow: "MEGA DEALS",
    heading: "Big Deals.\nBigger Savings.",
    description:
      "Shop top products from trusted vendors and save more today.",
    ctaText: "Shop Now",
    ctaUrl: "/products?deals=1",
    source: HERO_IMAGES[0],
  },
  {
    eyebrow: "NEW SEASON",
    heading: "Fresh Finds.\nEvery Day.",
    description:
      "Discover new arrivals from verified sellers across the marketplace.",
    ctaText: "New Arrivals",
    ctaUrl: "/products?sort=newest",
    source: HERO_IMAGES[1],
  },
  {
    eyebrow: "TRUSTED VENDORS",
    heading: "Shop Better.\nLive Smarter.",
    description:
      "Secure checkout, buyer protection and reliable delivery worldwide.",
    ctaText: "Explore WMPC",
    ctaUrl: "/products",
    source: HERO_IMAGES[2],
  },
];

export function heroSlides(homepage: Homepage | null): DisplaySlide[] {
  const hero = homepage?.config?.hero;
  const configured =
    (Array.isArray(hero?.slides) && hero.slides.length > 0) || Boolean(hero?.heading);
  if (!configured) return WEB_DEFAULT_SLIDES;
  const slides = slidesFromHomepage(homepage).map((slide, index) => ({
    eyebrow: slide.eyebrow,
    heading: slide.heading,
    description: slide.description,
    ctaText: slide.ctaText,
    ctaUrl: slide.ctaUrl,
    source: heroImageSource(slide.image, index),
  }));
  return slides.length ? slides : WEB_DEFAULT_SLIDES;
}

/**
 * Marketplace hero slider — silver metallic panel, artwork on the right, a
 * left-to-right silver wash, headline stack and a white CTA, with edge arrows
 * and dot pagination, exactly like the web `MarketplaceHero`.
 */
export function MarketplaceHeroSlider({
  slides,
  onPressCta,
  width,
}: {
  slides: DisplaySlide[];
  onPressCta: (url: string) => void;
  /** Container width when the slider shares a row with the ad column. */
  width?: number;
}) {
  const { width: windowWidth } = useWindowDimensions();
  const slideWidth = width ?? windowWidth - spacing.md * 2;
  const scrollRef = useRef<ScrollView>(null);
  const [index, setIndex] = useState(0);
  const data = useMemo(
    () => (slides.length ? slides : WEB_DEFAULT_SLIDES),
    [slides],
  );

  useEffect(() => {
    if (data.length <= 1) return;
    const timer = setInterval(() => {
      setIndex((current) => {
        const next = (current + 1) % data.length;
        scrollRef.current?.scrollTo({ x: next * slideWidth, animated: true });
        return next;
      });
    }, 8000);
    return () => clearInterval(timer);
  }, [data.length, slideWidth]);

  const go = (direction: -1 | 1) => {
    const next = (index + direction + data.length) % data.length;
    scrollRef.current?.scrollTo({ x: next * slideWidth, animated: true });
    setIndex(next);
  };

  return (
    <View style={styles.heroWrap} accessibilityLabel="Marketplace promotions">
      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(event) =>
          setIndex(Math.round(event.nativeEvent.contentOffset.x / slideWidth))
        }
      >
        {data.map((slide, slideIndex) => (
          <View key={`${slide.eyebrow}-${slideIndex}`} style={{ width: slideWidth }}>
            <View style={styles.slide}>
              <ImageBackground
                source={slide.source}
                style={StyleSheet.absoluteFill}
                resizeMode="cover"
              />
              <LinearGradient
                colors={[
                  "rgba(229,231,235,0.96)",
                  "rgba(192,192,192,0.82)",
                  "rgba(192,192,192,0.28)",
                ]}
                locations={[0, 0.55, 1]}
                start={{ x: 0, y: 0.3 }}
                end={{ x: 1, y: 0.7 }}
                style={StyleSheet.absoluteFill}
              />
              <View style={styles.slideContent}>
                <Text style={styles.eyebrow} numberOfLines={1}>
                  {slide.eyebrow}
                </Text>
                <Text style={styles.heading}>{slide.heading}</Text>
                {slide.description ? (
                  <Text style={styles.description} numberOfLines={3}>
                    {slide.description}
                  </Text>
                ) : null}
                <Pressable
                  onPress={() => onPressCta(slide.ctaUrl)}
                  accessibilityRole="button"
                  accessibilityLabel={slide.ctaText}
                  style={styles.cta}
                >
                  <Text style={styles.ctaText}>{slide.ctaText}</Text>
                </Pressable>
              </View>
            </View>
          </View>
        ))}
      </ScrollView>

      {data.length > 1 ? (
        <View style={styles.arrows} pointerEvents="box-none">
          <Pressable
            onPress={() => go(-1)}
            accessibilityRole="button"
            accessibilityLabel="Previous promotion"
            style={styles.arrow}
            hitSlop={6}
          >
            <Ionicons name="chevron-back" size={16} color="#1F2937" />
          </Pressable>
          <Pressable
            onPress={() => go(1)}
            accessibilityRole="button"
            accessibilityLabel="Next promotion"
            style={styles.arrow}
            hitSlop={6}
          >
            <Ionicons name="chevron-forward" size={16} color="#1F2937" />
          </Pressable>
        </View>
      ) : null}

      <View style={styles.dots}>
        {data.map((slide, dot) => (
          <Pressable
            key={`dot-${dot}`}
            onPress={() => {
              scrollRef.current?.scrollTo({ x: dot * slideWidth, animated: true });
              setIndex(dot);
            }}
            accessibilityRole="button"
            accessibilityLabel={`Show promotion ${dot + 1}`}
            accessibilityState={{ selected: dot === index }}
            style={[styles.dot, dot === index ? styles.dotActive : null]}
            hitSlop={6}
          >
            <Text style={styles.srOnly}>{slide.eyebrow}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/**
 * Two sponsored banners beside the slider. The web stacks them on phones and
 * places them side by side from 640px; the app does the same from 520px.
 */
export function SponsoredAdBanners({
  onOpen,
  layout = "auto",
}: {
  onOpen: (url: string) => void;
  /** `auto` stacks on phones and pairs from 640px; `row`/`column` force it. */
  layout?: "auto" | "row" | "column";
}) {
  const { width: windowWidth2 } = useWindowDimensions();
  const row =
    layout === "row" ||
    (layout === "auto" && windowWidth2 >= 640);
  const column = !row;
  return (
    <View style={[styles.adRow, { flexDirection: row ? "row" : "column" }]}>
      {HERO_ADS.map((ad) => (
        <Pressable
          key={ad.heading}
          onPress={() => onOpen(ad.href)}
          accessibilityRole="button"
          accessibilityLabel={`${ad.eyebrow}: ${ad.heading}`}
          style={[
            styles.adCard,
            column
              ? { minHeight: 118, flexGrow: 1 }
              : { height: 150 },
          ]}
        >
          <Image source={ad.image} style={StyleSheet.absoluteFill} resizeMode="cover" />
          <LinearGradient
            colors={[...ad.gradient]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.adContent}>
            <View>
              <Text
                style={[
                  styles.adEyebrow,
                  { backgroundColor: ad.dark ? "rgba(255,255,255,0.16)" : "rgba(255,255,255,0.78)" },
                  { color: ad.dark ? "#ffffff" : "#1F2937" },
                ]}
              >
                {ad.eyebrow.toUpperCase()}
              </Text>
              <Text
                style={[styles.adHeading, ad.dark && { color: "#ffffff" }]}
                numberOfLines={1}
              >
                {ad.heading}
              </Text>
            </View>
            <Text style={styles.adCta}>{ad.cta}</Text>
          </View>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  heroWrap: {
    borderRadius: radius.xl,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#9CA3AF",
    backgroundColor: "#E5E7EB",
  },
  slide: {
    minHeight: 312,
    overflow: "hidden",
  },
  slideContent: {
    flex: 1,
    minHeight: 312,
    justifyContent: "center",
    gap: 10,
    paddingLeft: spacing.lg + 2,
    paddingRight: 56,
    paddingVertical: spacing.lg,
  },
  eyebrow: {
    ...typography.micro,
    fontSize: 9,
    letterSpacing: 2,
    color: "#374151",
    fontWeight: "800",
  },
  heading: {
    ...typography.display,
    color: "#1F2937",
    fontWeight: "900",
    lineHeight: 30,
  },
  description: {
    ...typography.caption,
    color: "#4B5563",
    lineHeight: 18,
    maxWidth: "96%",
  },
  cta: {
    alignSelf: "flex-start",
    backgroundColor: "#ffffff",
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: 11,
    marginTop: 4,
    shadowColor: "#000000",
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  ctaText: {
    ...typography.caption,
    fontWeight: "900",
    color: colors.primary[900],
  },
  arrows: {
    position: "absolute",
    right: 6,
    top: 0,
    bottom: 26,
    justifyContent: "center",
    gap: spacing.sm,
  },
  arrow: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.82)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(31,41,55,0.15)",
  },
  dots: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 8,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "rgba(100,116,139,0.45)",
  },
  dotActive: { width: 20, backgroundColor: "#232F3E" },
  srOnly: { fontSize: 0, opacity: 0, height: 0 },

  adRow: { gap: spacing.sm },
  adCard: {
    flex: 1,
    borderRadius: radius.xl,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#9CA3AF",
    backgroundColor: "#E5E7EB",
  },
  adContent: {
    flex: 1,
    justifyContent: "space-between",
    padding: spacing.md,
    maxWidth: "70%",
  },
  adEyebrow: {
    alignSelf: "flex-start",
    ...typography.micro,
    fontSize: 8,
    letterSpacing: 1,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 3,
    overflow: "hidden",
    fontWeight: "800",
  },
  adHeading: {
    ...typography.caption,
    fontWeight: "900",
    color: "#1F2937",
    marginTop: 4,
  },
  adCta: {
    alignSelf: "flex-start",
    backgroundColor: "#ffffff",
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 6,
    ...typography.micro,
    fontSize: 9,
    fontWeight: "900",
    color: "#0f172a",
    overflow: "hidden",
  },
});
