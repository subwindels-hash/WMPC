import React, { useEffect, useRef, useState } from 'react';
import {
  Dimensions,
  ImageBackground,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { colors, radius, spacing, typography } from '../../theme/tokens';
import { Button } from '../ui/Button';

export interface HeroSlide {
  id: string;
  eyebrow?: string;
  heading: string;
  description?: string;
  ctaText?: string;
  image?: string;
}

const DEFAULT_SLIDES: HeroSlide[] = [
  {
    id: '1',
    eyebrow: 'MEGA DEALS',
    heading: 'Big Deals. Bigger Savings.',
    description: 'Shop top products from trusted vendors and save more today.',
    ctaText: 'Shop Now',
    image: 'https://images.unsplash.com/photo-1607082348824-0a96f2a4b9da?w=1200',
  },
  {
    id: '2',
    eyebrow: 'LIVE COMMERCE',
    heading: 'Watch. Shop. Save.',
    description: 'Join live streams and buy exclusive drops in real time.',
    ctaText: 'Watch Live',
    image: 'https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?w=1200',
  },
  {
    id: '3',
    eyebrow: 'NEW ARRIVALS',
    heading: 'Fresh drops this week',
    description: 'Discover the latest from verified WMPC vendors.',
    ctaText: 'Explore',
    image: 'https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=1200',
  },
];

const WIDTH = Dimensions.get('window').width - spacing.lg * 2;

export function HeroCarousel({
  slides = DEFAULT_SLIDES,
  onCta,
}: {
  slides?: HeroSlide[];
  onCta?: (slide: HeroSlide) => void;
}) {
  const [index, setIndex] = useState(0);
  const ref = useRef<ScrollView>(null);
  const list = slides.length ? slides : DEFAULT_SLIDES;

  useEffect(() => {
    const t = setInterval(() => {
      setIndex((i) => {
        const next = (i + 1) % list.length;
        ref.current?.scrollTo({ x: next * WIDTH, animated: true });
        return next;
      });
    }, 5000);
    return () => clearInterval(t);
  }, [list.length]);

  function onScroll(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const i = Math.round(e.nativeEvent.contentOffset.x / WIDTH);
    if (i !== index) setIndex(i);
  }

  return (
    <View style={styles.wrap}>
      <ScrollView
        ref={ref}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onScroll}
        decelerationRate="fast"
        snapToInterval={WIDTH}
      >
        {list.map((slide) => (
          <ImageBackground
            key={slide.id}
            source={{ uri: slide.image }}
            style={[styles.slide, { width: WIDTH }]}
            imageStyle={styles.image}
          >
            <View style={styles.overlay}>
              {slide.eyebrow ? <Text style={styles.eyebrow}>{slide.eyebrow}</Text> : null}
              <Text style={styles.heading}>{slide.heading}</Text>
              {slide.description ? <Text style={styles.desc}>{slide.description}</Text> : null}
              <Button
                title={slide.ctaText ?? 'Shop Now'}
                size="sm"
                variant="accent"
                onPress={() => onCta?.(slide)}
                style={{ alignSelf: 'flex-start', marginTop: spacing.sm }}
              />
            </View>
          </ImageBackground>
        ))}
      </ScrollView>
      <View style={styles.dots}>
        {list.map((s, i) => (
          <View key={s.id} style={[styles.dot, i === index && styles.dotActive]} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginHorizontal: spacing.lg },
  slide: {
    height: 180,
    borderRadius: radius.lg,
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  image: { borderRadius: radius.lg },
  overlay: {
    backgroundColor: 'rgba(15,23,42,0.55)',
    padding: spacing.lg,
    borderBottomLeftRadius: radius.lg,
    borderBottomRightRadius: radius.lg,
  },
  eyebrow: { ...typography.label, color: colors.accent[400], marginBottom: 4 },
  heading: { ...typography.title, color: '#fff' },
  desc: { ...typography.caption, color: 'rgba(255,255,255,0.9)', marginTop: 4 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: spacing.sm },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.border },
  dotActive: { backgroundColor: colors.primary[600], width: 16 },
});
