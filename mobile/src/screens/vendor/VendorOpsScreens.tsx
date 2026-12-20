import React, { useState } from "react";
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
  Screen,
  Badge,
  Panel,
  ListRow,
  SectionHeader,
  InlineSpinner,
} from "../../components/ui/Layout";
import { Button } from "../../components/ui/Button";
import { Input, TextArea, OptionChips } from "../../components/ui/Input";
import { BottomSheet } from "../../components/ui/Sheet";
import PreviousPayoutAccountVerification, {
  type MobilePreviousPayoutAccountGrant,
} from "../../components/payout/PreviousPayoutAccountVerification";
import { EmptyState, ErrorState } from "../../components/ui/EmptyState";
import { ListSkeleton } from "../../components/ui/Loading";
import { StatTile } from "../../components/ui/Card";
import {
  WorkspaceHeader,
  type WorkspaceSection,
} from "../../components/nav/WorkspaceHeader";
import { SectionSwitcher } from "../../components/nav/SectionSwitcher";
import { useAsync } from "../../hooks/useAsync";
import { usePagedList } from "../../hooks/usePagedList";
import { matchesRealtimeTypes, useRealtimeRefresh } from "../../realtime/useRealtimeRefresh";
import { useToast } from "../../components/feedback/Toast";
import { apiErrorMessage } from "../../api/client";
import {
  advanceKitchenOrder,
  createCoupon,
  createFlashSale,
  createSettlementAccount,
  createStream,
  endStream,
  getCommissionSummary,
  getKitchenQueue,
  getSettlementDashboard,
  getVendorDashboard,
  getStoreSettings,
  getVendorOnboarding,
  listCoupons,
  listFlashSales,
  listSettlements,
  listSettlementAccounts,
  listPendingSettlementAccounts,
  listVendorOrders,
  listVendorStreams,
  saveOnboardingPayment,
  startStream,
  stopFlashSale,
  updateOrderStatus,
  updateStoreSetting,
} from "../../services/vendor.service";
import { useAppSelector } from "../../store";
import { formatMoney, formatDate, humanise } from "../../theme/format";
import { orderStatusMeta } from "../../utils/orderStatus";
import { colors, radius, spacing, typography } from "../../theme/tokens";
import type { VendorStackParamList } from "../../navigation/types";
import type { Coupon, Order } from "../../types";

type OrdersProps = NativeStackScreenProps<VendorStackParamList, "VendorOrders">;
type AnalyticsProps = NativeStackScreenProps<
  VendorStackParamList,
  "VendorAnalytics"
>;
type SettlementsProps = NativeStackScreenProps<
  VendorStackParamList,
  "VendorSettlements"
>;
type CouponsProps = NativeStackScreenProps<
  VendorStackParamList,
  "VendorCoupons"
>;
type SettingsProps = NativeStackScreenProps<
  VendorStackParamList,
  "VendorStoreSettings"
>;
type OnboardingProps = NativeStackScreenProps<
  VendorStackParamList,
  "VendorOnboarding"
>;
type KitchenProps = NativeStackScreenProps<
  VendorStackParamList,
  "VendorKitchen"
>;

const VENDOR_STATUSES = [
  "PAID",
  "PROCESSING",
  "SHIPPED",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "COMPLETED",
] as const;

function useVendorChrome(
  navigation: { navigate: (screen: string) => void },
  active: string,
): {
  sections: WorkspaceSection[];
  menuOpen: boolean;
  setMenuOpen: (value: boolean) => void;
} {
  const [menuOpen, setMenuOpen] = useState(false);
  const sections: WorkspaceSection[] = [
    {
      key: "home",
      label: "Overview",
      icon: "grid-outline",
      onPress: () => navigation.navigate("VendorHome"),
      active: active === "home",
    },
    {
      key: "products",
      label: "Products",
      icon: "cube-outline",
      onPress: () => navigation.navigate("VendorProducts"),
      active: active === "products",
    },
    {
      key: "orders",
      label: "Orders",
      icon: "receipt-outline",
      onPress: () => navigation.navigate("VendorOrders"),
      active: active === "orders",
    },
    {
      key: "analytics",
      label: "Analytics",
      icon: "stats-chart-outline",
      onPress: () => navigation.navigate("VendorAnalytics"),
      active: active === "analytics",
    },
    {
      key: "settlements",
      label: "Settlements",
      icon: "cash-outline",
      onPress: () => navigation.navigate("VendorSettlements"),
      active: active === "settlements",
    },
    {
      key: "coupons",
      label: "Promotions",
      icon: "pricetag-outline",
      onPress: () => navigation.navigate("VendorCoupons"),
      active: active === "coupons",
    },
    {
      key: "kitchen",
      label: "Kitchen",
      icon: "restaurant-outline",
      onPress: () => navigation.navigate("VendorKitchen"),
      active: active === "kitchen",
    },
    {
      key: "settings",
      label: "Store",
      icon: "settings-outline",
      onPress: () => navigation.navigate("VendorStoreSettings"),
      active: active === "settings",
    },
  ];
  return { sections, menuOpen, setMenuOpen };
}

export function VendorOrdersScreen({ navigation }: OrdersProps) {
  const toast = useToast();
  const currency = useAppSelector((s) => s.prefs.currency);
  const [status, setStatus] = useState<string | undefined>();
  const [target, setTarget] = useState<Order | null>(null);
  const [nextStatus, setNextStatus] = useState<string>("PROCESSING");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const { sections, menuOpen, setMenuOpen } = useVendorChrome(
    navigation as never,
    "orders",
  );
  const list = usePagedList<Order>(
    async (page) => {
      const result = await listVendorOrders(page, status);
      return { items: result.orders, pagination: result.pagination };
    },
    [status],
  );
  useRealtimeRefresh(list.refresh, matchesRealtimeTypes("order.", "payment."));

  async function update() {
    if (!target) return;
    setBusy(true);
    try {
      await updateOrderStatus(target.id, nextStatus, note.trim() || undefined);
      toast.success(`Order marked ${humanise(nextStatus)}`);
      setTarget(null);
      setNote("");
      list.reload();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not update the order"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen edges={false}>
      <WorkspaceHeader
        title="Orders"
        subtitle={`${list.total} order(s)`}
        sections={sections}
        onOpenMenu={() => setMenuOpen(true)}
      />
      <SectionSwitcher
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        sections={sections}
        title="Vendor sections"
      />
      <View style={styles.chips}>
        {[undefined, ...VENDOR_STATUSES].map((item) => (
          <Pressable
            key={item ?? "all"}
            onPress={() => setStatus(item)}
            accessibilityRole="button"
            style={[styles.chip, status === item && styles.chipActive]}
          >
            <Text
              style={[
                styles.chipText,
                status === item && styles.chipTextActive,
              ]}
            >
              {item ? humanise(item) : "All orders"}
            </Text>
          </Pressable>
        ))}
      </View>
      {list.loading ? (
        <ListSkeleton rows={6} />
      ) : list.error ? (
        <ErrorState message={list.error} onRetry={list.reload} />
      ) : (
        <FlatList
          data={list.items}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={{
            padding: spacing.lg,
            gap: spacing.sm,
            paddingBottom: 60,
          }}
          refreshing={list.refreshing}
          onRefresh={list.refresh}
          onEndReached={list.loadMore}
          onEndReachedThreshold={0.4}
          renderItem={({ item }) => (
            <Panel>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: spacing.sm,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.orderNumber}>{item.order_number}</Text>
                  <Text style={styles.hint}>
                    {formatDate(item.created_at)} ·{" "}
                    {item.customer
                      ? `${item.customer.first_name ?? ""} ${item.customer.last_name ?? ""}`.trim()
                      : "Customer"}
                  </Text>
                </View>
                <Badge
                  label={orderStatusMeta(item.status).label}
                  tone={orderStatusMeta(item.status).tone}
                />
              </View>
              <Text style={styles.hint} numberOfLines={2}>
                {item.items
                  ?.map((line) => `${line.product_name} ×${line.quantity}`)
                  .join(", ") || `${item.items_count ?? 0} item(s)`}
              </Text>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginTop: spacing.sm,
                }}
              >
                <Text style={styles.orderTotal}>
                  {formatMoney(item.total_amount, currency)}
                </Text>
                <Button
                  title="Update status"
                  size="sm"
                  variant="secondary"
                  onPress={() => {
                    setTarget(item);
                    const currentIndex = VENDOR_STATUSES.indexOf(
                      item.status as (typeof VENDOR_STATUSES)[number],
                    );
                    setNextStatus(
                      VENDOR_STATUSES[
                        Math.min(currentIndex + 1, VENDOR_STATUSES.length - 1)
                      ] ?? "PROCESSING",
                    );
                    setNote("");
                  }}
                />
              </View>
            </Panel>
          )}
          ListEmptyComponent={
            <EmptyState
              icon="receipt-outline"
              title="No orders in this view"
              message="Orders from shoppers appear here as soon as checkout completes. The backend checks vendor ownership on every update."
            />
          }
          ListFooterComponent={
            list.loadingMore ? (
              <InlineSpinner label="Loading more orders" />
            ) : undefined
          }
        />
      )}

      <BottomSheet
        visible={target !== null}
        onClose={() => setTarget(null)}
        title={`Order ${target?.order_number ?? ""}`}
      >
        <View
          style={{
            padding: spacing.lg,
            gap: spacing.md,
            paddingBottom: spacing.xxl,
          }}
        >
          <OptionChips
            label="New status"
            value={nextStatus}
            onChange={setNextStatus}
            options={VENDOR_STATUSES.map((item) => ({
              value: item,
              label: humanise(item),
            }))}
          />
          <TextArea
            label="Note (optional)"
            value={note}
            onChangeText={setNote}
            minHeight={70}
            placeholder="Shared with the order timeline"
            maxLength={500}
          />
          <Button
            title="Save status"
            onPress={update}
            loading={busy}
            fullWidth
          />
          <Text style={styles.hint}>
            Customers see the new status and note in their order timeline.
          </Text>
        </View>
      </BottomSheet>
    </Screen>
  );
}

export function VendorAnalyticsScreen({ navigation }: AnalyticsProps) {
  const currency = useAppSelector((s) => s.prefs.currency);
  const { sections, menuOpen, setMenuOpen } = useVendorChrome(
    navigation as never,
    "analytics",
  );
  const [days, setDays] = useState(30);
  const commission = useAsync(getCommissionSummary, []);
  const [dashboard, setDashboard] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  React.useEffect(() => {
    let active = true;
    setLoading(true);
    getVendorDashboard(days)
      .then((result) => {
        if (active) setDashboard(result);
      })
      .catch((err) => active && setError(apiErrorMessage(err)))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [days]);

  return (
    <Screen edges={false}>
      <WorkspaceHeader
        title="Analytics"
        subtitle="Store performance"
        sections={sections}
        onOpenMenu={() => setMenuOpen(true)}
      />
      <SectionSwitcher
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        sections={sections}
        title="Vendor sections"
      />
      <ScrollView
        contentContainerStyle={{
          padding: spacing.lg,
          gap: spacing.lg,
          paddingBottom: 60,
        }}
      >
        <OptionChips
          label="Period"
          value={String(days)}
          onChange={(value) => setDays(Number(value))}
          options={[7, 30, 90].map((period) => ({
            value: String(period),
            label: `${period} days`,
          }))}
        />
        {loading ? (
          <ListSkeleton rows={3} />
        ) : error ? (
          <ErrorState message={error} />
        ) : (
          <View style={styles.statGrid}>
            <StatTile
              icon="cash-outline"
              label="Revenue"
              value={formatMoney(Number(dashboard?.revenue ?? 0), currency)}
              tone="primary"
            />
            <StatTile
              icon="receipt-outline"
              label="Orders"
              value={String(dashboard?.orders ?? 0)}
            />
            <StatTile
              icon="cube-outline"
              label="Units"
              value={String(dashboard?.units_sold ?? 0)}
            />
            <StatTile
              icon="eye-outline"
              label="Views"
              value={String(dashboard?.product_views ?? 0)}
            />
          </View>
        )}
        {dashboard?.revenue_series?.length ? (
          <Panel>
            <SectionHeader
              title="Revenue trend"
              subtitle={`Last ${days} days`}
            />
            <View style={{ gap: 4 }}>
              {dashboard.revenue_series
                .slice(-14)
                .map((point: { date: string; revenue: number }) => {
                  const max = Math.max(
                    ...dashboard.revenue_series.map(
                      (entry: { revenue: number }) => Number(entry.revenue),
                    ),
                    1,
                  );
                  return (
                    <View key={point.date} style={styles.barRow}>
                      <Text style={styles.barLabel}>
                        {new Date(point.date).toLocaleDateString(undefined, {
                          day: "2-digit",
                          month: "short",
                        })}
                      </Text>
                      <View style={styles.barTrack}>
                        <View
                          style={[
                            styles.barFill,
                            {
                              width: `${Math.max(2, (Number(point.revenue) / max) * 100)}%`,
                            },
                          ]}
                        />
                      </View>
                      <Text style={styles.barValue}>
                        {formatMoney(point.revenue, currency)}
                      </Text>
                    </View>
                  );
                })}
            </View>
          </Panel>
        ) : null}
        <Panel>
          <SectionHeader
            title="Commissions"
            subtitle="Platform fees from the WMPC commission service"
          />
          {commission.loading ? (
            <InlineSpinner />
          ) : commission.data ? (
            <View style={{ gap: spacing.sm }}>
              <SummaryRow
                label="Gross sales"
                value={formatMoney(
                  Number(commission.data.total_sales ?? 0),
                  currency,
                )}
              />
              <SummaryRow
                label="Commission"
                value={formatMoney(
                  Number(commission.data.total_commission ?? 0),
                  currency,
                )}
              />
              <SummaryRow
                label="Net payable"
                value={formatMoney(
                  Number(commission.data.net_payable ?? 0),
                  currency,
                )}
                strong
              />
            </View>
          ) : (
            <Text style={styles.hint}>
              Commission data is not available yet.
            </Text>
          )}
        </Panel>
        {dashboard?.top_products?.length ? (
          <Panel>
            <SectionHeader title="Best sellers" />
            {dashboard.top_products
              .slice(0, 6)
              .map(
                (item: {
                  id: number;
                  name: string;
                  units: number;
                  revenue: number;
                }) => (
                  <View key={item.id} style={styles.topRow}>
                    <Text style={styles.topName} numberOfLines={1}>
                      {item.name}
                    </Text>
                    <Text style={styles.hint}>{item.units} units</Text>
                    <Text style={styles.topValue}>
                      {formatMoney(item.revenue, currency)}
                    </Text>
                  </View>
                ),
              )}
          </Panel>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

export function VendorSettlementsScreen({ navigation }: SettlementsProps) {
  const currency = useAppSelector((s) => s.prefs.currency);
  const user = useAppSelector((s) => s.auth.user);
  const toast = useToast();
  const { sections, menuOpen, setMenuOpen } = useVendorChrome(
    navigation as never,
    "settlements",
  );
  const dashboard = useAsync(getSettlementDashboard, []);
  const settlements = useAsync(listSettlements, []);
  const accounts = useAsync(listSettlementAccounts, []);
  const pendingAccounts = useAsync(listPendingSettlementAccounts, []);
  const activeAccounts = (accounts.data ?? []).filter(
    (account) => account.is_active !== false,
  );
  const displayedAccounts = [
    ...(pendingAccounts.data ?? []),
    ...activeAccounts,
  ];
  const [accountOpen, setAccountOpen] = useState(false);
  const [form, setForm] = useState({
    legalBusinessName: "",
    bankName: "",
    bankCode: "",
    bankAccountIdentifier: "",
    accountHolderName: "",
    gateway: "PAYSTACK" as "PAYSTACK" | "FLUTTERWAVE",
  });
  const [previousAccountGrant, setPreviousAccountGrant] =
    useState<MobilePreviousPayoutAccountGrant | null>(null);
  const [previousAccountResetKey, setPreviousAccountResetKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function resetPreviousAccount() {
    setPreviousAccountGrant(null);
    setPreviousAccountResetKey((key) => key + 1);
  }

  function closeAccountForm() {
    setAccountOpen(false);
    setForm({
      legalBusinessName: "",
      bankName: "",
      bankCode: "",
      bankAccountIdentifier: "",
      accountHolderName: "",
      gateway: "PAYSTACK",
    });
    resetPreviousAccount();
  }

  async function addAccount() {
    setError(null);
    if (!user?.id) {
      setError("Sign in with a vendor account to manage settlement details");
      return;
    }
    if (
      !form.legalBusinessName.trim() ||
      !form.bankName.trim() ||
      !form.bankCode.trim() ||
      !/^\d{10}$/.test(form.bankAccountIdentifier.trim()) ||
      !form.accountHolderName.trim()
    ) {
      setError("Enter the business, bank code, 10-digit account number and account holder");
      return;
    }
    if ((pendingAccounts.data ?? []).length > 0) {
      setError("Your latest settlement destination is pending security review. Wait for approval or rejection before adding another account.");
      return;
    }
    if (activeAccounts.length > 0 && !previousAccountGrant) {
      setError("Verify your previous bank account before requesting a change");
      return;
    }
    setBusy(true);
    try {
      await createSettlementAccount({
        ...form,
        vendorId: user.id,
        legalBusinessName: form.legalBusinessName.trim(),
        bankName: form.bankName.trim(),
        bankCode: form.bankCode.trim(),
        bankAccountIdentifier: form.bankAccountIdentifier.trim(),
        accountHolderName: form.accountHolderName.trim(),
        ...(previousAccountGrant ? {
          previousAccountVerificationToken: previousAccountGrant.token,
          stepUpToken: previousAccountGrant.stepUpToken,
        } : {}),
      });
      toast.success("Settlement destination submitted for security review");
      closeAccountForm();
      accounts.reload();
      pendingAccounts.reload();
    } catch (err) {
      resetPreviousAccount();
      setError(apiErrorMessage(err, "Could not add the settlement account"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen edges={false}>
      <WorkspaceHeader
        title="Settlements"
        subtitle="Payouts and commissions"
        sections={sections}
        onOpenMenu={() => setMenuOpen(true)}
      />
      <SectionSwitcher
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        sections={sections}
        title="Vendor sections"
      />
      <ScrollView
        contentContainerStyle={{
          padding: spacing.lg,
          gap: spacing.lg,
          paddingBottom: 60,
        }}
      >
        {dashboard.loading ? (
          <ListSkeleton rows={3} />
        ) : (
          <View style={styles.statGrid}>
            <StatTile
              icon="wallet-outline"
              label="Available"
              value={formatMoney(
                Number((dashboard.data as any)?.available ?? 0),
                currency,
              )}
              tone="primary"
            />
            <StatTile
              icon="time-outline"
              label="Pending"
              value={formatMoney(
                Number((dashboard.data as any)?.pending ?? 0),
                currency,
              )}
            />
            <StatTile
              icon="checkmark-done-outline"
              label="Paid out"
              value={formatMoney(
                Number((dashboard.data as any)?.paid ?? 0),
                currency,
              )}
              tone="success"
            />
          </View>
        )}
        <Panel padded={false}>
          <SectionHeader
            title="Settlement accounts"
            subtitle="Payout destinations reviewed by WMPC"
            actionLabel="Add account"
            onAction={() => setAccountOpen(true)}
            style={{ padding: spacing.md }}
          />
          {accounts.loading ? (
            <InlineSpinner />
          ) : displayedAccounts.length === 0 ? (
            <View style={{ padding: spacing.md }}>
              <Text style={styles.hint}>
                No settlement account on file. Add one so payouts can be
                released.
              </Text>
            </View>
          ) : (
            displayedAccounts.map((account, index) => (
              <ListRow
                key={String(account.id ?? index)}
                icon="business-outline"
                title={account.bank_name ?? "Bank account"}
                subtitle={`${String(account.masked_account_number ?? "••••")} · ${String(account.account_holder_name ?? "")}`}
                badge={account.status ?? account.payout_status ?? account.verification_status}
                last={index === displayedAccounts.length - 1}
              />
            ))
          )}
        </Panel>
        <Panel padded={false}>
          <SectionHeader
            title="Settlement history"
            style={{ padding: spacing.md }}
          />
          {settlements.loading ? (
            <InlineSpinner />
          ) : (settlements.data ?? []).length === 0 ? (
            <View style={{ padding: spacing.md }}>
              <Text style={styles.hint}>
                No settlements have been released yet.
              </Text>
            </View>
          ) : (
            settlements.data!.map((settlement, index) => (
              <ListRow
                key={String(settlement.id ?? index)}
                icon="cash-outline"
                title={formatMoney(Number(settlement.amount ?? 0), currency)}
                subtitle={`${formatDate(settlement.created_at)} · ${humanise(settlement.status)}`}
                last={index === settlements.data!.length - 1}
              />
            ))
          )}
        </Panel>
        <Button
          title="Add settlement account"
          variant="secondary"
          onPress={() => setAccountOpen(true)}
          icon="add"
        />
      </ScrollView>

      <BottomSheet
        visible={accountOpen}
        onClose={closeAccountForm}
        title="Add or change settlement account"
      >
        <View
          style={{
            padding: spacing.lg,
            gap: spacing.md,
            paddingBottom: spacing.xxl,
          }}
        >
          <Input
            label="Legal business name"
            value={form.legalBusinessName}
            onChangeText={(value) => setForm({ ...form, legalBusinessName: value })}
          />
          <Input
            label="Bank name"
            value={form.bankName}
            onChangeText={(value) => setForm({ ...form, bankName: value })}
          />
          <Input
            label="Bank code (e.g. 058)"
            value={form.bankCode}
            onChangeText={(value) => setForm({ ...form, bankCode: value.replace(/[^0-9A-Za-z]/g, "") })}
            placeholder="058"
          />
          <OptionChips
            label="Verification provider"
            value={form.gateway}
            onChange={(value) => setForm({ ...form, gateway: value })}
            options={[
              { value: "PAYSTACK", label: "Paystack" },
              { value: "FLUTTERWAVE", label: "Flutterwave" },
            ]}
          />
          <Input
            label="New 10-digit account number"
            value={form.bankAccountIdentifier}
            onChangeText={(value) =>
              setForm({ ...form, bankAccountIdentifier: value.replace(/[^0-9]/g, "") })
            }
            keyboardType="number-pad"
            secureTextEntry
            autoComplete="off"
            autoCapitalize="none"
          />
          <Input
            label="Account holder name"
            value={form.accountHolderName}
            onChangeText={(value) => setForm({ ...form, accountHolderName: value })}
          />
          <PreviousPayoutAccountVerification
            accountType="VENDOR"
            onVerified={setPreviousAccountGrant}
            resetKey={previousAccountResetKey}
            disabled={busy}
          />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Button
            title="Submit destination for security review"
            onPress={() => void addAccount()}
            loading={busy}
            disabled={
              (pendingAccounts.data ?? []).length > 0 ||
              (activeAccounts.length > 0 && !previousAccountGrant)
            }
            fullWidth
          />
        </View>
      </BottomSheet>
    </Screen>
  );
}

export function VendorCouponsScreen({ navigation }: CouponsProps) {
  const toast = useToast();
  const currency = useAppSelector((s) => s.prefs.currency);
  const { sections, menuOpen, setMenuOpen } = useVendorChrome(
    navigation as never,
    "coupons",
  );
  const coupons = useAsync(listCoupons, []);
  const flash = useAsync(listFlashSales, []);
  const [couponOpen, setCouponOpen] = useState(false);
  const [flashOpen, setFlashOpen] = useState(false);
  const [couponForm, setCouponForm] = useState({
    code: "",
    type: "PERCENTAGE",
    value: "",
    minPurchase: "",
    maxUses: "",
  });
  const [flashForm, setFlashForm] = useState({
    productId: "",
    price: "",
    startsAt: "",
    endsAt: "",
    stockLimit: "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function saveCoupon() {
    setError(null);
    if (!couponForm.code.trim() || !couponForm.value)
      return setError("Code and discount value are required");
    setBusy(true);
    try {
      await createCoupon({
        code: couponForm.code.trim().toUpperCase(),
        type: couponForm.type as "PERCENTAGE" | "FIXED",
        value: Number(couponForm.value),
        minOrderAmount: couponForm.minPurchase
          ? Number(couponForm.minPurchase)
          : undefined,
        usageLimit: couponForm.maxUses ? Number(couponForm.maxUses) : undefined,
      });
      toast.success("Coupon created");
      setCouponOpen(false);
      coupons.reload();
    } catch (err) {
      setError(apiErrorMessage(err, "Could not create the coupon"));
    } finally {
      setBusy(false);
    }
  }

  async function saveFlashSale() {
    setError(null);
    if (!flashForm.productId || !flashForm.price)
      return setError("Product and flash price are required");
    setBusy(true);
    try {
      await createFlashSale({
        productId: Number(flashForm.productId),
        salePrice: Number(flashForm.price),
        startsAt: flashForm.startsAt
          ? new Date(flashForm.startsAt).toISOString()
          : new Date().toISOString(),
        endsAt: flashForm.endsAt
          ? new Date(flashForm.endsAt).toISOString()
          : new Date(Date.now() + 86400000).toISOString(),
      });
      toast.success("Flash sale scheduled");
      setFlashOpen(false);
      flash.reload();
    } catch (err) {
      setError(apiErrorMessage(err, "Could not create the flash sale"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen edges={false}>
      <WorkspaceHeader
        title="Promotions"
        subtitle="Coupons and flash sales"
        sections={sections}
        onOpenMenu={() => setMenuOpen(true)}
      />
      <SectionSwitcher
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        sections={sections}
        title="Vendor sections"
      />
      <ScrollView
        contentContainerStyle={{
          padding: spacing.lg,
          gap: spacing.lg,
          paddingBottom: 60,
        }}
      >
        <Panel padded={false}>
          <SectionHeader
            title="Coupons"
            actionLabel="Create"
            onAction={() => setCouponOpen(true)}
            style={{ padding: spacing.md }}
          />
          {coupons.loading ? (
            <InlineSpinner />
          ) : (coupons.data ?? []).length === 0 ? (
            <View style={{ padding: spacing.md }}>
              <Text style={styles.hint}>No coupons yet.</Text>
            </View>
          ) : (
            coupons.data!.map((coupon: Coupon, index) => (
              <ListRow
                key={String(coupon.id ?? index)}
                icon="pricetag-outline"
                title={String(coupon.code)}
                subtitle={`${String(coupon.type ?? "")} ${coupon.value ?? ""} · used ${coupon.used_count ?? 0}${coupon.usage_limit ? `/${coupon.usage_limit}` : ""}`}
                badge={coupon.is_active === false ? "Inactive" : "Active"}
                last={index === coupons.data!.length - 1}
              />
            ))
          )}
        </Panel>
        <Panel padded={false}>
          <SectionHeader
            title="Flash sales"
            actionLabel="Schedule"
            onAction={() => setFlashOpen(true)}
            style={{ padding: spacing.md }}
          />
          {flash.loading ? (
            <InlineSpinner />
          ) : (flash.data ?? []).length === 0 ? (
            <View style={{ padding: spacing.md }}>
              <Text style={styles.hint}>No flash sales scheduled.</Text>
            </View>
          ) : (
            flash.data!.map((sale, index) => (
              <View
                key={`${sale.product_id ?? index}`}
                style={{
                  padding: spacing.md,
                  borderBottomWidth: index === flash.data!.length - 1 ? 0 : 1,
                  borderBottomColor: colors.border,
                }}
              >
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: spacing.sm,
                  }}
                >
                  <Text style={styles.orderNumber}>
                    {sale.product?.name ?? `Product #${sale.product_id}`}
                  </Text>
                  <Badge
                    label={sale.status === "ENDED" ? "Ended" : "Live"}
                    tone={sale.status === "ENDED" ? "neutral" : "success"}
                  />
                </View>
                <Text style={styles.hint}>
                  {formatMoney(Number(sale.sale_price ?? 0), currency)}
                  {sale.ends_at ? ` · ends ${formatDate(sale.ends_at)}` : ""}
                </Text>
                <Button
                  title="Stop sale"
                  size="sm"
                  variant="ghost"
                  onPress={async () => {
                    try {
                      await stopFlashSale(Number(sale.product_id));
                      toast.success("Flash sale stopped");
                      flash.reload();
                    } catch (err) {
                      toast.error(
                        apiErrorMessage(err, "Could not stop the sale"),
                      );
                    }
                  }}
                  style={{ alignSelf: "flex-start" }}
                />
              </View>
            ))
          )}
        </Panel>
      </ScrollView>

      <BottomSheet
        visible={couponOpen}
        onClose={() => setCouponOpen(false)}
        title="Create coupon"
      >
        <View
          style={{
            padding: spacing.lg,
            gap: spacing.md,
            paddingBottom: spacing.xxl,
          }}
        >
          <Input
            label="Code"
            value={couponForm.code}
            onChangeText={(value) =>
              setCouponForm({ ...couponForm, code: value.toUpperCase() })
            }
            autoCapitalize="characters"
          />
          <OptionChips
            label="Discount type"
            value={couponForm.type}
            onChange={(value) => setCouponForm({ ...couponForm, type: value })}
            options={[
              { value: "PERCENTAGE", label: "Percentage" },
              { value: "FIXED", label: "Fixed amount" },
            ]}
          />
          <Input
            label="Value"
            value={couponForm.value}
            onChangeText={(value) =>
              setCouponForm({
                ...couponForm,
                value: value.replace(/[^0-9.]/g, ""),
              })
            }
            keyboardType="decimal-pad"
          />
          <Input
            label="Minimum purchase"
            value={couponForm.minPurchase}
            onChangeText={(value) =>
              setCouponForm({
                ...couponForm,
                minPurchase: value.replace(/[^0-9.]/g, ""),
              })
            }
            keyboardType="decimal-pad"
          />
          <Input
            label="Maximum uses"
            value={couponForm.maxUses}
            onChangeText={(value) =>
              setCouponForm({
                ...couponForm,
                maxUses: value.replace(/[^0-9]/g, ""),
              })
            }
            keyboardType="number-pad"
          />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Button
            title="Create coupon"
            onPress={saveCoupon}
            loading={busy}
            fullWidth
          />
        </View>
      </BottomSheet>

      <BottomSheet
        visible={flashOpen}
        onClose={() => setFlashOpen(false)}
        title="Schedule flash sale"
      >
        <View
          style={{
            padding: spacing.lg,
            gap: spacing.md,
            paddingBottom: spacing.xxl,
          }}
        >
          <Input
            label="Product ID"
            value={flashForm.productId}
            onChangeText={(value) =>
              setFlashForm({
                ...flashForm,
                productId: value.replace(/[^0-9]/g, ""),
              })
            }
            keyboardType="number-pad"
          />
          <Input
            label="Flash price (NGN)"
            value={flashForm.price}
            onChangeText={(value) =>
              setFlashForm({
                ...flashForm,
                price: value.replace(/[^0-9.]/g, ""),
              })
            }
            keyboardType="decimal-pad"
          />
          <Input
            label="Starts at"
            value={flashForm.startsAt}
            onChangeText={(value) =>
              setFlashForm({ ...flashForm, startsAt: value })
            }
            placeholder="YYYY-MM-DD HH:mm"
          />
          <Input
            label="Ends at"
            value={flashForm.endsAt}
            onChangeText={(value) =>
              setFlashForm({ ...flashForm, endsAt: value })
            }
            placeholder="YYYY-MM-DD HH:mm"
          />
          <Input
            label="Stock limit"
            value={flashForm.stockLimit}
            onChangeText={(value) =>
              setFlashForm({
                ...flashForm,
                stockLimit: value.replace(/[^0-9]/g, ""),
              })
            }
            keyboardType="number-pad"
          />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Button
            title="Schedule sale"
            onPress={saveFlashSale}
            loading={busy}
            fullWidth
          />
        </View>
      </BottomSheet>
    </Screen>
  );
}

export function VendorStoreSettingsScreen({ navigation }: SettingsProps) {
  const toast = useToast();
  const { sections, menuOpen, setMenuOpen } = useVendorChrome(
    navigation as never,
    "settings",
  );
  const [streams, setStreams] = useState<any[]>([]);
  const [openSheet, setOpenSheet] = useState<
    "profile" | "description" | "policy" | "stream" | null
  >(null);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const settings = useAsync(getStoreSettings, []);
  const live = useAsync(listVendorStreams, []);

  React.useEffect(() => {
    setStreams(live.data ?? []);
  }, [live.data]);

  async function saveSetting(category: string) {
    setBusy(true);
    try {
      await updateStoreSetting(category, value);
      toast.success("Store setting saved");
      setOpenSheet(null);
      setValue("");
      settings.reload();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not save the setting"));
    } finally {
      setBusy(false);
    }
  }

  async function createLive() {
    setBusy(true);
    try {
      await createStream({ title: value || "WMPC live show" });
      toast.success("Live show created as a draft");
      setOpenSheet(null);
      setValue("");
      live.reload();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not create the live show"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen edges={false}>
      <WorkspaceHeader
        title="Store settings"
        subtitle="Profile and live studio"
        sections={sections}
        onOpenMenu={() => setMenuOpen(true)}
      />
      <SectionSwitcher
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        sections={sections}
        title="Vendor sections"
      />
      <ScrollView
        contentContainerStyle={{
          padding: spacing.lg,
          gap: spacing.lg,
          paddingBottom: 60,
        }}
      >
        <Panel padded={false}>
          <SectionHeader
            title="Storefront"
            subtitle="Stored by the WMPC store settings service"
            style={{ padding: spacing.md }}
          />
          {settings.loading ? (
            <InlineSpinner />
          ) : (settings.data ?? []).length === 0 ? (
            <View style={{ padding: spacing.md }}>
              <Text style={styles.hint}>
                No store settings saved yet. Add your store profile and
                policies.
              </Text>
            </View>
          ) : (
            settings.data!.map((setting, index) => (
              <ListRow
                key={String(setting.id ?? `${setting.category}-${index}`)}
                icon="storefront-outline"
                title={humanise(setting.category)}
                subtitle={
                  typeof setting.value === "string"
                    ? setting.value
                    : JSON.stringify(setting.value)
                }
                value="Edit"
                onPress={() => {
                  setOpenSheet(
                    setting.category === "policy" ? "policy" : "profile",
                  );
                  setValue(
                    typeof setting.value === "string" ? setting.value : "",
                  );
                }}
                last={index === settings.data!.length - 1}
              />
            ))
          )}
        </Panel>
        <Panel>
          <SectionHeader title="Store profile" />
          <Text style={styles.hint}>
            Update the public store description, policies and contact details
            shoppers see on your storefront. Store identity and verification are
            managed with WMPC support.
          </Text>
          <View
            style={{
              flexDirection: "row",
              gap: spacing.sm,
              marginTop: spacing.md,
            }}
          >
            <Button
              title="Edit description"
              size="sm"
              variant="secondary"
              onPress={() => {
                setOpenSheet("description");
                setValue("");
              }}
            />
            <Button
              title="Edit policy"
              size="sm"
              variant="secondary"
              onPress={() => {
                setOpenSheet("policy");
                setValue("");
              }}
            />
          </View>
        </Panel>
        <Panel padded={false}>
          <SectionHeader
            title="Live studio"
            actionLabel="New show"
            onAction={() => {
              setOpenSheet("stream");
              setValue("");
            }}
            style={{ padding: spacing.md }}
          />
          {streams.length === 0 ? (
            <View style={{ padding: spacing.md }}>
              <Text style={styles.hint}>No live shows yet.</Text>
            </View>
          ) : (
            streams.map((stream, index) => (
              <View
                key={String(stream.id ?? index)}
                style={{
                  padding: spacing.md,
                  borderBottomWidth: index === streams.length - 1 ? 0 : 1,
                  borderBottomColor: colors.border,
                }}
              >
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: spacing.sm,
                  }}
                >
                  <Text style={styles.orderNumber} numberOfLines={1}>
                    {stream.title ?? `Show ${stream.id}`}
                  </Text>
                  <Badge
                    label={stream.status ?? "DRAFT"}
                    tone={stream.status === "LIVE" ? "danger" : "neutral"}
                  />
                </View>
                <View
                  style={{
                    flexDirection: "row",
                    gap: spacing.sm,
                    marginTop: spacing.sm,
                  }}
                >
                  <Button
                    title="Start"
                    size="sm"
                    onPress={async () => {
                      try {
                        await startStream(Number(stream.id));
                        toast.success("Stream is live");
                        live.reload();
                      } catch (err) {
                        toast.error(
                          apiErrorMessage(err, "Could not start the stream"),
                        );
                      }
                    }}
                  />
                  <Button
                    title="End"
                    size="sm"
                    variant="secondary"
                    onPress={async () => {
                      try {
                        await endStream(Number(stream.id));
                        toast.success("Stream ended");
                        live.reload();
                      } catch (err) {
                        toast.error(
                          apiErrorMessage(err, "Could not end the stream"),
                        );
                      }
                    }}
                  />
                </View>
              </View>
            ))
          )}
        </Panel>
        <Panel padded={false}>
          <ListRow
            icon="checkmark-done-outline"
            title="Vendor onboarding"
            subtitle="Store setup, payout details and completion"
            onPress={() => navigation.navigate("VendorOnboarding")}
            last
          />
        </Panel>
      </ScrollView>

      <BottomSheet
        visible={openSheet !== null}
        onClose={() => setOpenSheet(null)}
        title={openSheet === "stream" ? "New live show" : "Edit store setting"}
      >
        <View
          style={{
            padding: spacing.lg,
            gap: spacing.md,
            paddingBottom: spacing.xxl,
          }}
        >
          <TextArea
            label="Value"
            value={value}
            onChangeText={setValue}
            minHeight={100}
          />
          <Button
            title={openSheet === "stream" ? "Create show" : "Save"}
            onPress={() =>
              openSheet === "stream"
                ? createLive()
                : saveSetting(openSheet ?? "profile")
            }
            loading={busy}
            fullWidth
          />
        </View>
      </BottomSheet>
    </Screen>
  );
}

export function VendorOnboardingScreen({ navigation }: OnboardingProps) {
  const toast = useToast();
  const { sections, menuOpen, setMenuOpen } = useVendorChrome(
    navigation as never,
    "settings",
  );
  const state = useAsync(getVendorOnboarding, []);
  const [form, setForm] = useState({
    legalBusinessName: "",
    bankName: "",
    bankCode: "",
    bankAccountIdentifier: "",
    accountHolderName: "",
    gateway: "PAYSTACK" as "PAYSTACK" | "FLUTTERWAVE",
  });
  const [showPaymentForm, setShowPaymentForm] = useState(false);
  const [previousAccountGrant, setPreviousAccountGrant] =
    useState<MobilePreviousPayoutAccountGrant | null>(null);
  const [previousVerificationRequired, setPreviousVerificationRequired] = useState<boolean | null>(null);
  const [previousAccountResetKey, setPreviousAccountResetKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const paymentConfigured = Boolean(
    state.data?.steps?.find((step) => step.id === "payment")?.complete,
  );

  function resetPreviousAccount() {
    setPreviousAccountGrant(null);
    setPreviousVerificationRequired(null);
    setPreviousAccountResetKey((key) => key + 1);
  }

  async function save() {
    setError(null);
    if (
      !form.legalBusinessName.trim() ||
      !form.bankName.trim() ||
      !form.bankCode.trim() ||
      !/^\d{10}$/.test(form.bankAccountIdentifier.trim()) ||
      !form.accountHolderName.trim()
    ) {
      setError("Complete all payout fields, including the bank code and 10-digit account number");
      return;
    }
    if (previousVerificationRequired === null) {
      setError("Previous payout account verification is still loading. Please try again.");
      return;
    }
    if (previousVerificationRequired === true && !previousAccountGrant) {
      setError("Verify your previous bank account before requesting a change");
      return;
    }
    setBusy(true);
    try {
      await saveOnboardingPayment({
        ...form,
        legalBusinessName: form.legalBusinessName.trim(),
        bankName: form.bankName.trim(),
        bankCode: form.bankCode.trim(),
        bankAccountIdentifier: form.bankAccountIdentifier.trim(),
        accountHolderName: form.accountHolderName.trim(),
        ...(previousAccountGrant ? {
          previousAccountVerificationToken: previousAccountGrant.token,
          stepUpToken: previousAccountGrant.stepUpToken,
        } : {}),
      });
      toast.success(previousVerificationRequired === true
        ? "Bank account change submitted for security review"
        : "Settlement details submitted for verification");
      setForm({
        legalBusinessName: "",
        bankName: "",
        bankCode: "",
        bankAccountIdentifier: "",
        accountHolderName: "",
        gateway: "PAYSTACK",
      });
      resetPreviousAccount();
      setShowPaymentForm(false);
      state.reload();
    } catch (err) {
      resetPreviousAccount();
      setError(apiErrorMessage(err, "Could not save payout details"));
    } finally {
      setBusy(false);
    }
  }

  const steps = state.data?.steps ?? [];

  return (
    <Screen edges={false}>
      <WorkspaceHeader
        title="Vendor onboarding"
        subtitle="Verification and payouts"
        sections={sections}
        onOpenMenu={() => setMenuOpen(true)}
      />
      <SectionSwitcher
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        sections={sections}
        title="Vendor sections"
      />
      <ScrollView
        contentContainerStyle={{
          padding: spacing.lg,
          gap: spacing.lg,
          paddingBottom: 60,
        }}
        keyboardShouldPersistTaps="handled"
      >
        {state.loading ? (
          <ListSkeleton rows={4} />
        ) : (
          <Panel>
            <SectionHeader
              title="Progress"
              subtitle={state.data?.storeName ?? "Your store"}
            />
            <View style={{ gap: spacing.sm }}>
              {steps.map((step) => (
                <View key={step.id} style={styles.stepRow}>
                  <Ionicons
                    name={step.complete ? "checkmark-circle" : "ellipse-outline"}
                    size={18}
                    color={step.complete ? colors.success[600] : colors.text.faint}
                  />
                  <Text
                    style={[
                      styles.hint,
                      step.complete && {
                        color: colors.text.primary,
                        fontWeight: "600",
                      },
                    ]}
                  >
                    {step.label}
                  </Text>
                </View>
              ))}
            </View>
          </Panel>
        )}
        <Panel>
          <SectionHeader
            title="Payout details"
            subtitle="Reviewed by WMPC before the first settlement"
          />
          {paymentConfigured && !showPaymentForm ? (
            <View style={{ gap: spacing.md }}>
              <Text style={styles.hint}>
                Settlement details submitted for verification. Full account identifiers are never returned here.
              </Text>
              <Button
                title="Change settlement account"
                variant="secondary"
                onPress={() => {
                  setShowPaymentForm(true);
                  resetPreviousAccount();
                }}
                fullWidth
              />
            </View>
          ) : (
            <View style={{ gap: spacing.md }}>
              <Input
                label="Legal business name"
                value={form.legalBusinessName}
                onChangeText={(value) => setForm({ ...form, legalBusinessName: value })}
              />
              <Input
                label="Bank name"
                value={form.bankName}
                onChangeText={(value) => setForm({ ...form, bankName: value })}
              />
              <Input
                label="Bank code (e.g. 058)"
                value={form.bankCode}
                onChangeText={(value) => setForm({ ...form, bankCode: value.replace(/[^0-9A-Za-z]/g, "") })}
                placeholder="058"
              />
              <OptionChips
                label="Verification provider"
                value={form.gateway}
                onChange={(value) => setForm({ ...form, gateway: value })}
                options={[
                  { value: "PAYSTACK", label: "Paystack" },
                  { value: "FLUTTERWAVE", label: "Flutterwave" },
                ]}
              />
              <Input
                label="New 10-digit account number"
                value={form.bankAccountIdentifier}
                onChangeText={(value) =>
                  setForm({ ...form, bankAccountIdentifier: value.replace(/[^0-9]/g, "") })
                }
                keyboardType="number-pad"
                secureTextEntry
                autoComplete="off"
                autoCapitalize="none"
              />
              <Input
                label="Account holder"
                value={form.accountHolderName}
                onChangeText={(value) => setForm({ ...form, accountHolderName: value })}
              />
              <PreviousPayoutAccountVerification
                accountType="VENDOR"
                onVerified={setPreviousAccountGrant}
                onContextChange={setPreviousVerificationRequired}
                resetKey={previousAccountResetKey}
                disabled={busy}
              />
              {error ? <Text style={styles.error}>{error}</Text> : null}
              <Button
                title="Submit settlement details for review"
                onPress={() => void save()}
                loading={busy}
                disabled={previousVerificationRequired === null || (previousVerificationRequired === true && !previousAccountGrant)}
                fullWidth
              />
              {paymentConfigured ? (
                <Button
                  title="Cancel account change"
                  variant="ghost"
                  onPress={() => {
                    setShowPaymentForm(false);
                    resetPreviousAccount();
                  }}
                  fullWidth
                />
              ) : null}
            </View>
          )}
        </Panel>
        <Text style={styles.hint}>
          Onboarding completes automatically when the required profile, store, settlement and product steps are verified.
        </Text>
      </ScrollView>
    </Screen>
  );
}

export function VendorKitchenScreen({ navigation }: KitchenProps) {
  const toast = useToast();
  const { sections, menuOpen, setMenuOpen } = useVendorChrome(
    navigation as never,
    "kitchen",
  );
  const { data, loading, error, reload, refreshing, refresh } = useAsync(
    getKitchenQueue,
    [],
  );

  return (
    <Screen edges={false}>
      <WorkspaceHeader
        title="Kitchen queue"
        subtitle={`${data?.length ?? 0} active order(s)`}
        sections={sections}
        onOpenMenu={() => setMenuOpen(true)}
      />
      <SectionSwitcher
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        sections={sections}
        title="Vendor sections"
      />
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
            gap: spacing.sm,
            paddingBottom: 60,
          }}
          refreshing={refreshing}
          onRefresh={refresh}
          renderItem={({ item }) => (
            <Panel>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: spacing.sm,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.orderNumber}>
                    {item.order_number ?? `Order ${item.id}`}
                  </Text>
                  <Text style={styles.hint}>
                    {item.customer
                      ? `${item.customer.first_name ?? ""} ${item.customer.last_name ?? ""}`.trim()
                      : "Customer"}{" "}
                    · {humanise(item.kitchen_status ?? item.status)}
                  </Text>
                </View>
                <Badge
                  label={humanise(item.kitchen_status ?? item.status)}
                  tone="warning"
                />
              </View>
              <Text style={styles.hint}>
                {item.items
                  ?.map(
                    (line) =>
                      `${line.product_name ?? line.name ?? "Item"} ×${line.quantity}`,
                  )
                  .join(", ") ?? "Items on order"}
              </Text>
              <Button
                title="Advance kitchen status"
                size="sm"
                variant="secondary"
                style={{ alignSelf: "flex-start", marginTop: spacing.sm }}
                onPress={async () => {
                  try {
                    await advanceKitchenOrder(item.id);
                    toast.success("Kitchen status advanced");
                    reload();
                  } catch (err) {
                    toast.error(
                      apiErrorMessage(err, "Could not advance the order"),
                    );
                  }
                }}
              />
            </Panel>
          )}
          ListEmptyComponent={
            <EmptyState
              icon="restaurant-outline"
              title="Kitchen is clear"
              message="Food orders appear here for acceptance, preparation and hand-off. Update the kitchen status as you go."
            />
          }
        />
      )}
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
      <Text style={styles.hint}>{label}</Text>
      <Text
        style={[
          styles.summaryValue,
          strong && { ...typography.subtitle, color: colors.text.primary },
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    padding: spacing.md,
  },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
  },
  chipActive: {
    backgroundColor: colors.chrome[900],
    borderColor: colors.chrome[900],
  },
  chipText: {
    ...typography.small,
    color: colors.text.secondary,
    fontWeight: "600",
  },
  chipTextActive: { color: "#fff" },
  hint: { ...typography.small, color: colors.text.muted, lineHeight: 16 },
  orderNumber: {
    ...typography.body,
    fontWeight: "800",
    color: colors.text.primary,
    flexShrink: 1,
  },
  orderTotal: {
    ...typography.body,
    fontWeight: "800",
    color: colors.primary[800],
  },
  statGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    justifyContent: "space-between",
  },
  barRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  barLabel: { ...typography.small, color: colors.text.muted, width: 54 },
  barTrack: {
    flex: 1,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.silver[100],
    overflow: "hidden",
  },
  barFill: { height: 8, borderRadius: 4, backgroundColor: colors.primary[500] },
  barValue: {
    ...typography.small,
    color: colors.text.secondary,
    width: 74,
    textAlign: "right",
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: 5,
  },
  topName: { ...typography.caption, color: colors.text.primary, flex: 1 },
  topValue: {
    ...typography.caption,
    color: colors.primary[800],
    fontWeight: "800",
  },
  error: {
    ...typography.caption,
    color: colors.danger[700],
    backgroundColor: colors.danger[50],
    padding: spacing.sm,
    borderRadius: radius.sm,
  },
  stepRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 3,
  },
  summaryValue: {
    ...typography.body,
    color: colors.text.primary,
    fontWeight: "600",
  },
});
