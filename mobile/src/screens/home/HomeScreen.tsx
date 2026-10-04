import React, { useCallback, useEffect, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AnnouncementBar } from '../../components/home/AnnouncementBar';
import { CategoryScroller } from '../../components/home/CategoryScroller';
import { HeroCarousel } from '../../components/home/HeroCarousel';
import { LiveNowRow } from '../../components/home/LiveNowRow';
import { SearchBar } from '../../components/home/SearchBar';
import { TrustBar } from '../../components/home/TrustBar';
import { ProductCard } from '../../components/product/ProductCard';
import { Loading } from '../../components/ui/Loading';
import { Button } from '../../components/ui/Button';
import { useAppSelector } from '../../store';
import { isFeatureEnabled } from '../../store/featuresSlice';
import {
  fetchAnnouncements,
  fetchCategories,
  fetchHomepageBar,
  fetchLiveStreams,
  fetchStorefrontFeed,
  trackAnalytics,
  fetchVendors,
} from '../../services/wmpc.service';
import type { HomeAnnouncement, HomeLiveStream, HomeVendor, Product, ProductCategory } from '../../types';
import { colors, spacing, typography } from '../../theme/tokens';
import { APP_SHORT } from '../../theme/tokens';

export function HomeScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();
  const location = useAppSelector((s) => s.location.location);
  const features = useAppSelector((s) => s.features.features);
  const user = useAppSelector((s) => s.auth.user);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [q, setQ] = useState('');
  const [bar, setBar] = useState<HomeAnnouncement | null>(null);
  const [categories, setCategories] = useState<ProductCategory[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [streams, setStreams] = useState<HomeLiveStream[]>([]);
  const [announcements, setAnnouncements] = useState<HomeAnnouncement[]>([]);
  const [vendors, setVendors] = useState<HomeVendor[]>([]);

  const load = useCallback(async () => {
    const [b, cats, feed, live, anns, vendorList] = await Promise.all([
      fetchHomepageBar(),
      fetchCategories(),
      fetchStorefrontFeed(12),
      fetchLiveStreams(),
      fetchAnnouncements(),
      fetchVendors({ limit: 8 }),
    ]);
    setBar(b);
    setCategories(cats);
    setProducts(feed);
    setStreams(live);
    setAnnouncements(anns);
    setVendors(vendorList);
    void trackAnalytics('VIEW', { screen: 'home' });
  }, []);

  useEffect(() => {
    load().finally(() => setLoading(false));
  }, [load]);

  async function onRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  if (loading) return <Loading label="Loading WMPC…" />;

  const imageEnabled = isFeatureEnabled(features, 'search.image');
  const voiceEnabled = isFeatureEnabled(features, 'search.voice');
  const liveEnabled = isFeatureEnabled(features, 'streaming');

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <AnnouncementBar
        announcement={bar}
        onPress={() => navigation.navigate('Shop', { deals: true })}
      />

      <ScrollView
        stickyHeaderIndices={[0]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary[600]} />}
        contentContainerStyle={{ paddingBottom: 100 }}
      >
        <View style={styles.headerBlock}>
          <View style={styles.topRow}>
            <Pressable
              onPress={() => navigation.navigate('Location')}
              style={styles.location}
              accessibilityLabel="Change delivery location"
            >
              <Text style={styles.deliverTo}>Deliver to</Text>
              <Text style={styles.locationText}>📍 {location.label || location.city}</Text>
            </Pressable>
            <View style={styles.brandRow}>
              <Text style={styles.brand}>{APP_SHORT}</Text>
              <Pressable onPress={() => navigation.navigate(user ? 'Account' : 'Auth')}>
                <Text style={styles.accountLink}>{user ? user.firstName : 'Sign in'}</Text>
              </Pressable>
            </View>
          </View>
          <SearchBar
            value={q}
            onChangeText={setQ}
            onSubmit={() => navigation.navigate('Search', { q })}
            onImageSearch={() => navigation.navigate('Search', { mode: 'image' })}
            onVoiceSearch={() => navigation.navigate('Search', { mode: 'voice' })}
            imageEnabled={imageEnabled}
            voiceEnabled={voiceEnabled}
          />
        </View>

        <View style={styles.section}>
          <CategoryScroller
            categories={categories}
            onSelect={(c) => navigation.navigate('Shop', { category: c.slug, name: c.name })}
            onViewAll={() => navigation.navigate('Shop')}
          />
        </View>

        <View style={styles.section}>
          <HeroCarousel onCta={() => navigation.navigate('Shop', { deals: true })} />
        </View>

        {liveEnabled ? (
          <View style={styles.section}>
            <LiveNowRow streams={streams} onWatch={(s) => navigation.navigate('Live', { id: s.id })} />
          </View>
        ) : null}

        <View style={styles.section}>
          <TrustBar />
        </View>

        <View style={styles.section}>
          <SectionHeader title="Popular Categories" onViewAll={() => navigation.navigate('Shop')} />
          <CategoryScroller
            categories={categories}
            onSelect={(c) => navigation.navigate('Shop', { category: c.slug, name: c.name })}
          />
        </View>

        <View style={styles.section}>
          <SectionHeader title="Featured Products" onViewAll={() => navigation.navigate('Shop')} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.productRow}>
            {products.map((p) => (
              <ProductCard
                key={p.id}
                product={p}
                onPress={() => navigation.navigate('Product', { id: p.id })}
              />
            ))}
          </ScrollView>
        </View>

        <View style={styles.section}>
          <SectionHeader title="Announcements" onViewAll={() => navigation.navigate('Notifications')} />
          <View style={styles.annList}>
            {announcements.map((a) => (
              <View key={a.id} style={styles.annCard}>
                <Text style={styles.annIcon}>{a.icon ?? '📢'}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.annTitle}>{a.title}</Text>
                  <Text style={styles.annMsg}>{a.message}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>

        <View style={styles.section}>
          <SectionHeader title="Grow on WMPC" />
          <View style={styles.promoGrid}>
            <PromoCard
              title="Go Live. Grow Faster."
              body="Vendors, start your live journey and reach more customers."
              cta="Go Live Now"
              onPress={() => navigation.navigate('Vendor')}
            />
            <PromoCard
              title="Sell Digital Products"
              body="Courses, Ebooks, Audios & more. Earn while you sleep."
              cta="Start Selling"
              onPress={() => navigation.navigate('Vendor')}
            />
            <PromoCard
              title="Earn with Subscriptions"
              body="Offer plans to your customers and build recurring revenue."
              cta="Learn More"
              onPress={() => navigation.navigate('Subscriptions')}
            />
            <PromoCard
              title="Customer Wallet"
              body="Pay, save and shop more. Your money, your control."
              cta="View Wallet"
              onPress={() => navigation.navigate('Wallet')}
            />
          </View>
        </View>

        <View style={styles.section}>
          <SectionHeader title="Top Rated Vendors" onViewAll={() => navigation.navigate('Shop')} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.productRow}>
            {vendors.map((v) => (
              <Pressable
                key={v.id}
                style={styles.vendorCard}
                onPress={() => navigation.navigate('VendorStore', { id: v.id })}
              >
                <View style={styles.vendorAvatar}>
                  <Text style={styles.vendorInitials}>{v.initials}</Text>
                </View>
                <Text numberOfLines={1} style={styles.vendorName}>
                  {v.name}
                </Text>
                <Text style={styles.vendorRating}>
                  {v.rating === null ? 'No reviews yet' : `⭐ ${v.rating.toFixed(1)} (${v.reviews})`}
                </Text>
                <Button title="Follow" size="sm" variant="secondary" style={{ marginTop: 6 }} />
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </ScrollView>
    </View>
  );
}

function SectionHeader({ title, onViewAll }: { title: string; onViewAll?: () => void }) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {onViewAll ? (
        <Pressable onPress={onViewAll}>
          <Text style={styles.viewAll}>View All</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function PromoCard({
  title,
  body,
  cta,
  onPress,
}: {
  title: string;
  body: string;
  cta: string;
  onPress?: () => void;
}) {
  return (
    <View style={styles.promoCard}>
      <Text style={styles.promoTitle}>{title}</Text>
      <Text style={styles.promoBody}>{body}</Text>
      <Button title={cta} size="sm" onPress={onPress} style={{ marginTop: 8, alignSelf: 'flex-start' }} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  headerBlock: {
    backgroundColor: colors.surface,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing.md,
    paddingTop: spacing.sm,
  },
  topRow: { paddingHorizontal: spacing.lg, gap: 4 },
  location: {},
  deliverTo: { ...typography.caption, color: colors.text.muted },
  locationText: { ...typography.body, fontWeight: '600', color: colors.text.primary },
  brandRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brand: { ...typography.title, color: colors.primary[700] },
  accountLink: { ...typography.body, color: colors.primary[600], fontWeight: '600' },
  section: { marginTop: spacing.xl },
  sectionHeader: {
    paddingHorizontal: spacing.lg,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  sectionTitle: { ...typography.subtitle, color: colors.text.primary },
  viewAll: { ...typography.caption, fontWeight: '700', color: colors.primary[600] },
  productRow: { paddingHorizontal: spacing.lg, gap: spacing.md },
  annList: { paddingHorizontal: spacing.lg, gap: spacing.sm },
  annCard: {
    flexDirection: 'row',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  annIcon: { fontSize: 22 },
  annTitle: { ...typography.body, fontWeight: '700', color: colors.text.primary },
  annMsg: { ...typography.caption, color: colors.text.secondary },
  promoGrid: { paddingHorizontal: spacing.lg, gap: spacing.sm },
  promoCard: {
    backgroundColor: colors.primary[50],
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.primary[100],
    padding: spacing.lg,
  },
  promoTitle: { ...typography.subtitle, color: colors.primary[900] },
  promoBody: { ...typography.caption, color: colors.text.secondary, marginTop: 4 },
  vendorCard: {
    width: 140,
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    alignItems: 'center',
  },
  vendorAvatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.primary[100],
    alignItems: 'center',
    justifyContent: 'center',
  },
  vendorInitials: { fontWeight: '700', color: colors.primary[700] },
  vendorName: { ...typography.caption, fontWeight: '700', marginTop: 8, textAlign: 'center' },
  vendorRating: { ...typography.caption, color: colors.text.secondary },
});
