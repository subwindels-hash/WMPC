import { Image } from "expo-image";
import React, { useMemo, useRef, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { ScrollViewInstance } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  AppHeader,
  Screen,
  Badge,
  Panel,
  ListRow,
  SectionHeader,
} from "../../components/ui/Layout";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { ConfirmDialog } from "../../components/ui/Sheet";
import { ScreenFooter } from "../../components/footer/ScreenFooter";
import { useAppDispatch, useAppSelector } from "../../store";
import {
  clearCart,
  removeFromCart,
  selectCartTotal,
  setQuantity,
} from "../../store/cartSlice";
import { useAuthGuard } from "../../hooks/useAuthGuard";
import { useToast } from "../../components/feedback/Toast";
import { groupCartByVendor } from "../../services/orders.service";
import { colors, radius, spacing, typography } from "../../theme/tokens";
import { formatMoney } from "../../theme/format";
import type { RootStackParamList } from "../../navigation/types";
import type { SelectedOptions } from "../../types";

type Props = NativeStackScreenProps<RootStackParamList, "Cart">;

const DELIVERY_FEE_NOTE =
  "Delivery is confirmed by the vendor after checkout and is not charged in the cart total.";

export function CartScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const dispatch = useAppDispatch();
  const toast = useToast();
  const guard = useAuthGuard();
  const items = useAppSelector((s) => s.cart.items);
  const currency = useAppSelector((s) => s.prefs.currency);
  const [removeTarget, setRemoveTarget] = useState<{
    productId: number;
    options?: SelectedOptions;
  } | null>(null);
  const [clearOpen, setClearOpen] = useState(false);

  const groups = useMemo(() => groupCartByVendor(items), [items]);
  const subtotal = useMemo(() => selectCartTotal(items), [items]);
  const count = items.reduce((sum, item) => sum + item.quantity, 0);

  function checkout() {
    if (!guard("check out")) return;
    navigation.navigate("Checkout");
  }

  if (!items.length) {
    return (
      <Screen edges={false}>
        <AppHeader
          title="Your cart"
          onBack={
            navigation.canGoBack() ? () => navigation.goBack() : undefined
          }
        />
        <EmptyState
          icon="cart-outline"
          title="Your cart is empty"
          message="Browse featured products, deals and vendor stores to start an order. Your cart is saved on this device."
          actionLabel="Start shopping"
          onAction={() =>
            navigation.navigate("ProductList", { title: "Shop all products" })
          }
          secondaryLabel="View wishlist"
          onSecondary={() => navigation.navigate("Wishlist")}
        />
      </Screen>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <AppHeader
        title="Your cart"
        subtitle={`${count} item${count === 1 ? "" : "s"} from ${groups.length} vendor${groups.length === 1 ? "" : "s"}`}
        onBack={navigation.canGoBack() ? () => navigation.goBack() : undefined}
        right={
          <Pressable
            onPress={() => setClearOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Clear cart"
            hitSlop={6}
          >
            <Text style={styles.clear}>Clear</Text>
          </Pressable>
        }
      />
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={{
          padding: spacing.lg,
          paddingBottom: 140 + insets.bottom,
          gap: spacing.lg,
        }}
      >
        {groups.map((group) => (
          <Panel key={group.vendorId} padded={false}>
            <View style={styles.vendorHead}>
              <View style={styles.vendorIcon}>
                <Ionicons
                  name="storefront-outline"
                  size={16}
                  color={colors.primary[700]}
                />
              </View>
              <Text style={styles.vendorName} numberOfLines={1}>
                {group.vendorName}
              </Text>
              <Badge
                label={`${group.items.length} item${group.items.length === 1 ? "" : "s"}`}
                tone="neutral"
              />
            </View>
            {group.items.map((item, index) => (
              <View
                key={`${item.productId}-${item.options?.color ?? ""}-${item.options?.size ?? ""}-${item.options?.weight ?? ""}`}
              >
                <View style={styles.line}>
                  <Pressable
                    onPress={() =>
                      navigation.navigate("Product", { id: item.productId })
                    }
                    accessibilityRole="button"
                    accessibilityLabel={`Open ${item.name}`}
                  >
                    {item.image ? (
                      <Image
                        source={{ uri: item.image }}
                        style={styles.image}
                        contentFit="contain"
                      />
                    ) : (
                      <View style={[styles.image, styles.imageFallback]}>
                        <Ionicons
                          name="bag-handle-outline"
                          size={20}
                          color={colors.primary[300]}
                        />
                      </View>
                    )}
                  </Pressable>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={styles.name} numberOfLines={2}>
                      {item.name}
                    </Text>
                    {item.options &&
                    Object.values(item.options).some(Boolean) ? (
                      <Text style={styles.options}>
                        {[
                          item.options.color,
                          item.options.size,
                          item.options.weight,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </Text>
                    ) : null}
                    <Text style={styles.price}>
                      {formatMoney(item.price, currency)}
                    </Text>
                    <View style={styles.lineActions}>
                      <View style={styles.stepper}>
                        <Pressable
                          onPress={() =>
                            dispatch(
                              setQuantity({
                                productId: item.productId,
                                options: item.options,
                                quantity: item.quantity - 1,
                              }),
                            )
                          }
                          accessibilityRole="button"
                          accessibilityLabel={`Reduce quantity of ${item.name}`}
                          style={styles.stepButton}
                        >
                          <Ionicons
                            name="remove"
                            size={15}
                            color={colors.text.primary}
                          />
                        </Pressable>
                        <Text style={styles.qty}>{item.quantity}</Text>
                        <Pressable
                          onPress={() => {
                            if (
                              item.maxStock &&
                              item.quantity >= item.maxStock
                            ) {
                              toast.info(`Only ${item.maxStock} available`);
                              return;
                            }
                            dispatch(
                              setQuantity({
                                productId: item.productId,
                                options: item.options,
                                quantity: item.quantity + 1,
                              }),
                            );
                          }}
                          accessibilityRole="button"
                          accessibilityLabel={`Increase quantity of ${item.name}`}
                          style={styles.stepButton}
                        >
                          <Ionicons
                            name="add"
                            size={15}
                            color={colors.text.primary}
                          />
                        </Pressable>
                      </View>
                      <Pressable
                        onPress={() =>
                          setRemoveTarget({
                            productId: item.productId,
                            options: item.options,
                          })
                        }
                        accessibilityRole="button"
                        accessibilityLabel={`Remove ${item.name}`}
                        hitSlop={6}
                      >
                        <Text style={styles.remove}>Remove</Text>
                      </Pressable>
                    </View>
                  </View>
                </View>
                {index < group.items.length - 1 ? (
                  <View style={styles.divider} />
                ) : null}
              </View>
            ))}
            <View style={styles.vendorTotal}>
              <Text style={styles.vendorTotalLabel}>Vendor subtotal</Text>
              <Text style={styles.vendorTotalValue}>
                {formatMoney(group.subtotal, currency)}
              </Text>
            </View>
          </Panel>
        ))}

        <Panel>
          <SectionHeader title="Order summary" />
          <SummaryRow
            label="Items subtotal"
            value={formatMoney(subtotal, currency)}
          />
          <SummaryRow label="Delivery" value="Confirmed after checkout" muted />
          <View style={styles.summaryDivider} />
          <SummaryRow
            label="Total"
            value={formatMoney(subtotal, currency)}
            strong
          />
          <Text style={styles.note}>{DELIVERY_FEE_NOTE}</Text>
        </Panel>

        <Panel padded={false}>
          <ListRow
            icon="shield-checkmark-outline"
            title="Secure checkout"
            subtitle="Payments are verified by the WMPC backend"
            chevron={false}
          />
          <ListRow
            icon="gift-outline"
            title="Have a coupon or gift card?"
            subtitle="Apply it on the checkout screen"
            onPress={() => navigation.navigate("Checkout")}
            last
          />
        </Panel>

        <ScreenFooter
          navigation={navigation}
          onBackToTop={() => scrollRef.current?.scrollTo({ y: 0, animated: true })}
          style={{ marginHorizontal: -spacing.lg, marginTop: spacing.sm }}
        />
      </ScrollView>

      <View
        style={[styles.footer, { paddingBottom: insets.bottom + spacing.sm }]}
      >
        <View>
          <Text style={styles.footerLabel}>Total (excl. delivery)</Text>
          <Text style={styles.footerTotal}>
            {formatMoney(subtotal, currency)}
          </Text>
        </View>
        <Button
          title="Checkout"
          onPress={checkout}
          size="lg"
          style={{ flex: 1, marginLeft: spacing.lg }}
          icon="lock-closed-outline"
        />
      </View>

      <ConfirmDialog
        visible={removeTarget !== null}
        title="Remove item?"
        message="This product will be removed from your cart."
        confirmLabel="Remove"
        destructive
        onCancel={() => setRemoveTarget(null)}
        onConfirm={() => {
          if (removeTarget) dispatch(removeFromCart(removeTarget));
          setRemoveTarget(null);
        }}
      />
      <ConfirmDialog
        visible={clearOpen}
        title="Clear your cart?"
        message="All items will be removed from this device's cart."
        confirmLabel="Clear cart"
        destructive
        onCancel={() => setClearOpen(false)}
        onConfirm={() => {
          dispatch(clearCart());
          setClearOpen(false);
        }}
      />
    </View>
  );
}

function SummaryRow({
  label,
  value,
  strong,
  muted,
}: {
  label: string;
  value: string;
  strong?: boolean;
  muted?: boolean;
}) {
  return (
    <View style={styles.summaryRow}>
      <Text style={[styles.summaryLabel, strong && styles.summaryStrong]}>
        {label}
      </Text>
      <Text
        style={[
          styles.summaryValue,
          strong && styles.summaryStrong,
          muted && styles.summaryMuted,
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  clear: { ...typography.body, color: colors.danger[600], fontWeight: "700" },
  vendorHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.silver[50],
  },
  vendorIcon: {
    width: 28,
    height: 28,
    borderRadius: radius.sm,
    backgroundColor: colors.primary[50],
    alignItems: "center",
    justifyContent: "center",
  },
  vendorName: {
    ...typography.body,
    fontWeight: "700",
    color: colors.text.primary,
    flex: 1,
  },
  line: { flexDirection: "row", gap: spacing.md, padding: spacing.md },
  image: {
    width: 74,
    height: 74,
    borderRadius: radius.md,
    backgroundColor: colors.silver[50],
  },
  imageFallback: { alignItems: "center", justifyContent: "center" },
  name: { ...typography.body, fontWeight: "600", color: colors.text.primary },
  options: { ...typography.small, color: colors.text.muted },
  price: { ...typography.body, fontWeight: "800", color: colors.primary[800] },
  lineActions: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 2,
  },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
  },
  stepButton: {
    width: 32,
    height: 30,
    alignItems: "center",
    justifyContent: "center",
  },
  qty: {
    ...typography.caption,
    fontWeight: "800",
    color: colors.text.primary,
    minWidth: 22,
    textAlign: "center",
  },
  remove: {
    ...typography.caption,
    color: colors.danger[600],
    fontWeight: "700",
  },
  divider: { height: 1, backgroundColor: colors.border, marginLeft: 98 },
  vendorTotal: {
    flexDirection: "row",
    justifyContent: "space-between",
    padding: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.silver[50],
  },
  vendorTotalLabel: {
    ...typography.caption,
    color: colors.text.muted,
    fontWeight: "600",
  },
  vendorTotalValue: {
    ...typography.caption,
    color: colors.text.primary,
    fontWeight: "800",
  },
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 5,
  },
  summaryLabel: { ...typography.body, color: colors.text.muted },
  summaryValue: {
    ...typography.body,
    color: colors.text.primary,
    fontWeight: "600",
  },
  summaryStrong: {
    ...typography.subtitle,
    color: colors.text.primary,
    fontWeight: "800",
  },
  summaryMuted: {
    ...typography.caption,
    color: colors.text.muted,
    fontWeight: "600",
  },
  summaryDivider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: spacing.sm,
  },
  note: {
    ...typography.small,
    color: colors.text.faint,
    lineHeight: 16,
    marginTop: spacing.sm,
  },
  footer: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  footerLabel: { ...typography.small, color: colors.text.muted },
  footerTotal: { ...typography.title, color: colors.text.primary },
});
