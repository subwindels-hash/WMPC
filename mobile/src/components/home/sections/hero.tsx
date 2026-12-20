import { Image, ImageBackground } from "expo-image";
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
import { colors, radius, spacing, typography } from "../../../theme/tokens";
import { slidesFromHomepage } from "../HeroCarousel";
import type { Homepage } from "../../../services/catalog.service";
import { HERO_IMAGES } from "./data";
import {
  SPONSORED_CTA,
  SPONSORED_EYEBROW,
  SPONSORED_GRADIENT,
  type SponsoredAd,
} from "./sponsoredAds";

/**
 * Phone → tablet breakpoint for the homepage hero.
 *
 * 768 is the project's existing tablet breakpoint (the mobile footer, the
 * locale row and the web `MarketplaceHero`'s `md:` all switch at 768), so the
 * hero reuses it instead of inventing another one.
 *
 * Below it: the slider owns the full content width and the two sponsored
 * banners stack underneath it, one under the other.
 * From it up: the slider and the banners move into the existing side-by-side
 * desktop arrangement — banners in a 280–360px column beside the slider.
 */
export const HERO_WIDE_BREAKPOINT = 768;

export interface HeroLayout {
  /** True from `HERO_WIDE_BREAKPOINT` up: slider + ad column side by side. */
  wide: boolean;
  /** Width available to the hero, after the home stack's 12px padding. */
  contentWidth: number;
  /** Width the slider itself should take. */
  sliderWidth: number;
  /** Width of the ad column in the wide layout (unused on phones). */
  adColumnWidth: number;
  /** Gap between the slider and the ad column. */
  gap: number;
  /**
   * Slider panel height. Phones scale it with the screen so a 320px phone does
   * not get a 312px-tall panel that buries the CTA below the fold; the wide
   * layout keeps the desktop height untouched.
   */
  sliderHeight: number;
}

/**
 * Width of the sponsored-ad column in the side-by-side layout.
 *
 * The old rule was a flat `clamp(280, …)` of the *window* width, which made the
 * column take a bigger and bigger share of the row as the screen got smaller:
 * 25% at 1440, 32% at 900, 37.6% at 768 — the "oversized right column" on
 * tablets. Two things change here:
 *
 *  - the tablet band is proportional (about 2fr of slider to 1fr of ads), so
 *    the split stays balanced at every width instead of pinning to a 280px
 *    floor; and
 *  - the maths uses the *measured container* width, not the window, so a
 *    scrollbar, an embedding frame or outer padding cannot leave the column
 *    wider than the space it has.
 *
 * From 1024px up the previous values are kept exactly (280–360px on the
 * window), so desktop is unchanged: 287px at 1024, 360px at 1440.
 */
export function adColumnFor(windowWidth: number, contentWidth: number): number {
  if (windowWidth >= 1024) {
    return Math.min(360, Math.max(280, Math.round(windowWidth * 0.28)));
  }
  // Tablet: one third of the row, kept inside a sane band and never so wide
  // that the slider is squeezed below ~240px.
  const proportional = Math.min(280, Math.max(240, Math.round(contentWidth * 0.3)));
  return Math.max(0, Math.min(proportional, contentWidth - 240));
}

export function heroLayout(windowWidth: number, availableWidth?: number): HeroLayout {
  const gap = spacing.md;
  /**
   * `availableWidth` is the hero row's own measured width. Falling back to
   * `windowWidth - padding` is only a first-frame guess: on web the window
   * includes the scrollbar and can be wider than the element we render into.
   */
  const contentWidth = Math.max(
    0,
    Math.round(availableWidth ?? windowWidth - spacing.md * 2),
  );
  const wide = windowWidth >= HERO_WIDE_BREAKPOINT;
  const adColumnWidth = wide ? adColumnFor(windowWidth, contentWidth) : 0;
  const sliderWidth = wide
    ? Math.max(0, contentWidth - adColumnWidth - gap)
    : contentWidth;
  const sliderHeight = wide
    ? 312
    : Math.max(232, Math.min(312, Math.round(windowWidth * 0.78)));
  return { wide, contentWidth, sliderWidth, adColumnWidth, gap, sliderHeight };
}

const BUNDLED_HERO: Record<string, number | { uri: string }> = {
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
): number | { uri: string } {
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
  source: number | { uri: string };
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
  height,
}: {
  slides: DisplaySlide[];
  onPressCta: (url: string) => void;
  /** Fallback width for the first frame, before layout is measured. */
  width?: number;
  /** Panel height; phones pass a scaled value, tablets keep the default. */
  height?: number;
}) {
  const { width: windowWidth } = useWindowDimensions();
  /**
   * The slide width comes from the slider's *own* laid-out width, not from the
   * window. The window can disagree with the real container — a desktop
   * scrollbar, a padded parent or the side-by-side hero row all make it
   * narrower — and a slide sized from the window then overflowed its card and
   * got clipped. Measuring keeps every phone exact, including 320px.
   */
  const [measuredWidth, setMeasuredWidth] = useState<number | null>(null);
  const fallbackWidth = width ?? Math.max(0, windowWidth - spacing.md * 2);
  const slideWidth =
    measuredWidth && measuredWidth > 0 ? measuredWidth : fallbackWidth;
  const scrollRef = useRef<ScrollViewInstance>(null);
  const [index, setIndex] = useState(0);
  // Kept in a ref so realigning after a width change does not depend on the
  // slide index and cannot fight the animated paging.
  const indexRef = useRef(0);
  indexRef.current = index;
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

  useEffect(() => {
    scrollRef.current?.scrollTo({ x: indexRef.current * slideWidth, animated: false });
  }, [slideWidth]);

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
        onLayout={(event) => {
          const next = Math.round(event.nativeEvent.layout.width);
          setMeasuredWidth((current) => (current === next ? current : next));
        }}
        onMomentumScrollEnd={(event) =>
          setIndex(Math.round(event.nativeEvent.contentOffset.x / slideWidth))
        }
      >
        {data.map((slide, slideIndex) => (
          <View key={`${slide.eyebrow}-${slideIndex}`} style={{ width: slideWidth }}>
            <View style={[styles.slide, height ? { minHeight: height } : null]}>
              <ImageBackground
                source={slide.source}
                style={StyleSheet.absoluteFill}
                contentFit="cover"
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
              <View style={[styles.slideContent, height ? { minHeight: height } : null]}>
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
 * The two sponsored banners.
 *
 * Phones: both share one horizontal row under the slider, each taking half the
 * available width. They never wrap onto separate rows — even at 320px — so the
 * cards' own padding, type and buttons compress instead.
 *
 * From `HERO_WIDE_BREAKPOINT` up the banners live in the narrow column beside
 * the slider and are sized by it: the slider owns the row height, so the column
 * stretches to that height (`adRowStacked`) and the two cards split it evenly.
 * Without that the column was content-sized — 2 x 118 + 8 = 244px inside a
 * 312px row — leaving 68px of dead space under the banners on tablets.
 */
export function SponsoredAdBanners({
  ads,
  onOpen,
  layout = "auto",
}: {
  /** Real active campaign banners. Renders nothing when empty. */
  ads: SponsoredAd[];
  onOpen: (url: string) => void;
  /**
   * `auto` pairs them on phones and stacks them in the wide column from
   * `HERO_WIDE_BREAKPOINT`; `row`/`column` force either form.
   */
  layout?: "auto" | "row" | "column";
}) {
  const { width: windowWidth } = useWindowDimensions();
  const stacked =
    layout === "column" ||
    (layout === "auto" && windowWidth >= HERO_WIDE_BREAKPOINT);
  const pair = !stacked;
  // Half-width cards on a 320px phone get ~144px each, so the internals step
  // down rather than fighting for space.
  const tight = pair && windowWidth < 360;
  const cardHeight = pair ? (tight ? 104 : 118) : undefined;

  // No campaigns (or none loaded): render nothing, so the slider keeps the space.
  if (ads.length === 0) return null;

  return (
    <View
      style={[
        styles.adRow,
        pair ? styles.adRowPair : styles.adRowStacked,
        { width: "100%", minWidth: 0 },
      ]}
    >
      {ads.map((ad) => (
        <Pressable
          key={ad.id}
          onPress={() => onOpen(ad.href)}
          accessibilityRole="button"
          accessibilityLabel={`${SPONSORED_EYEBROW}: ${ad.heading}`}
          style={[
            styles.adCard,
            pair
              ? // flexBasis 0 + minWidth 0 is what keeps both on one row: the
                // cards share the leftover width instead of growing past it.
                { flexBasis: 0, flexGrow: 1, flexShrink: 1, minWidth: 0, height: cardHeight }
              : // Fill the height the slider gave us: `flexBasis: 0` makes the
                // two cards share the column (half each, minus the gap) instead
                // of sitting at their own 118px and leaving space below.
                { flexBasis: 0, flexGrow: 1, flexShrink: 1, minHeight: 118 },
          ]}
        >
          <Image source={{ uri: ad.imageUri }} style={StyleSheet.absoluteFill} contentFit="cover" />
          <LinearGradient
            colors={[...SPONSORED_GRADIENT]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={StyleSheet.absoluteFill}
          />
          <View
            style={[
              styles.adContent,
              pair ? styles.adContentPair : null,
              tight ? styles.adContentTight : null,
            ]}
          >
            <View style={{ minWidth: 0 }}>
              <Text
                style={[
                  styles.adEyebrow,
                  tight ? styles.adEyebrowTight : null,
                  { backgroundColor: "rgba(255,255,255,0.16)" },
                  { color: "#ffffff" },
                ]}
                numberOfLines={1}
              >
                {SPONSORED_EYEBROW.toUpperCase()}
              </Text>
              <Text
                style={[
                  styles.adHeading,
                  pair ? styles.adHeadingPair : null,
                  tight ? styles.adHeadingTight : null,
                  { color: "#ffffff" },
                ]}
                numberOfLines={pair ? 2 : 1}
              >
                {ad.heading}
              </Text>
            </View>
            <Text
              style={[
                styles.adCta,
                pair ? styles.adCtaPair : null,
                tight ? styles.adCtaTight : null,
              ]}
              numberOfLines={1}
            >
              {SPONSORED_CTA}
            </Text>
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

  /** Wide column beside the slider: banners stack to fill its height. */
  adRow: { gap: spacing.sm, flexDirection: "column" },
  /**
   * Beside the slider the row height belongs to the slider (minHeight 312), and
   * the parent column is stretched to it by the hero row's `alignItems:
   * "stretch"`. Growing here lets the banners claim that height instead of
   * stopping at their content height; `minHeight: 0` keeps them shrinkable.
   */
  adRowStacked: { flexGrow: 1, flexShrink: 1, minHeight: 0 },
  /** Phones: both banners share one row, never wrapping to separate rows. */
  adRowPair: { flexDirection: "row", alignItems: "stretch", flexWrap: "nowrap" },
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
  adContentPair: {
    minWidth: 0,
    padding: spacing.sm,
    // Half-width cards need the full card for their copy; the gradient keeps
    // it legible over the artwork.
    maxWidth: "100%",
  },
  adContentTight: { padding: 7 },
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
  adHeadingPair: { fontSize: 12, lineHeight: 15, minWidth: 0 },
  adHeadingTight: { fontSize: 11, lineHeight: 14 },
  adEyebrowTight: { fontSize: 7, letterSpacing: 0.5, paddingHorizontal: 4 },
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
  adCtaPair: {
    marginTop: 6,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
  },
  adCtaTight: { paddingHorizontal: 7, paddingVertical: 4, fontSize: 8 },
});
