import React, { useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

import {
  AppHeader,
  Screen,
  Badge,
  InlineSpinner,
  IconButton,
} from "../../components/ui/Layout";
import { Button } from "../../components/ui/Button";
import { Segmented } from "../../components/ui/Segmented";
import { EmptyState, ErrorState } from "../../components/ui/EmptyState";
import { ListSkeleton } from "../../components/ui/Loading";
import { usePagedList } from "../../hooks/usePagedList";
import { matchesRealtimeTypes, useRealtimeRefresh } from "../../realtime/useRealtimeRefresh";
import { listOrders } from "../../services/orders.service";
import { useAppSelector } from "../../store";
import { formatMoney, formatDate } from "../../theme/format";
import { orderStatusMeta } from "../../utils/orderStatus";
import {
  colors,
  radius,
  shadows,
  spacing,
  typography,
} from "../../theme/tokens";
import type { RootStackParamList } from "../../navigation/types";
import type { Order } from "../../types";

type Props = NativeStackScreenProps<RootStackParamList, "Orders">;

type Filter =
  | "ALL"
  | "PENDING"
  | "PAID"
  | "PROCESSING"
  | "SHIPPED"
  | "DELIVERED"
  | "COMPLETED"
  | "CANCELLED";

const FILTERS: { value: Filter; label: string }[] = [
  { value: "ALL", label: "All orders" },
  { value: "PENDING", label: "Pending" },
  { value: "PAID", label: "Paid" },
  { value: "PROCESSING", label: "Processing" },
  { value: "SHIPPED", label: "Shipped" },
  { value: "DELIVERED", label: "Delivered" },
  { value: "COMPLETED", label: "Completed" },
  { value: "CANCELLED", label: "Cancelled" },
];

export function OrdersScreen({ navigation }: Props) {
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const currency = useAppSelector((s) => s.prefs.currency);
  const [filter, setFilter] = useState<Filter>("ALL");

  const list = usePagedList<Order>(
    async (page) => {
      const result = await listOrders(
        page,
        15,
        filter === "ALL" ? undefined : filter,
      );
      return { items: result.orders, pagination: result.pagination };
    },
    [filter],
    { enabled: isAuthenticated },
  );
  useRealtimeRefresh(list.refresh, matchesRealtimeTypes("order.", "payment."));

  if (!isAuthenticated) {
    return (
      <Screen edges={false}>
        <AppHeader title="My orders" onBack={() => navigation.goBack()} />
        <EmptyState
          icon="receipt-outline"
          title="Sign in to see your orders"
          message="Order history, tracking and returns are tied to your WMPC account."
          actionLabel="Sign in"
          onAction={() => navigation.navigate("Auth")}
          secondaryLabel="Track an order without signing in"
          onSecondary={() => navigation.navigate("TrackOrder")}
        />
      </Screen>
    );
  }

  return (
    <Screen edges={false}>
      <AppHeader
        title="My orders"
        subtitle="Purchases, delivery and returns"
        onBack={() => navigation.goBack()}
        right={
          <IconButton
            icon="search-outline"
            label="Track an order"
            onPress={() => navigation.navigate("TrackOrder")}
          />
        }
      />
      <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.sm }}>
        <Segmented<Filter>
          value={filter}
          onChange={setFilter}
          options={FILTERS}
          scrollable
        />
      </View>

      {list.loading ? (
        <ListSkeleton rows={6} />
      ) : list.error ? (
        <ErrorState
          title="Orders could not load"
          message={list.error}
          onRetry={list.reload}
        />
      ) : (
        <FlatList
          data={list.items}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={{
            padding: spacing.lg,
            gap: spacing.md,
            paddingBottom: 80,
          }}
          refreshing={list.refreshing}
          onRefresh={list.refresh}
          onEndReached={list.loadMore}
          onEndReachedThreshold={0.4}
          renderItem={({ item }) => (
            <OrderCard
              order={item}
              currency={currency}
              onPress={() =>
                navigation.navigate("OrderDetail", { id: item.id })
              }
              onTrack={() =>
                item.tracking_number
                  ? navigation.navigate("TrackOrder", {
                      number: item.tracking_number,
                    })
                  : navigation.navigate("OrderDetail", { id: item.id })
              }
            />
          )}
          ListEmptyComponent={
            <EmptyState
              icon="receipt-outline"
              title={
                filter === "ALL"
                  ? "No orders yet"
                  : `No ${filter.toLowerCase()} orders`
              }
              message={
                filter === "ALL"
                  ? "When you check out, your orders — and server-verified payment status — appear here."
                  : "Try another status filter to find the order you are looking for."
              }
              actionLabel="Start shopping"
              onAction={() =>
                navigation.navigate("ProductList", {
                  title: "Shop all products",
                })
              }
              secondaryLabel={filter === "ALL" ? undefined : "Show all orders"}
              onSecondary={() => setFilter("ALL")}
            />
          }
          ListFooterComponent={
            list.loadingMore ? (
              <View style={{ paddingVertical: spacing.lg }}>
                <InlineSpinner label="Loading more orders" />
              </View>
            ) : list.loadMoreError ? (
              <View style={{ padding: spacing.md }}>
                <Button
                  title="Retry"
                  variant="secondary"
                  onPress={list.loadMore}
                />
              </View>
            ) : undefined
          }
        />
      )}
    </Screen>
  );
}

export function OrderCard({
  order,
  currency,
  onPress,
  onTrack,
}: {
  order: Order;
  currency: string;
  onPress: () => void;
  onTrack?: () => void;
}) {
  const meta = orderStatusMeta(order.status);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Order ${order.order_number}, ${meta.label}, ${formatMoney(order.total_amount, currency)}`}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.94 }]}
    >
      <View style={styles.head}>
        <View style={{ flex: 1 }}>
          <Text style={styles.number}>{order.order_number}</Text>
          <Text style={styles.date}>
            {formatDate(order.created_at)} ·{" "}
            {order.vendor?.vendor_profile?.business_name ?? "WMPC vendor"}
          </Text>
        </View>
        <Badge label={meta.label} tone={meta.tone} />
      </View>
      <View style={styles.body}>
        <View style={{ flex: 1 }}>
          <Text style={styles.items} numberOfLines={2}>
            {order.items
              ?.map((item) => `${item.product_name} ×${item.quantity}`)
              .join(", ") || `${order.items_count ?? 0} item(s)`}
          </Text>
          <Text style={styles.total}>
            {formatMoney(order.total_amount, currency)}
          </Text>
        </View>
        <View style={styles.actions}>
          {order.tracking_number && onTrack ? (
            <Button
              title="Track"
              size="sm"
              variant="secondary"
              onPress={onTrack}
              icon="location-outline"
            />
          ) : null}
          <Button
            title="Details"
            size="sm"
            variant="ghost"
            onPress={onPress}
            iconRight="chevron-forward"
          />
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
    ...shadows.card,
  },
  head: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.silver[50],
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  number: {
    ...typography.caption,
    fontWeight: "800",
    color: colors.text.primary,
  },
  date: { ...typography.small, color: colors.text.muted },
  body: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.md,
  },
  items: {
    ...typography.caption,
    color: colors.text.secondary,
    lineHeight: 17,
  },
  total: {
    ...typography.body,
    fontWeight: "800",
    color: colors.primary[800],
    marginTop: 4,
  },
  actions: { gap: 4, alignItems: "flex-end" },
});
