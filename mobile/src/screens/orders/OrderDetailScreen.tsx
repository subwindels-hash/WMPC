import { Image } from "expo-image";
import React, { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  AppHeader,
  RefreshScrollView,
  Screen,
  Panel,
  ListRow,
  Badge,
  SectionHeader,
  Divider,
} from "../../components/ui/Layout";
import { Button } from "../../components/ui/Button";
import { TextArea } from "../../components/ui/Input";
import { BottomSheet } from "../../components/ui/Sheet";
import { ErrorState } from "../../components/ui/EmptyState";
import { ListSkeleton } from "../../components/ui/Loading";
import { useAsync } from "../../hooks/useAsync";
import { useToast } from "../../components/feedback/Toast";
import {
  cancelOrder,
  confirmOrderDelivery,
  getOrder,
  getShipmentForOrder,
  reorderOrder,
  requestRefund,
} from "../../services/orders.service";
import { addToCart } from "../../store/cartSlice";
import { useAppDispatch, useAppSelector } from "../../store";
import {
  formatMoney,
  formatDate,
  timeAgo,
  productImage,
} from "../../theme/format";
import {
  ORDER_FLOW,
  orderProgress,
  orderStatusMeta,
  isTerminal,
  shipmentStatusMeta,
} from "../../utils/orderStatus";
import { colors, radius, spacing, typography } from "../../theme/tokens";
import type { RootStackParamList } from "../../navigation/types";
import type { Shipment } from "../../types";

type Props = NativeStackScreenProps<RootStackParamList, "OrderDetail">;

export function OrderDetailScreen({ navigation, route }: Props) {
  const { id } = route.params;
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const toast = useToast();
  const currency = useAppSelector((s) => s.prefs.currency);
  const [refundOpen, setRefundOpen] = useState(false);
  const [refundReason, setRefundReason] = useState("");
  const [refundBusy, setRefundBusy] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelBusy, setCancelBusy] = useState(false);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [reorderBusy, setReorderBusy] = useState(false);

  const { data, loading, error, reload, refresh, refreshing } =
    useAsync(async () => {
      const order = await getOrder(id);
      const shipment = order.tracking_number
        ? await getShipmentForOrder(id).catch(() => null)
        : await getShipmentForOrder(id).catch(() => null);
      return { order, shipment };
    }, [id]);

  const order = data?.order;
  const shipment: Shipment | null = data?.shipment ?? null;
  const meta = orderStatusMeta(order?.status);
  const progress = orderProgress(order?.status);
  const address = useMemo(() => {
    const raw = order?.shipping_address;
    if (!raw) return null;
    if (typeof raw === "string")
      return { line1: raw } as Record<string, string>;
    return raw as Record<string, string>;
  }, [order?.shipping_address]);

  async function submitRefund() {
    if (!order) return;
    if (refundReason.trim().length < 10) {
      toast.error("Describe the issue in at least 10 characters");
      return;
    }
    setRefundBusy(true);
    try {
      await requestRefund(order.id, refundReason.trim());
      toast.success("Refund request submitted — WMPC support will review it");
      setRefundOpen(false);
      setRefundReason("");
    } catch (err) {
      toast.error(
        (err as any)?.response?.data?.message ??
          "Could not submit the refund request",
      );
    } finally {
      setRefundBusy(false);
    }
  }

  async function submitCancel() {
    if (!order) return;
    setCancelBusy(true);
    try {
      await cancelOrder(order.id, cancelReason.trim() || undefined);
      toast.success("Order cancelled — held escrow returned to your wallet");
      setCancelOpen(false);
      setCancelReason("");
      reload();
    } catch (err) {
      toast.error(
        (err as any)?.response?.data?.error?.message ??
          (err as any)?.response?.data?.message ??
          "Could not cancel this order",
      );
    } finally {
      setCancelBusy(false);
    }
  }

  async function handleConfirmDelivery() {
    if (!order) return;
    setConfirmBusy(true);
    try {
      await confirmOrderDelivery(order.id, "Confirmed from WMPC mobile app");
      toast.success("Delivery confirmed! Escrow released to the vendor.");
      reload();
    } catch (err) {
      toast.error(
        (err as any)?.response?.data?.error?.message ??
          (err as any)?.response?.data?.message ??
          "Could not confirm delivery",
      );
    } finally {
      setConfirmBusy(false);
    }
  }

  async function reorder() {
    if (!order?.items?.length) return;
    setReorderBusy(true);
    try {
      const serverReorder = await reorderOrder(order.id).catch(() => null);
      if (serverReorder && serverReorder.items.length > 0) {
        serverReorder.items.forEach((item) => {
          dispatch(
            addToCart({
              productId: item.productId,
              vendorId: item.vendorId,
              vendorName: item.vendorName,
              name: item.name,
              price: Number(item.price),
              image: item.image ?? undefined,
              quantity: item.quantity,
              options: item.selectedOptions ?? undefined,
            }),
          );
        });
      } else {
        order.items.forEach((item) => {
          dispatch(
            addToCart({
              productId: item.product_id,
              vendorId: Number(order.vendor?.id ?? 0),
              vendorName:
                order.vendor?.vendor_profile?.business_name ?? "WMPC vendor",
              name: item.product_name,
              price: Number(item.unit_price),
              image: productImage(item.product ?? undefined),
              quantity: item.quantity,
              options: item.options ?? undefined,
            }),
          );
        });
      }
      toast.success("Items added to your cart");
      navigation.navigate("Cart");
    } finally {
      setReorderBusy(false);
    }
  }

  if (loading) {
    return (
      <Screen edges={false}>
        <AppHeader title="Order" onBack={() => navigation.goBack()} />
        <ListSkeleton rows={8} />
      </Screen>
    );
  }

  if (error || !order) {
    return (
      <Screen edges={false}>
        <AppHeader title="Order" onBack={() => navigation.goBack()} />
        <ErrorState
          title="Order could not load"
          message={error ?? "This order is not available."}
          onRetry={reload}
        />
      </Screen>
    );
  }

  const statusUpper = (order.status ?? "").toUpperCase();
  const canRefund = ["DELIVERED", "COMPLETED"].includes(statusUpper);
  const canCancel = ["PENDING", "PAID", "PROCESSING"].includes(statusUpper);
  const canConfirmDelivery = [
    "SHIPPED",
    "OUT_FOR_DELIVERY",
    "DELIVERED",
  ].includes(statusUpper);
  const canTrack = Boolean(order.tracking_number || shipment);

  return (
    <Screen edges={false}>
      <AppHeader
        title={`Order ${order.order_number}`}
        subtitle={formatDate(order.created_at)}
        onBack={() => navigation.goBack()}
      />
      <RefreshScrollView
        contentContainerStyle={{
          padding: spacing.lg,
          paddingBottom: insets.bottom + 120,
          gap: spacing.lg,
        }}
        refreshing={refreshing}
        onRefresh={refresh}
      >
        <View
          style={[styles.statusBanner, { borderColor: toneBorder(meta.tone) }]}
        >
          <View
            style={[
              styles.statusIcon,
              { backgroundColor: toneBackground(meta.tone) },
            ]}
          >
            <Ionicons name={meta.icon} size={20} color={toneColor(meta.tone)} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.statusLabel}>{meta.label}</Text>
            <Text style={styles.statusDescription}>{meta.description}</Text>
            {order.payment_status ? (
              <Text style={styles.statusMeta}>
                Payment: {order.payment_status} ·{" "}
                {order.payment_method ?? "WMPC"}
              </Text>
            ) : null}
          </View>
          <Badge
            label={formatMoney(order.total_amount, currency)}
            tone={meta.tone}
          />
        </View>

        {!isTerminal(order.status) ? (
          <Panel>
            <SectionHeader title="Fulfilment progress" />
            <View style={{ gap: 0 }}>
              {ORDER_FLOW.map((step, index) => {
                const done = progress >= index;
                const current = progress === index;
                const stepMeta = orderStatusMeta(step);
                return (
                  <View key={step} style={styles.timelineRow}>
                    <View style={styles.timelineCol}>
                      <View
                        style={[
                          styles.timelineDot,
                          done
                            ? {
                                backgroundColor: colors.primary[600],
                                borderColor: colors.primary[600],
                              }
                            : null,
                        ]}
                      >
                        {done ? (
                          <Ionicons
                            name="checkmark"
                            size={11}
                            color="#ffffff"
                          />
                        ) : null}
                      </View>
                      {index < ORDER_FLOW.length - 1 ? (
                        <View
                          style={[
                            styles.timelineLine,
                            done && { backgroundColor: colors.primary[200] },
                          ]}
                        />
                      ) : null}
                    </View>
                    <View
                      style={{
                        flex: 1,
                        paddingBottom:
                          index < ORDER_FLOW.length - 1 ? spacing.md : 0,
                      }}
                    >
                      <Text
                        style={[
                          styles.timelineLabel,
                          current && { color: colors.primary[800] },
                        ]}
                      >
                        {stepMeta.label}
                      </Text>
                      {current ? (
                        <Text style={styles.timelineHint}>
                          {stepMeta.description}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                );
              })}
            </View>
          </Panel>
        ) : null}

        <Panel>
          <SectionHeader
            title="Items"
            subtitle={`${order.items?.length ?? 0} product(s)`}
          />
          <View style={{ gap: spacing.md }}>
            {order.items?.map((item) => (
              <Pressable
                key={item.id}
                onPress={() =>
                  navigation.navigate("Product", { id: item.product_id })
                }
                accessibilityRole="button"
                accessibilityLabel={`Open ${item.product_name}`}
                style={styles.itemRow}
              >
                {productImage(item.product ?? undefined) ? (
                  <Image
                    source={{ uri: productImage(item.product ?? undefined) }}
                    style={styles.itemImage}
                    contentFit="contain"
                  />
                ) : (
                  <View style={[styles.itemImage, styles.itemFallback]}>
                    <Ionicons
                      name="bag-handle-outline"
                      size={18}
                      color={colors.primary[300]}
                    />
                  </View>
                )}
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemName} numberOfLines={2}>
                    {item.product_name}
                  </Text>
                  <Text style={styles.itemMeta}>
                    Qty {item.quantity} ·{" "}
                    {formatMoney(item.unit_price, currency)}
                    {item.options && Object.values(item.options).some(Boolean)
                      ? ` · ${[item.options.color, item.options.size, item.options.weight].filter(Boolean).join(" / ")}`
                      : ""}
                  </Text>
                </View>
                <Text style={styles.itemTotal}>
                  {formatMoney(
                    Number(item.unit_price) * item.quantity,
                    currency,
                  )}
                </Text>
              </Pressable>
            ))}
          </View>
          <Divider style={{ marginVertical: spacing.md }} />
          <SummaryRow
            label="Subtotal"
            value={formatMoney(order.subtotal ?? order.total_amount, currency)}
          />
          {Number(order.discount_amount ?? 0) > 0 ? (
            <SummaryRow
              label="Discount"
              value={`− ${formatMoney(order.discount_amount ?? 0, currency)}`}
            />
          ) : null}
          <SummaryRow
            label="Delivery"
            value={formatMoney(order.shipping_fee ?? 0, currency)}
          />
          <SummaryRow
            label="Total"
            value={formatMoney(order.total_amount, currency)}
            strong
          />
        </Panel>

        {canTrack ? (
          <Panel padded={false}>
            <View style={styles.panelHead}>
              <Text style={styles.panelTitle}>Delivery</Text>
              <Badge
                label={shipmentStatusMeta(shipment?.status).label}
                tone={shipmentStatusMeta(shipment?.status).tone}
              />
            </View>
            <ListRow
              icon="location-outline"
              title={
                order.tracking_number ?? shipment?.tracking_number ?? "Tracking"
              }
              subtitle="Open live tracking"
              value="Track"
              onPress={() =>
                navigation.navigate("TrackOrder", {
                  number: order.tracking_number ?? shipment?.tracking_number,
                })
              }
            />
            {address ? (
              <ListRow
                icon="home-outline"
                title="Delivery address"
                subtitle={[
                  address.fullName ?? address.full_name,
                  address.address,
                  address.city,
                  address.state,
                  address.country,
                ]
                  .filter(Boolean)
                  .join(", ")}
                chevron={false}
                last
              />
            ) : null}
          </Panel>
        ) : address ? (
          <Panel padded={false}>
            <ListRow
              icon="home-outline"
              title="Delivery address"
              subtitle={[
                address.fullName ?? address.full_name,
                address.address,
                address.city,
                address.state,
                address.country,
              ]
                .filter(Boolean)
                .join(", ")}
              chevron={false}
              last
            />
          </Panel>
        ) : null}

        <Panel padded={false}>
          <ListRow
            icon="chatbubble-ellipses-outline"
            title="Contact vendor"
            subtitle={
              order.vendor?.vendor_profile?.business_name ?? "WMPC vendor"
            }
            onPress={() =>
              order.vendor?.id &&
              navigation.navigate("VendorStore", { id: order.vendor.id })
            }
          />
          <ListRow
            icon="help-buoy-outline"
            title="Get help with this order"
            subtitle="Support tickets and chat"
            onPress={() => navigation.navigate("SupportTickets")}
          />
          <ListRow
            icon="return-down-back-outline"
            title="Return policy"
            onPress={() => navigation.navigate("Info", { page: "returns" })}
            last
          />
        </Panel>

        {canConfirmDelivery ? (
          <Button
            title="Confirm delivery & release escrow"
            onPress={handleConfirmDelivery}
            loading={confirmBusy}
            icon="checkmark-circle-outline"
            fullWidth
          />
        ) : null}

        <View style={styles.actions}>
          <Button
            title="Buy again"
            variant="secondary"
            onPress={reorder}
            loading={reorderBusy}
            icon="repeat-outline"
            disabled={!order.items?.length}
            style={{ flex: 1 }}
          />
          {canCancel ? (
            <Button
              title="Cancel order"
              variant="ghost"
              onPress={() => setCancelOpen(true)}
              style={{ flex: 1 }}
            />
          ) : canRefund ? (
            <Button
              title="Request refund"
              variant="ghost"
              onPress={() => setRefundOpen(true)}
              style={{ flex: 1 }}
            />
          ) : (
            <Button
              title="Support"
              variant="ghost"
              onPress={() => navigation.navigate("SupportTickets")}
              style={{ flex: 1 }}
            />
          )}
        </View>
        <Text style={styles.updated}>
          Last updated {timeAgo(order.updated_at ?? order.created_at)}
        </Text>
      </RefreshScrollView>

      <BottomSheet
        visible={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title="Cancel this order"
      >
        <View
          style={{
            padding: spacing.lg,
            gap: spacing.md,
            paddingBottom: insets.bottom + spacing.lg,
          }}
        >
          <Text style={styles.sheetNote}>
            Cancelling before shipment restores reserved stock and immediately
            returns any held escrow funds to your WMPC wallet.
          </Text>
          <TextArea
            label="Reason (optional)"
            value={cancelReason}
            onChangeText={setCancelReason}
            placeholder="e.g. Ordered by mistake, updating shipping address…"
            minHeight={90}
            maxLength={300}
          />
          <Button
            title="Confirm cancellation"
            onPress={submitCancel}
            loading={cancelBusy}
            fullWidth
          />
        </View>
      </BottomSheet>

      <BottomSheet
        visible={refundOpen}
        onClose={() => setRefundOpen(false)}
        title="Request a refund"
      >
        <View
          style={{
            padding: spacing.lg,
            gap: spacing.md,
            paddingBottom: insets.bottom + spacing.lg,
          }}
        >
          <Text style={styles.sheetNote}>
            Refunds are reviewed by WMPC. Describe what went wrong; the vendor
            cannot approve or reject this request from the app.
          </Text>
          <TextArea
            label="Reason"
            value={refundReason}
            onChangeText={setRefundReason}
            placeholder="e.g. Item arrived damaged, wrong size delivered…"
            minHeight={110}
            maxLength={1000}
          />
          <Button
            title="Submit refund request"
            onPress={submitRefund}
            loading={refundBusy}
            fullWidth
          />
        </View>
      </BottomSheet>
    </Screen>
  );
}

function SummaryRow({
  label,
  value,
  strong,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <View style={styles.summaryRow}>
      <Text style={[styles.summaryLabel, strong && styles.summaryStrong]}>
        {label}
      </Text>
      <Text style={[styles.summaryValue, strong && styles.summaryStrong]}>
        {value}
      </Text>
    </View>
  );
}

function toneColor(tone: string) {
  switch (tone) {
    case "success":
      return colors.success[700];
    case "warning":
      return colors.warning[700];
    case "danger":
      return colors.danger[600];
    case "primary":
      return colors.primary[700];
    case "info":
      return colors.info[700];
    default:
      return colors.text.secondary;
  }
}

function toneBackground(tone: string) {
  switch (tone) {
    case "success":
      return colors.success[50];
    case "warning":
      return colors.warning[50];
    case "danger":
      return colors.danger[50];
    case "primary":
      return colors.primary[50];
    case "info":
      return colors.info[50];
    default:
      return colors.silver[100];
  }
}

function toneBorder(tone: string) {
  switch (tone) {
    case "success":
      return colors.success[200];
    case "warning":
      return colors.warning[200];
    case "danger":
      return colors.danger[200];
    case "primary":
      return colors.primary[200];
    case "info":
      return colors.info[200];
    default:
      return colors.border;
  }
}

const styles = StyleSheet.create({
  statusBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    backgroundColor: colors.surface,
  },
  statusIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
  },
  statusLabel: { ...typography.subtitle, color: colors.text.primary },
  statusDescription: {
    ...typography.small,
    color: colors.text.muted,
    lineHeight: 15,
  },
  statusMeta: { ...typography.small, color: colors.text.faint, marginTop: 2 },
  timelineRow: { flexDirection: "row", gap: spacing.md },
  timelineCol: { alignItems: "center", width: 20 },
  timelineDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  timelineLine: {
    width: 2,
    flex: 1,
    backgroundColor: colors.border,
    marginTop: 2,
  },
  timelineLabel: {
    ...typography.caption,
    fontWeight: "700",
    color: colors.text.secondary,
  },
  timelineHint: { ...typography.small, color: colors.text.muted },
  itemRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  itemImage: {
    width: 52,
    height: 52,
    borderRadius: radius.md,
    backgroundColor: colors.silver[50],
  },
  itemFallback: { alignItems: "center", justifyContent: "center" },
  itemName: {
    ...typography.caption,
    fontWeight: "700",
    color: colors.text.primary,
  },
  itemMeta: { ...typography.small, color: colors.text.muted, marginTop: 2 },
  itemTotal: {
    ...typography.caption,
    fontWeight: "800",
    color: colors.text.primary,
  },
  panelHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  panelTitle: {
    ...typography.body,
    fontWeight: "700",
    color: colors.text.primary,
  },
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 3,
  },
  summaryLabel: { ...typography.body, color: colors.text.muted },
  summaryValue: {
    ...typography.body,
    color: colors.text.primary,
    fontWeight: "600",
  },
  summaryStrong: {
    ...typography.subtitle,
    fontWeight: "800",
    color: colors.text.primary,
  },
  actions: { flexDirection: "row", gap: spacing.sm },
  updated: {
    ...typography.small,
    color: colors.text.faint,
    textAlign: "center",
  },
  sheetNote: {
    ...typography.caption,
    color: colors.text.muted,
    lineHeight: 18,
  },
});
