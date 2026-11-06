import { Image } from "expo-image";
import React, { useEffect, useState } from "react";
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import {
  AppHeader,
  Screen,
  Badge,
  Panel,
  ListRow,
  SectionHeader,
} from "../../components/ui/Layout";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { EmptyState, ErrorState } from "../../components/ui/EmptyState";
import { ListSkeleton } from "../../components/ui/Loading";
import { useAsync } from "../../hooks/useAsync";
import { useAuthGuard } from "../../hooks/useAuthGuard";
import { useToast } from "../../components/feedback/Toast";
import { apiErrorMessage } from "../../api/client";
import {
  getAuction,
  listAuctions,
  placeBid,
  watchAuction,
} from "../../services/content.service";
import { useAppSelector } from "../../store";
import { formatMoney, productImage } from "../../theme/format";
import {
  colors,
  radius,
  shadows,
  spacing,
  typography,
} from "../../theme/tokens";
import type { RootStackParamList } from "../../navigation/types";
import type { Auction } from "../../types";

type ListProps = NativeStackScreenProps<RootStackParamList, "Auctions">;
type DetailProps = NativeStackScreenProps<RootStackParamList, "AuctionDetail">;

function countdown(endsAt: string): string {
  const diff = new Date(endsAt).getTime() - Date.now();
  if (!Number.isFinite(diff)) return "";
  if (diff <= 0) return "Ended";
  const days = Math.floor(diff / 86400000);
  const hours = Math.floor((diff % 86400000) / 3600000);
  const minutes = Math.floor((diff % 3600000) / 60000);
  if (days) return `${days}d ${hours}h left`;
  if (hours) return `${hours}h ${minutes}m left`;
  return `${minutes}m left`;
}

export function AuctionsScreen({ navigation }: ListProps) {
  const currency = useAppSelector((s) => s.prefs.currency);
  const [status, setStatus] = useState<string | undefined>("LIVE");
  const { data, loading, error, reload, refreshing, refresh } = useAsync(
    () => listAuctions(status),
    [status],
  );

  return (
    <Screen edges={false}>
      <AppHeader
        title="Auctions"
        subtitle="Bid live or buy instantly"
        onBack={() => navigation.goBack()}
      />
      <View style={styles.chips}>
        {[
          { value: "LIVE", label: "Live" },
          { value: "SCHEDULED", label: "Upcoming" },
          { value: "ENDED", label: "Ended" },
          { value: undefined, label: "All" },
        ].map((item) => (
          <Pressable
            key={item.label}
            onPress={() => setStatus(item.value)}
            accessibilityRole="button"
            style={[styles.chip, status === item.value && styles.chipActive]}
          >
            <Text
              style={[
                styles.chipText,
                status === item.value && styles.chipTextActive,
              ]}
            >
              {item.label}
            </Text>
          </Pressable>
        ))}
      </View>
      {loading ? (
        <ListSkeleton rows={5} />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : (
        <FlatList
          data={data ?? []}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={{
            padding: spacing.lg,
            gap: spacing.md,
            paddingBottom: 60,
          }}
          refreshing={refreshing}
          onRefresh={refresh}
          renderItem={({ item }) => (
            <AuctionCard
              auction={item}
              currency={currency}
              onPress={() =>
                navigation.navigate("AuctionDetail", { id: item.id })
              }
            />
          )}
          ListEmptyComponent={
            <EmptyState
              icon="hammer-outline"
              title="No auctions here"
              message="Live and upcoming auctions from WMPC vendors will appear in this list."
              actionLabel="Browse products"
              onAction={() =>
                navigation.navigate("ProductList", {
                  title: "Shop all products",
                })
              }
            />
          }
        />
      )}
    </Screen>
  );
}

function AuctionCard({
  auction,
  currency,
  onPress,
}: {
  auction: Auction;
  currency: string;
  onPress: () => void;
}) {
  const image = productImage(auction.product ?? undefined);
  const price = auction.current_bid ?? auction.starting_price;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${auction.title ?? auction.product?.name ?? "Auction"}, current bid ${formatMoney(price, currency)}`}
      style={styles.card}
    >
      <View style={styles.image}>
        {image ? (
          <Image
            source={{ uri: image }}
            style={{ width: "100%", height: "100%" }}
            contentFit="contain"
          />
        ) : (
          <Ionicons
            name="hammer-outline"
            size={24}
            color={colors.primary[300]}
          />
        )}
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Text style={styles.title} numberOfLines={2}>
            {auction.title ?? auction.product?.name ?? "Auction"}
          </Text>
          <Badge
            label={auction.status}
            tone={auction.status === "LIVE" ? "danger" : "neutral"}
          />
        </View>
        <Text style={styles.bid}>{formatMoney(price, currency)}</Text>
        <Text style={styles.meta}>
          {auction.bid_count ?? 0} bids · {countdown(auction.ends_at)}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={17} color={colors.text.faint} />
    </Pressable>
  );
}

export function AuctionDetailScreen({ navigation, route }: DetailProps) {
  const { id } = route.params;
  const toast = useToast();
  const guard = useAuthGuard();
  const currency = useAppSelector((s) => s.prefs.currency);
  const [bid, setBid] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const {
    data,
    loading,
    error: loadError,
    reload,
    refresh,
  } = useAsync(() => getAuction(id), [id]);

  useEffect(() => {
    if (!data) return;
    void watchAuction(id).catch(() => undefined);
  }, [data, id]);

  const minimum = Math.max(
    Number(data?.starting_price ?? 0),
    Number(data?.current_bid ?? 0) + 1,
  );

  async function submitBid() {
    if (!guard("place a bid")) return;
    const value = Number(bid);
    if (!Number.isFinite(value) || value < minimum) {
      setError(`Your bid must be at least ${formatMoney(minimum, currency)}`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await placeBid(id, value);
      toast.success("Bid placed");
      setBid("");
      await refresh();
    } catch (err) {
      setError(apiErrorMessage(err, "Could not place the bid"));
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <Screen edges={false}>
        <AppHeader title="Auction" onBack={() => navigation.goBack()} />
        <ListSkeleton rows={6} />
      </Screen>
    );
  }
  if (loadError || !data) {
    return (
      <Screen edges={false}>
        <AppHeader title="Auction" onBack={() => navigation.goBack()} />
        <ErrorState
          message={loadError ?? "Auction not found"}
          onRetry={reload}
        />
      </Screen>
    );
  }

  const image = productImage(data.product ?? undefined);
  return (
    <Screen edges={false}>
      <AppHeader
        title={data.title ?? data.product?.name ?? "Auction"}
        onBack={() => navigation.goBack()}
      />
      <ScrollView
        contentContainerStyle={{
          padding: spacing.lg,
          paddingBottom: 60,
          gap: spacing.lg,
        }}
      >
        <View style={styles.detailImage}>
          {image ? (
            <Image
              source={{ uri: image }}
              style={{ width: "100%", height: "100%" }}
              contentFit="contain"
            />
          ) : (
            <Ionicons
              name="hammer-outline"
              size={40}
              color={colors.primary[300]}
            />
          )}
        </View>
        <Panel>
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: spacing.sm,
            }}
          >
            <Badge
              label={data.status}
              tone={data.status === "LIVE" ? "danger" : "neutral"}
            />
            <Badge label={countdown(data.ends_at)} tone="warning" />
          </View>
          <Text style={styles.currentBid}>
            {formatMoney(data.current_bid ?? data.starting_price, currency)}
          </Text>
          <Text style={styles.meta}>
            Current bid · {data.bid_count ?? 0} bids · starts at{" "}
            {formatMoney(data.starting_price, currency)}
          </Text>
          {data.buy_now_price ? (
            <Text style={styles.buyNow}>
              Buy now available at {formatMoney(data.buy_now_price, currency)}
            </Text>
          ) : null}
          {data.product ? (
            <Button
              title="View product"
              variant="secondary"
              onPress={() =>
                navigation.navigate("Product", { id: data.product!.id })
              }
              style={{ marginTop: spacing.md }}
            />
          ) : null}
        </Panel>
        <Panel>
          <SectionHeader
            title="Place a bid"
            subtitle={`Minimum ${formatMoney(minimum, currency)}`}
          />
          <View style={{ gap: spacing.sm }}>
            <Input
              label="Your bid (NGN)"
              value={bid}
              onChangeText={(value) => setBid(value.replace(/[^0-9.]/g, ""))}
              keyboardType="decimal-pad"
              icon="cash-outline"
            />
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <Button
              title="Place bid"
              onPress={submitBid}
              loading={busy}
              fullWidth
            />
          </View>
        </Panel>
        <Panel padded={false}>
          <ListRow
            icon="shield-checkmark-outline"
            title="Auction rules"
            subtitle="Winning bids are binding; payment is requested by the vendor"
            chevron={false}
          />
          <ListRow
            icon="time-outline"
            title="Ends"
            subtitle={new Date(data.ends_at).toLocaleString(undefined, {
              dateStyle: "full",
              timeStyle: "short",
            })}
            chevron={false}
            last
          />
        </Panel>
        <Text style={styles.meta}>
          Bid confirmation and auction settlement are handled by the WMPC
          backend. The app never keeps its own bid state.
        </Text>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: {
    flexDirection: "row",
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  chipActive: {
    backgroundColor: colors.chrome[900],
    borderColor: colors.chrome[900],
  },
  chipText: {
    ...typography.caption,
    color: colors.text.secondary,
    fontWeight: "600",
  },
  chipTextActive: { color: "#ffffff" },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    ...shadows.card,
  },
  image: {
    width: 76,
    height: 76,
    borderRadius: radius.md,
    backgroundColor: colors.silver[50],
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  title: {
    ...typography.body,
    fontWeight: "700",
    color: colors.text.primary,
    flexShrink: 1,
  },
  bid: { ...typography.subtitle, color: colors.primary[800] },
  meta: { ...typography.small, color: colors.text.muted },
  detailImage: {
    height: 260,
    borderRadius: radius.lg,
    backgroundColor: colors.silver[50],
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  currentBid: {
    ...typography.display,
    color: colors.primary[800],
    marginTop: spacing.sm,
  },
  buyNow: {
    ...typography.caption,
    color: colors.success[700],
    marginTop: spacing.xs,
    fontWeight: "700",
  },
  error: {
    ...typography.caption,
    color: colors.danger[700],
    backgroundColor: colors.danger[50],
    padding: spacing.sm,
    borderRadius: radius.sm,
  },
});
