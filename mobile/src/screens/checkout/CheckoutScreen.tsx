import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { ScrollViewInstance } from "react-native";
import * as WebBrowser from "expo-web-browser";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  AppHeader,
  Screen,
  Panel,
  SectionHeader,
  Badge,
  ListRow,
} from "../../components/ui/Layout";
import { Button } from "../../components/ui/Button";
import {
  Input,
  TextArea,
  OptionChips,
  SwitchRow,
} from "../../components/ui/Input";
import { EmptyState } from "../../components/ui/EmptyState";
import { ScreenFooter } from "../../components/footer/ScreenFooter";
import { useToast } from "../../components/feedback/Toast";
import { apiErrorMessage } from "../../api/client";
import { useAppDispatch, useAppSelector } from "../../store";
import { clearCart } from "../../store/cartSlice";
import {
  getProfile,
  getWallet,
  initializeTopUp,
  verifyPayment,
} from "../../services/account.service";
import {
  groupCartByVendor,
  initializeOrderPayment,
  placeOrders,
  validateCoupon,
  type PaymentMethod,
  type ShippingAddress,
} from "../../services/orders.service";
import { loadCheckoutAddress, saveCheckoutAddress } from "../../api/storage";
import { formatMoney } from "../../theme/format";
import { colors, radius, spacing, typography } from "../../theme/tokens";
import type { RootStackParamList } from "../../navigation/types";
import useDetectedCountry from "../../hooks/useDetectedCountry";
import { countryName } from "../../lib/countryDetection";

type Props = NativeStackScreenProps<RootStackParamList, "Checkout">;

const COUNTRIES = [
  "Nigeria",
  "Ghana",
  "Kenya",
  "South Africa",
  "United Kingdom",
  "United States",
  "Canada",
  "United Arab Emirates",
];
const NG_STATES = [
  "Abia",
  "Adamawa",
  "Akwa Ibom",
  "Anambra",
  "Bauchi",
  "Bayelsa",
  "Benue",
  "Borno",
  "Cross River",
  "Delta",
  "Ebonyi",
  "Edo",
  "Ekiti",
  "Enugu",
  "FCT",
  "Gombe",
  "Imo",
  "Jigawa",
  "Kaduna",
  "Kano",
  "Katsina",
  "Kebbi",
  "Kogi",
  "Kwara",
  "Lagos",
  "Nasarawa",
  "Niger",
  "Ogun",
  "Ondo",
  "Osun",
  "Oyo",
  "Plateau",
  "Rivers",
  "Sokoto",
  "Taraba",
  "Yobe",
  "Zamfara",
];

const GATEWAYS: {
  value: PaymentMethod;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  hint: string;
}[] = [
  {
    value: "WALLET",
    label: "WMPC Wallet",
    icon: "wallet-outline",
    hint: "Instant, paid from your backend wallet balance",
  },
  {
    value: "PAYSTACK",
    label: "Paystack",
    icon: "card-outline",
    hint: "Card, bank transfer or USSD via Paystack",
  },
  {
    value: "FLUTTERWAVE",
    label: "Flutterwave",
    icon: "card-outline",
    hint: "Card and bank payment via Flutterwave",
  },
  {
    value: "GIFT_CARD",
    label: "Gift card",
    icon: "gift-outline",
    hint: "Redeem an active WMPC gift card",
  },
];

export function CheckoutScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const dispatch = useAppDispatch();
  const toast = useToast();
  const items = useAppSelector((s) => s.cart.items);
  const user = useAppSelector((s) => s.auth.user);
  const currency = useAppSelector((s) => s.prefs.currency);
  const location = useAppSelector((s) => s.location.location);
  const detectedCode = useDetectedCountry();
  const detectedName = detectedCode ? countryName(detectedCode) : "";

  const groups = useMemo(() => groupCartByVendor(items), [items]);
  const subtotal = useMemo(
    () => items.reduce((sum, item) => sum + item.price * item.quantity, 0),
    [items],
  );

  const [address, setAddress] = useState<ShippingAddress>({
    fullName: `${user?.firstName ?? ""} ${user?.lastName ?? ""}`.trim(),
    address: "",
    city: location.city ?? "",
    state: location.state ?? "",
    country: location.country ?? "",
    phone: "",
  });
  const [notes, setNotes] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("WALLET");
  const [coupon, setCoupon] = useState("");
  const [couponState, setCouponState] = useState<{
    ok: boolean;
    discount: number;
    message?: string;
  } | null>(null);
  const [giftCardCode, setGiftCardCode] = useState("");
  const [walletBalance, setWalletBalance] = useState<number | null>(null);
  const [saveAddress, setSaveAddress] = useState(true);
  const [placing, setPlacing] = useState(false);
  // Synchronous re-entry latch: two taps in the same frame cannot create two
  // orders before the loading state re-render disables the button.
  const placingRef = useRef(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingOrder, setPendingOrder] = useState<{
    id: number;
    orderNumber: string;
    reference?: string;
  } | null>(null);
  const [verifying, setVerifying] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [profile, wallet, saved] = await Promise.all([
          getProfile().catch(() => null),
          getWallet().catch(() => null),
          loadCheckoutAddress(user?.id),
        ]);
        if (!active) return;
        if (wallet) setWalletBalance(Number(wallet.balance ?? 0));
        setAddress((current) => ({
          fullName:
            current.fullName ||
            (profile
              ? `${profile.firstName ?? ""} ${profile.lastName ?? ""}`.trim()
              : ""),
          address: saved?.address ?? current.address,
          city: saved?.city ?? current.city,
          state: saved?.state ?? current.state,
          country: saved?.country ?? current.country,
          phone: saved?.phone ?? profile?.phone ?? current.phone,
        }));
      } catch {
        // Non-blocking: the address form is still usable.
      }
    })();
    return () => {
      active = false;
    };
  }, [user?.id]);

  useEffect(() => {
    if (!location.country && detectedName) {
      setAddress((current) => current.country
        ? current
        : { ...current, country: detectedName });
    }
  }, [detectedName, location.country]);

  const discount = couponState?.ok ? couponState.discount : 0;
  const total = Math.max(0, subtotal - discount);
  const walletShortfall = walletBalance !== null && total > walletBalance;

  function set<K extends keyof ShippingAddress>(
    key: K,
    value: ShippingAddress[K],
  ) {
    setAddress((current) => ({ ...current, [key]: value }));
  }

  function validateAddress(): string | null {
    if (!address.fullName.trim()) return "Enter the recipient’s full name";
    if (address.phone.trim().length < 7)
      return "Enter a reachable phone number";
    if (!address.address.trim()) return "Enter the delivery street address";
    if (!address.city.trim()) return "Enter the delivery city";
    if (!address.state.trim()) return "Select or enter the delivery state";
    if (!address.country.trim()) return "Select the delivery country";
    return null;
  }

  async function applyCoupon() {
    if (!coupon.trim()) return;
    setCouponState(null);
    const result = await validateCoupon(coupon, subtotal);
    setCouponState({
      ok: result.ok,
      discount: result.discountAmount,
      message: result.reason,
    });
    if (result.ok)
      toast.success(
        `Coupon applied — ${formatMoney(result.discountAmount, currency)} off`,
      );
    else toast.error(result.reason ?? "Coupon not valid");
  }

  async function placeOrder() {
    if (placingRef.current) return;
    setError(null);
    const invalid = validateAddress();
    if (invalid) {
      setError(invalid);
      return;
    }
    if (!items.length) return;
    if (paymentMethod === "WALLET" && walletShortfall) {
      setError(
        `Your wallet balance (${formatMoney(walletBalance ?? 0, currency)}) is below this order total. Top up or choose another payment method.`,
      );
      return;
    }
    if (paymentMethod === "GIFT_CARD" && !giftCardCode.trim()) {
      setError("Enter the gift card code");
      return;
    }
    placingRef.current = true;
    setPlacing(true);
    try {
      if (saveAddress) await saveCheckoutAddress(address, user?.id);
      const result = await placeOrders({
        groups,
        paymentMethod,
        shipping: address,
        couponCode: couponState?.ok ? coupon : undefined,
        giftCardCode: paymentMethod === "GIFT_CARD" ? giftCardCode : undefined,
        notes: notes.trim() || undefined,
        onProgress: (done, totalGroups) =>
          setProgress(
            `Creating order ${done} of ${totalGroups} with ${groups[done - 1]?.vendorName ?? "vendor"}…`,
          ),
      });
      dispatch(clearCart());
      const first = result.orders[0];
      if (!first)
        throw new Error(
          "The order was created but no order was returned. Check your order history.",
        );

      if (paymentMethod === "WALLET" || paymentMethod === "GIFT_CARD") {
        navigation.replace("OrderDetail", { id: first.id });
        return;
      }

      await startGatewayPayment(result.orders, paymentMethod);
    } catch (err) {
      setError(apiErrorMessage(err, "Checkout could not be completed"));
    } finally {
      placingRef.current = false;
      setPlacing(false);
      setProgress(null);
    }
  }

  async function startGatewayPayment(
    orders: { id: number; order_number?: string }[],
    gateway: PaymentMethod,
  ) {
    for (const order of orders) {
      const init = await initializeOrderPayment(order.id, gateway);
      if (!init?.authorizationUrl) {
        toast.info("Order created. Open the order to complete payment.");
        navigation.replace("OrderDetail", { id: order.id });
        return;
      }
      setPendingOrder({
        id: order.id,
        orderNumber: order.order_number ?? String(order.id),
        reference: init.reference,
      });
      await WebBrowser.openBrowserAsync(init.authorizationUrl);
    }
  }

  async function checkPayment() {
    if (!pendingOrder?.reference) {
      navigation.replace("OrderDetail", { id: pendingOrder?.id ?? 0 });
      return;
    }
    setVerifying(true);
    try {
      const result = await verifyPayment(pendingOrder.reference, paymentMethod);
      const status = String(
        (result as any)?.status ??
          (result as any)?.paymentStatus ??
          (result as any)?.transaction?.status ??
          "",
      ).toLowerCase();
      if (
        ["success", "successful", "completed", "paid", "verified"].includes(
          status,
        )
      ) {
        toast.success("Payment confirmed");
        navigation.replace("OrderDetail", { id: pendingOrder.id });
      } else {
        toast.info(
          `Payment not confirmed yet (${status || "pending"}). If you were charged, it will reconcile automatically.`,
        );
      }
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not verify the payment yet"));
    } finally {
      setVerifying(false);
    }
  }

  // Re-check payment when the shopper returns from the gateway browser.
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active" && pendingOrder?.reference && !verifying) {
        void checkPayment();
      }
    });
    return () => subscription.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingOrder?.reference]);

  if (!items.length && !pendingOrder) {
    return (
      <Screen edges={false}>
        <AppHeader title="Checkout" onBack={() => navigation.goBack()} />
        <EmptyState
          icon="cart-outline"
          title="Nothing to check out"
          message="Your cart is empty. Add products before placing an order."
          actionLabel="Start shopping"
          onAction={() =>
            navigation.navigate("ProductList", { title: "Shop all products" })
          }
        />
      </Screen>
    );
  }

  if (pendingOrder) {
    return (
      <Screen edges={false}>
        <AppHeader
          title="Confirm payment"
          onBack={() =>
            navigation.replace("OrderDetail", { id: pendingOrder.id })
          }
        />
        <ScrollView
          contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg }}
        >
          <Panel>
            <View
              style={{
                alignItems: "center",
                gap: spacing.sm,
                paddingVertical: spacing.md,
              }}
            >
              <ActivityIndicator size="large" color={colors.primary[600]} />
              <Text style={styles.pendingTitle}>
                Awaiting payment confirmation
              </Text>
              <Text style={styles.pendingBody}>
                Order {pendingOrder.orderNumber} was created. Complete the
                payment in the gateway window, then return here. WMPC verifies
                every payment on the server before marking an order paid.
              </Text>
              {pendingOrder.reference ? (
                <Badge label={`Ref ${pendingOrder.reference}`} tone="neutral" />
              ) : null}
            </View>
          </Panel>
          <Button
            title="I’ve paid — verify now"
            onPress={checkPayment}
            loading={verifying}
            size="lg"
          />
          <Button
            title="View order while pending"
            variant="secondary"
            onPress={() =>
              navigation.replace("OrderDetail", { id: pendingOrder.id })
            }
          />
        </ScrollView>
      </Screen>
    );
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Screen edges={false}>
        <AppHeader
          title="Checkout"
          subtitle={`${groups.length} vendor order${groups.length === 1 ? "" : "s"}`}
          onBack={() => navigation.goBack()}
        />
        <ScrollView
          ref={scrollRef}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            padding: spacing.lg,
            paddingBottom: 160,
            gap: spacing.lg,
          }}
        >
          <Panel>
            <SectionHeader
              title="Delivery address"
              subtitle="Used for every vendor in this checkout"
            />
            <View style={{ gap: spacing.md }}>
              <Input
                label="Full name"
                value={address.fullName}
                onChangeText={(v) => set("fullName", v)}
                autoComplete="name"
                required
              />
              <Input
                label="Phone number"
                value={address.phone}
                onChangeText={(v) => set("phone", v)}
                keyboardType="phone-pad"
                autoComplete="tel"
                icon="call-outline"
                required
              />
              <Input
                label="Street address"
                value={address.address}
                onChangeText={(v) => set("address", v)}
                placeholder="House number, street, area"
                multiline
                required
              />
              <View style={styles.row}>
                <Input
                  label="City"
                  value={address.city}
                  onChangeText={(v) => set("city", v)}
                  containerStyle={{ flex: 1 }}
                  required
                />
                <Input
                  label="State / region"
                  value={address.state}
                  onChangeText={(v) => set("state", v)}
                  containerStyle={{ flex: 1 }}
                  required
                />
              </View>
              <OptionChips
                label="Country"
                value={address.country}
                onChange={(value) => set("country", value)}
                options={countriesFor(address.country).map((country) => ({
                  value: country,
                  label: country,
                }))}
              />
              <Input
                label="Country (or enter another)"
                value={address.country}
                onChangeText={(value) => set("country", value)}
                placeholder="Delivery country"
                required
              />
              {address.country === "Nigeria" ? (
                <OptionChips
                  label="Nigeria state"
                  value={
                    NG_STATES.includes(address.state)
                      ? address.state
                      : undefined
                  }
                  onChange={(value) => set("state", value)}
                  options={NG_STATES.map((state) => ({
                    value: state,
                    label: state,
                  }))}
                />
              ) : null}
              <TextArea
                label="Delivery notes (optional)"
                value={notes}
                onChangeText={setNotes}
                placeholder="Landmark, gate code, preferred delivery time"
                minHeight={70}
              />
              <SwitchRow
                label="Save this address"
                description="Pre-fills your next mobile checkout"
                value={saveAddress}
                onChange={setSaveAddress}
              />
            </View>
          </Panel>

          <Panel>
            <SectionHeader
              title="Payment method"
              subtitle="Charged in NGN by the WMPC backend"
            />
            <View style={{ gap: spacing.sm }}>
              {GATEWAYS.map((gateway) => {
                const selected = paymentMethod === gateway.value;
                const disabled = gateway.value === "WALLET" && walletShortfall;
                return (
                  <Pressable
                    key={gateway.value}
                    onPress={() => {
                      setPaymentMethod(gateway.value);
                      setError(null);
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ selected, disabled }}
                    accessibilityLabel={`${gateway.label}. ${gateway.hint}`}
                    style={[styles.gateway, selected && styles.gatewayActive]}
                  >
                    <View
                      style={[
                        styles.gatewayIcon,
                        selected && { backgroundColor: colors.primary[600] },
                      ]}
                    >
                      <Ionicons
                        name={gateway.icon}
                        size={17}
                        color={selected ? "#fff" : colors.primary[700]}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <View
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 6,
                        }}
                      >
                        <Text style={styles.gatewayLabel}>{gateway.label}</Text>
                        {gateway.value === "WALLET" ? (
                          <Badge
                            label={
                              walletBalance === null
                                ? "Loading balance"
                                : `${formatMoney(walletBalance, currency)} available`
                            }
                            tone={walletShortfall ? "danger" : "success"}
                          />
                        ) : null}
                      </View>
                      <Text style={styles.gatewayHint}>{gateway.hint}</Text>
                    </View>
                    <Ionicons
                      name={selected ? "radio-button-on" : "radio-button-off"}
                      size={19}
                      color={selected ? colors.primary[600] : colors.text.faint}
                    />
                  </Pressable>
                );
              })}
            </View>
            {paymentMethod === "GIFT_CARD" ? (
              <View style={{ marginTop: spacing.md }}>
                <Input
                  label="Gift card code"
                  value={giftCardCode}
                  onChangeText={setGiftCardCode}
                  autoCapitalize="characters"
                  icon="gift-outline"
                />
              </View>
            ) : null}
            {paymentMethod === "WALLET" && walletShortfall ? (
              <View style={styles.walletWarning}>
                <Text style={styles.walletWarningText}>
                  Your wallet is{" "}
                  {formatMoney(total - (walletBalance ?? 0), currency)} short
                  for this order.
                </Text>
                <Button
                  title="Top up wallet"
                  size="sm"
                  variant="secondary"
                  onPress={async () => {
                    try {
                      const topUp = await initializeTopUp(
                        Math.max(1000, Math.ceil(total - (walletBalance ?? 0))),
                        "PAYSTACK",
                      );
                      if (topUp.authorizationUrl)
                        await WebBrowser.openBrowserAsync(
                          topUp.authorizationUrl,
                        );
                      if (topUp.reference) {
                        await verifyPayment(topUp.reference, "PAYSTACK");
                        const refreshed = await getWallet();
                        setWalletBalance(Number(refreshed?.balance ?? 0));
                      }
                    } catch (err) {
                      toast.error(
                        apiErrorMessage(
                          err,
                          "Could not start the wallet top-up",
                        ),
                      );
                    }
                  }}
                />
              </View>
            ) : null}
          </Panel>

          <Panel>
            <SectionHeader title="Coupon" />
            <View style={styles.row}>
              <Input
                label="Coupon code"
                value={coupon}
                onChangeText={(value) => {
                  setCoupon(value.toUpperCase());
                  setCouponState(null);
                }}
                autoCapitalize="characters"
                containerStyle={{ flex: 1 }}
                placeholder="WMPC-XXXX"
              />
              <Button
                title="Apply"
                variant="secondary"
                onPress={applyCoupon}
                style={{ alignSelf: "flex-end" }}
              />
            </View>
            {couponState?.ok ? (
              <Text style={styles.couponOk}>
                Coupon applied · {formatMoney(couponState.discount, currency)}{" "}
                off
              </Text>
            ) : null}
            {couponState && !couponState.ok ? (
              <Text style={styles.couponError}>{couponState.message}</Text>
            ) : null}
          </Panel>

          <Panel padded={false}>
            <View style={styles.summaryHead}>
              <Text style={styles.summaryTitle}>Order summary</Text>
              <Badge
                label={`${items.length} line${items.length === 1 ? "" : "s"}`}
                tone="neutral"
              />
            </View>
            <View style={{ padding: spacing.md, gap: spacing.sm }}>
              {groups.map((group) => (
                <View key={group.vendorId} style={styles.vendorLine}>
                  <Text style={styles.vendorLineName} numberOfLines={1}>
                    {group.vendorName} · {group.items.length} item
                    {group.items.length === 1 ? "" : "s"}
                  </Text>
                  <Text style={styles.vendorLineValue}>
                    {formatMoney(group.subtotal, currency)}
                  </Text>
                </View>
              ))}
              <View style={styles.summaryDivider} />
              <Summary
                label="Subtotal"
                value={formatMoney(subtotal, currency)}
              />
              {discount > 0 ? (
                <Summary
                  label="Coupon discount"
                  value={`− ${formatMoney(discount, currency)}`}
                  success
                />
              ) : null}
              <Summary label="Delivery" value="Confirmed by vendor" muted />
              <Summary
                label="Total"
                value={formatMoney(total, currency)}
                strong
              />
            </View>
          </Panel>

          <Panel padded={false}>
            <ListRow
              icon="lock-closed-outline"
              title="Server-verified checkout"
              subtitle="One order per vendor · idempotent order keys"
              chevron={false}
            />
            <ListRow
              icon="shield-checkmark-outline"
              title="Buyer protection"
              subtitle="Report an issue from the order once delivered"
              chevron={false}
              last
            />
          </Panel>

          {error ? <Text style={styles.error}>{error}</Text> : null}
          {progress ? <Text style={styles.progress}>{progress}</Text> : null}

          <ScreenFooter
            navigation={navigation}
            onBackToTop={() => scrollRef.current?.scrollTo({ y: 0, animated: true })}
            style={{ marginHorizontal: -spacing.lg, marginBottom: -spacing.lg }}
          />
        </ScrollView>

        <View
          style={[styles.footer, { paddingBottom: insets.bottom + spacing.sm }]}
        >
          <View>
            <Text style={styles.footerLabel}>Total</Text>
            <Text style={styles.footerTotal}>
              {formatMoney(total, currency)}
            </Text>
          </View>
          <Button
            title={`Pay with ${GATEWAYS.find((gateway) => gateway.value === paymentMethod)?.label ?? "gateway"}`}
            onPress={placeOrder}
            loading={placing}
            size="lg"
            style={{ flex: 1, marginLeft: spacing.lg }}
          />
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}

function countriesFor(selected: string): string[] {
  return COUNTRIES.includes(selected)
    ? COUNTRIES
    : [selected, ...COUNTRIES].filter(Boolean);
}

function Summary({
  label,
  value,
  strong,
  muted,
  success,
}: {
  label: string;
  value: string;
  strong?: boolean;
  muted?: boolean;
  success?: boolean;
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
          success && { color: colors.success[700] },
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: spacing.md, alignItems: "flex-end" },
  gateway: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.md,
    backgroundColor: colors.surface,
  },
  gatewayActive: {
    borderColor: colors.primary[400],
    backgroundColor: colors.primary[50],
  },
  gatewayIcon: {
    width: 34,
    height: 34,
    borderRadius: radius.md,
    backgroundColor: colors.primary[50],
    alignItems: "center",
    justifyContent: "center",
  },
  gatewayLabel: {
    ...typography.body,
    fontWeight: "700",
    color: colors.text.primary,
  },
  gatewayHint: { ...typography.small, color: colors.text.muted, marginTop: 1 },
  walletWarning: {
    marginTop: spacing.md,
    gap: spacing.sm,
    backgroundColor: colors.warning[50],
    borderRadius: radius.md,
    padding: spacing.md,
  },
  walletWarningText: { ...typography.caption, color: colors.warning[800] },
  couponOk: {
    ...typography.caption,
    color: colors.success[700],
    marginTop: spacing.sm,
    fontWeight: "700",
  },
  couponError: {
    ...typography.caption,
    color: colors.danger[600],
    marginTop: spacing.sm,
  },
  summaryHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.silver[50],
  },
  summaryTitle: {
    ...typography.body,
    fontWeight: "700",
    color: colors.text.primary,
  },
  vendorLine: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: spacing.md,
  },
  vendorLineName: {
    ...typography.caption,
    color: colors.text.secondary,
    flex: 1,
  },
  vendorLineValue: {
    ...typography.caption,
    color: colors.text.primary,
    fontWeight: "700",
  },
  summaryDivider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: 4,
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
  summaryMuted: {
    ...typography.caption,
    color: colors.text.muted,
    fontWeight: "600",
  },
  error: {
    ...typography.caption,
    color: colors.danger[700],
    backgroundColor: colors.danger[50],
    borderRadius: radius.sm,
    padding: spacing.md,
  },
  progress: { ...typography.caption, color: colors.primary[800] },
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
  pendingTitle: {
    ...typography.subtitle,
    color: colors.text.primary,
    textAlign: "center",
  },
  pendingBody: {
    ...typography.caption,
    color: colors.text.muted,
    textAlign: "center",
    lineHeight: 18,
  },
});
