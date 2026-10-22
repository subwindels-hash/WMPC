import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { ProductCard } from "../../catalog/ProductCard";
import { useAsync } from "../../../hooks/useAsync";
import {
  BrowsingHistoryConsent,
  clearRecentlyViewed,
  loadBrowsingHistoryConsent,
  loadRecentlyViewed,
  saveBrowsingHistoryConsent,
} from "../../../api/storage";
import {
  clearAccountBrowsingHistory,
  getBrowsingHistoryRecommendations,
} from "../../../services/catalog.service";
import { useAppSelector } from "../../../store";
import { colors, radius, spacing, typography } from "../../../theme/tokens";
import type { Product } from "../../../types";
import { CardHeader, EmptyNote, HomeCard, Rail } from "./primitives";

export const BROWSING_HISTORY_TITLE =
  "Customers who viewed items in your browsing history also viewed";

/** Native swipe rail backed by the same recommendation endpoint as web. */
export function BrowsingHistoryRecommendationsCard({
  onSelect,
}: {
  onSelect: (product: Product) => void;
}) {
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const [consent, setConsent] = useState<BrowsingHistoryConsent>("unknown");
  const [revision, setRevision] = useState(0);
  const [clearing, setClearing] = useState(false);
  const { width } = useWindowDimensions();
  // Phones show roughly two cards with the next one peeking in; never shrink
  // desktop cards to fit. Wider tablets naturally show more.
  const cardWidth = Math.min(230, Math.max(150, Math.round(width * 0.42)));

  useEffect(() => {
    void loadBrowsingHistoryConsent().then(setConsent);
  }, []);

  const { data, loading, error, reload, refresh } = useAsync(
    async () => {
      const viewedProductIds = consent === "granted" ? await loadRecentlyViewed() : [];
      return getBrowsingHistoryRecommendations({
        limit: 18,
        consent: consent === "granted",
        viewedProductIds,
      });
    },
    [isAuthenticated, consent, revision],
    { syncTopics: ["catalog", "recommendations"] },
  );

  useFocusEffect(
    useCallback(() => {
      // Returning from a product page may have added consented local history.
      if (!loading) void refresh();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isAuthenticated, consent]),
  );

  async function chooseConsent(value: Exclude<BrowsingHistoryConsent, "unknown">) {
    await saveBrowsingHistoryConsent(value);
    setConsent(value);
    setRevision((current) => current + 1);
  }

  async function clearHistory() {
    const perform = async () => {
      setClearing(true);
      try {
        if (isAuthenticated) await clearAccountBrowsingHistory();
        else await clearRecentlyViewed();
        setRevision((current) => current + 1);
      } finally {
        setClearing(false);
      }
    };
    Alert.alert("Clear browsing history?", "Popular recommendations will still be available.", [
      { text: "Cancel", style: "cancel" },
      { text: "Clear", style: "destructive", onPress: () => void perform() },
    ]);
  }

  const subtitle = data?.personalized
    ? isAuthenticated
      ? "Based on products you viewed across your WMPC devices."
      : "Based on this device’s consented browsing history."
    : "Popular products while your browsing history is empty.";

  return (
    <HomeCard>
      <CardHeader
        title={BROWSING_HISTORY_TITLE}
        subtitle={subtitle}
        right={
          isAuthenticated || consent === "granted" ? (
            <Pressable
              onPress={() => void clearHistory()}
              disabled={clearing}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Clear browsing history"
            >
              <Text style={styles.action}>{clearing ? "Clearing…" : "Clear history"}</Text>
            </Pressable>
          ) : undefined
        }
      />

      {!isAuthenticated && consent !== "granted" ? (
        <View style={styles.consentBox}>
          <Text style={styles.consentText}>
            {consent === "denied"
              ? "Device history is off. Popular recommendations remain available."
              : "Allow browsing history on this device only for more relevant picks."}
          </Text>
          <View style={styles.consentActions}>
            <Pressable
              onPress={() => void chooseConsent("granted")}
              accessibilityRole="button"
              style={styles.consentButton}
            >
              <Text style={styles.consentButtonText}>Use device history</Text>
            </Pressable>
            {consent === "unknown" ? (
              <Pressable onPress={() => void chooseConsent("denied")} accessibilityRole="button" hitSlop={8}>
                <Text style={styles.notNow}>Not now</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}

      {loading && !data ? (
        <View style={styles.loading} accessibilityLabel="Loading recommendations">
          <ActivityIndicator color={colors.primary[600]} />
          <Text style={styles.loadingText}>Loading recommendations…</Text>
        </View>
      ) : error && !data ? (
        <View style={styles.loading}>
          <Text style={styles.errorText}>{error}</Text>
          <Pressable onPress={reload} accessibilityRole="button" style={styles.retryButton}>
            <Text style={styles.consentButtonText}>Retry</Text>
          </Pressable>
        </View>
      ) : (data?.items ?? []).length ? (
        <Rail accessibilityLabel={BROWSING_HISTORY_TITLE} gap={spacing.sm}>
          {(data?.items ?? []).map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              width={cardWidth}
              onPress={() => onSelect(product)}
            />
          ))}
        </Rail>
      ) : (
        <EmptyNote text="Eligible in-stock products will appear here when vendors publish them." />
      )}
    </HomeCard>
  );
}

const styles = StyleSheet.create({
  action: { ...typography.small, color: colors.primary[700], fontWeight: "800" },
  consentBox: {
    marginBottom: spacing.sm,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceMuted,
    padding: spacing.sm,
    gap: spacing.sm,
  },
  consentText: { ...typography.small, color: colors.text.muted, lineHeight: 17 },
  consentActions: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  consentButton: {
    minHeight: 38,
    justifyContent: "center",
    borderRadius: radius.md,
    backgroundColor: colors.primary[700],
    paddingHorizontal: spacing.md,
  },
  consentButtonText: { ...typography.small, color: "#fff", fontWeight: "800" },
  notNow: { ...typography.small, color: colors.text.muted, fontWeight: "700" },
  loading: { minHeight: 110, alignItems: "center", justifyContent: "center", gap: spacing.sm },
  loadingText: { ...typography.small, color: colors.text.muted },
  errorText: { ...typography.small, color: colors.danger[700], textAlign: "center" },
  retryButton: {
    minHeight: 38,
    justifyContent: "center",
    borderRadius: radius.md,
    backgroundColor: colors.primary[700],
    paddingHorizontal: spacing.lg,
  },
});
