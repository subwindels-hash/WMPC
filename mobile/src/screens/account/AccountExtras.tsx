import React, { useState } from "react";
import {
  FlatList,
  Pressable,
  ScrollView,
  Share,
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
  Divider,
} from "../../components/ui/Layout";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { BottomSheet } from "../../components/ui/Sheet";
import { EmptyState, ErrorState } from "../../components/ui/EmptyState";
import { ListSkeleton } from "../../components/ui/Loading";
import { useAsync } from "../../hooks/useAsync";
import { useToast } from "../../components/feedback/Toast";
import { apiErrorMessage } from "../../api/client";
import {
  cancelAppointment,
  cancelSubscription,
  changeSubscriptionPlan,
  downloadDigitalProduct,
  getDigitalLibrary,
  getMyAffiliateLinks,
  getMySubscription,
  getSubscriptionInvoices,
  getSubscriptionPlans,
  getUpcomingAppointments,
  pauseSubscription,
  rescheduleAppointment,
  resumeSubscription,
  subscribeToPlan,
} from "../../services/account.service";
import {
  getGiftCardInfo,
  getGiftCardPolicy,
  getGiftCardTransactions,
  getMyGiftCards,
  redeemGiftCardCodeToWallet,
  redeemGiftCardToWallet,
} from "../../services/content.service";
import { useAppSelector } from "../../store";
import { formatMoney, formatDate, humanise } from "../../theme/format";
import {
  colors,
  radius,
  shadows,
  spacing,
  typography,
} from "../../theme/tokens";
import type { RootStackParamList } from "../../navigation/types";

type SubProps = NativeStackScreenProps<RootStackParamList, "Subscriptions">;
type LibProps = NativeStackScreenProps<RootStackParamList, "Library">;
type BookProps = NativeStackScreenProps<RootStackParamList, "Bookings">;
type AffProps = NativeStackScreenProps<RootStackParamList, "Affiliate">;
type GiftProps = NativeStackScreenProps<RootStackParamList, "GiftCards">;
type GiftDetailProps = NativeStackScreenProps<
  RootStackParamList,
  "GiftCardDetail"
>;

function AuthGate({
  navigation,
  title,
  message,
}: {
  navigation: { navigate: (screen: "Auth") => void; goBack: () => void };
  title: string;
  message: string;
}) {
  return (
    <>
      <AppHeader title={title} onBack={() => navigation.goBack()} />
      <EmptyState
        icon="lock-closed-outline"
        title="Sign in required"
        message={message}
        actionLabel="Sign in"
        onAction={() => navigation.navigate("Auth")}
      />
    </>
  );
}

export function SubscriptionScreen({ navigation }: SubProps) {
  const toast = useToast();
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const currency = useAppSelector((s) => s.prefs.currency);
  const [busy, setBusy] = useState<string | null>(null);
  const plans = useAsync(getSubscriptionPlans, []);
  const mine = useAsync(getMySubscription, [], { skip: !isAuthenticated });
  const invoices = useAsync(getSubscriptionInvoices, [], {
    skip: !isAuthenticated,
  });

  async function act(key: string, task: () => Promise<void>) {
    setBusy(key);
    try {
      await task();
      toast.success("Subscription updated");
      mine.reload();
      invoices.reload();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not update the subscription"));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Screen edges={false}>
      {!isAuthenticated ? (
        <AuthGate
          navigation={navigation}
          title="Subscriptions"
          message="Subscription plans and invoices are tied to your account."
        />
      ) : (
        <>
          <AppHeader
            title="Subscriptions"
            subtitle="Vendor plans and memberships"
            onBack={() => navigation.goBack()}
          />
          <ScrollView
            contentContainerStyle={{
              padding: spacing.lg,
              gap: spacing.lg,
              paddingBottom: 60,
            }}
          >
            {mine.loading ? (
              <ListSkeleton rows={3} />
            ) : mine.data ? (
              <Panel>
                <SectionHeader title="Your subscription" />
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: spacing.sm,
                  }}
                >
                  <Text style={styles.planName}>
                    {mine.data.plan?.name ?? "Active plan"}
                  </Text>
                  <Badge
                    label={humanise(mine.data.status)}
                    tone={mine.data.status === "ACTIVE" ? "success" : "warning"}
                  />
                </View>
                <Text style={styles.hint}>
                  {mine.data.plan
                    ? formatMoney(mine.data.plan.price, currency)
                    : "—"}{" "}
                  ·{" "}
                  {mine.data.current_period_end
                    ? `renews ${formatDate(mine.data.current_period_end)}`
                    : "no renewal date"}
                </Text>
                <View
                  style={{
                    flexDirection: "row",
                    gap: spacing.sm,
                    marginTop: spacing.md,
                    flexWrap: "wrap",
                  }}
                >
                  <Button
                    title="Pause"
                    size="sm"
                    variant="secondary"
                    loading={busy === "pause"}
                    onPress={() =>
                      act("pause", () => pauseSubscription(mine.data!.id))
                    }
                  />
                  <Button
                    title="Resume"
                    size="sm"
                    variant="secondary"
                    loading={busy === "resume"}
                    onPress={() =>
                      act("resume", () => resumeSubscription(mine.data!.id))
                    }
                  />
                  <Button
                    title="Cancel"
                    size="sm"
                    variant="ghost"
                    loading={busy === "cancel"}
                    onPress={() =>
                      act("cancel", () => cancelSubscription(mine.data!.id))
                    }
                  />
                </View>
              </Panel>
            ) : (
              <Text style={styles.hint}>
                You do not have an active subscription. Choose a plan below.
              </Text>
            )}

            <View>
              <SectionHeader
                title="Available plans"
                subtitle="Billed through the WMPC backend"
              />
              {plans.loading ? (
                <ListSkeleton rows={3} />
              ) : plans.error ? (
                <ErrorState message={plans.error} onRetry={plans.reload} />
              ) : (plans.data ?? []).length === 0 ? (
                <EmptyState
                  icon="repeat-outline"
                  title="No plans published"
                  message="Subscription plans will appear here when WMPC publishes them."
                />
              ) : (
                <View style={{ gap: spacing.sm }}>
                  {(plans.data ?? []).map((plan) => (
                    <Panel key={plan.id}>
                      <View
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: spacing.sm,
                        }}
                      >
                        <Text style={styles.planName}>{plan.name}</Text>
                        {mine.data?.plan_id === plan.id ? (
                          <Badge label="Current" tone="success" />
                        ) : null}
                      </View>
                      <Text style={styles.price}>
                        {formatMoney(plan.price, currency)}
                      </Text>
                      {plan.description ? (
                        <Text style={styles.hint}>{plan.description}</Text>
                      ) : null}
                      {plan.features?.length ? (
                        <View style={{ gap: 3, marginTop: spacing.sm }}>
                          {plan.features.map((feature) => (
                            <View key={feature} style={styles.feature}>
                              <Ionicons
                                name="checkmark"
                                size={13}
                                color={colors.success[700]}
                              />
                              <Text style={styles.featureText}>{feature}</Text>
                            </View>
                          ))}
                        </View>
                      ) : null}
                      <Button
                        title={mine.data ? "Switch to this plan" : "Subscribe"}
                        variant="secondary"
                        onPress={() =>
                          act(`plan-${plan.id}`, async () => {
                            if (mine.data)
                              await changeSubscriptionPlan(
                                mine.data.id,
                                plan.id,
                              );
                            else await subscribeToPlan(plan.id, "WALLET");
                          })
                        }
                        loading={busy === `plan-${plan.id}`}
                        style={{ marginTop: spacing.md }}
                      />
                    </Panel>
                  ))}
                </View>
              )}
            </View>

            {invoices.data?.length ? (
              <Panel padded={false}>
                <SectionHeader
                  title="Invoices"
                  style={{ padding: spacing.md }}
                />
                {invoices.data.map((invoice, index) => (
                  <ListRow
                    key={String(invoice.id ?? index)}
                    icon="document-text-outline"
                    title={String(
                      invoice.number ??
                        invoice.reference ??
                        `Invoice ${index + 1}`,
                    )}
                    subtitle={String(invoice.status ?? "")}
                    value={
                      invoice.amount !== undefined
                        ? formatMoney(Number(invoice.amount), currency)
                        : undefined
                    }
                    last={index === invoices.data!.length - 1}
                  />
                ))}
              </Panel>
            ) : null}
          </ScrollView>
        </>
      )}
    </Screen>
  );
}

export function LibraryScreen({ navigation }: LibProps) {
  const toast = useToast();
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const [busy, setBusy] = useState<number | null>(null);
  const { data, loading, error, reload, refreshing, refresh } = useAsync(
    getDigitalLibrary,
    [],
    {
      skip: !isAuthenticated,
    },
  );

  async function download(id: number) {
    setBusy(id);
    try {
      const result = await downloadDigitalProduct(id);
      const url = (result as any)?.downloadUrl ?? (result as any)?.url;
      if (typeof url === "string") {
        await Share.share({ message: url });
      } else {
        toast.success("Download link issued — check your email or Downloads");
      }
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not issue the download"));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Screen edges={false}>
      {!isAuthenticated ? (
        <AuthGate
          navigation={navigation}
          title="Digital library"
          message="Purchases and licences are tied to your account."
        />
      ) : (
        <>
          <AppHeader
            title="Digital library"
            subtitle="Downloads and licences"
            onBack={() => navigation.goBack()}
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
                <Panel padded={false}>
                  <View style={{ padding: spacing.md, gap: 3 }}>
                    <Text style={styles.planName}>
                      {item.title ?? item.product?.name ?? "Digital product"}
                    </Text>
                    <Text style={styles.hint}>
                      {item.access_type
                        ? humanise(item.access_type)
                        : "Licensed access"}
                      {item.downloaded_at
                        ? ` · downloaded ${formatDate(item.downloaded_at)}`
                        : ""}
                    </Text>
                    {item.license_key ? (
                      <Text style={styles.license}>
                        Licence {item.license_key}
                      </Text>
                    ) : null}
                    {item.product_id ? (
                      <Button
                        title="Download"
                        size="sm"
                        variant="secondary"
                        onPress={() => download(item.product_id!)}
                        loading={busy === item.product_id}
                        style={{
                          alignSelf: "flex-start",
                          marginTop: spacing.sm,
                        }}
                        icon="cloud-download-outline"
                      />
                    ) : null}
                  </View>
                </Panel>
              )}
              ListEmptyComponent={
                <EmptyState
                  icon="cloud-download-outline"
                  title="Nothing in your library"
                  message="Digital products, courses and downloads you buy appear here with their licence details."
                  actionLabel="Browse digital products"
                  onAction={() =>
                    navigation.navigate("ProductList", {
                      productType: "DIGITAL",
                      title: "Digital products",
                    })
                  }
                />
              }
            />
          )}
        </>
      )}
    </Screen>
  );
}

export function BookingsScreen({ navigation }: BookProps) {
  const toast = useToast();
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const [target, setTarget] = useState<{ id: number; name: string } | null>(
    null,
  );
  const [when, setWhen] = useState("");
  const [busy, setBusy] = useState(false);
  const { data, loading, error, reload, refreshing, refresh } = useAsync(
    getUpcomingAppointments,
    [],
    {
      skip: !isAuthenticated,
    },
  );

  async function submit() {
    if (!target) return;
    const date = new Date(when);
    if (Number.isNaN(date.getTime())) {
      toast.error("Enter a valid date and time (YYYY-MM-DD HH:mm)");
      return;
    }
    setBusy(true);
    try {
      await rescheduleAppointment(target.id, date.toISOString());
      toast.success("Appointment rescheduled");
      setTarget(null);
      setWhen("");
      reload();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not reschedule"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen edges={false}>
      {!isAuthenticated ? (
        <AuthGate
          navigation={navigation}
          title="Bookings"
          message="Service appointments are tied to your account."
        />
      ) : (
        <>
          <AppHeader
            title="Bookings"
            subtitle="Upcoming service appointments"
            onBack={() => navigation.goBack()}
          />
          {loading ? (
            <ListSkeleton rows={4} />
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
                      <Text style={styles.planName}>
                        {item.service_name ??
                          item.product?.name ??
                          "Appointment"}
                      </Text>
                      <Text style={styles.hint}>
                        {new Date(item.scheduled_at).toLocaleString(undefined, {
                          dateStyle: "full",
                          timeStyle: "short",
                        })}
                        {item.vendor?.vendor_profile?.business_name
                          ? ` · ${item.vendor.vendor_profile.business_name}`
                          : ""}
                      </Text>
                    </View>
                    <Badge
                      label={humanise(item.status)}
                      tone={item.status === "CONFIRMED" ? "success" : "warning"}
                    />
                  </View>
                  <View
                    style={{
                      flexDirection: "row",
                      gap: spacing.sm,
                      marginTop: spacing.md,
                    }}
                  >
                    <Button
                      title="Reschedule"
                      size="sm"
                      variant="secondary"
                      onPress={() => {
                        setTarget({
                          id: item.id,
                          name:
                            item.service_name ??
                            item.product?.name ??
                            "Appointment",
                        });
                        setWhen(
                          new Date(item.scheduled_at)
                            .toISOString()
                            .slice(0, 16)
                            .replace("T", " "),
                        );
                      }}
                    />
                    <Button
                      title="Cancel"
                      size="sm"
                      variant="ghost"
                      onPress={async () => {
                        try {
                          await cancelAppointment(
                            item.id,
                            "Cancelled in the WMPC mobile app",
                          );
                          toast.success("Appointment cancelled");
                          reload();
                        } catch (err) {
                          toast.error(apiErrorMessage(err, "Could not cancel"));
                        }
                      }}
                    />
                  </View>
                </Panel>
              )}
              ListEmptyComponent={
                <EmptyState
                  icon="calendar-outline"
                  title="No upcoming bookings"
                  message="Book a service, consultation or fitting from a vendor's product page and it will appear here."
                  actionLabel="Browse services"
                  onAction={() =>
                    navigation.navigate("ProductList", {
                      productType: "SERVICE",
                      title: "Services",
                    })
                  }
                />
              }
            />
          )}
          <BottomSheet
            visible={target !== null}
            onClose={() => setTarget(null)}
            title={`Reschedule ${target?.name ?? ""}`}
          >
            <View
              style={{
                padding: spacing.lg,
                gap: spacing.md,
                paddingBottom: spacing.xxl,
              }}
            >
              <Input
                label="New date and time"
                value={when}
                onChangeText={setWhen}
                placeholder="YYYY-MM-DD HH:mm"
              />
              <Button
                title="Confirm reschedule"
                onPress={submit}
                loading={busy}
                fullWidth
              />
            </View>
          </BottomSheet>
        </>
      )}
    </Screen>
  );
}

export function AffiliateScreen({ navigation }: AffProps) {
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const links = useAsync(getMyAffiliateLinks, [], { skip: !isAuthenticated });
  const currency = useAppSelector((s) => s.prefs.currency);

  return (
    <Screen edges={false}>
      {!isAuthenticated ? (
        <AuthGate
          navigation={navigation}
          title="Affiliate"
          message="Affiliate links and earnings are tied to your account."
        />
      ) : (
        <>
          <AppHeader
            title="Affiliate"
            subtitle="Share products and earn"
            onBack={() => navigation.goBack()}
          />
          {links.loading ? (
            <ListSkeleton rows={4} />
          ) : links.error ? (
            <ErrorState message={links.error} onRetry={links.reload} />
          ) : (
            <FlatList
              data={links.data ?? []}
              keyExtractor={(item) => String(item.id)}
              contentContainerStyle={{
                padding: spacing.lg,
                gap: spacing.sm,
                paddingBottom: 60,
              }}
              renderItem={({ item }) => (
                <Panel>
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: spacing.sm,
                    }}
                  >
                    <Text style={styles.planName}>#{item.code}</Text>
                    <Badge
                      label={`${item.clicks ?? 0} clicks`}
                      tone="neutral"
                    />
                  </View>
                  <Text style={styles.hint}>
                    {item.conversions ?? 0} conversions · earned{" "}
                    {formatMoney(item.earnings ?? 0, currency)}
                  </Text>
                  {item.url ? (
                    <Text style={styles.link} numberOfLines={1}>
                      {item.url}
                    </Text>
                  ) : null}
                  <Button
                    title="Share link"
                    size="sm"
                    variant="secondary"
                    onPress={() =>
                      void Share.share({
                        message:
                          item.url ??
                          `Shop on WMPC with my affiliate code ${item.code}`,
                      })
                    }
                    style={{ alignSelf: "flex-start", marginTop: spacing.sm }}
                    icon="share-social-outline"
                  />
                </Panel>
              )}
              ListEmptyComponent={
                <EmptyState
                  icon="share-social-outline"
                  title="No affiliate links"
                  message="Join an affiliate program to create links for products you want to promote."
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
        </>
      )}
    </Screen>
  );
}

export function GiftCardsScreen({ navigation }: GiftProps) {
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const currency = useAppSelector((s) => s.prefs.currency);
  const toast = useToast();
  const [code, setCode] = useState("");
  const [pin, setPin] = useState("");
  const [redeemBusy, setRedeemBusy] = useState(false);
  const { data, loading, error, reload, refreshing, refresh } = useAsync(
    getMyGiftCards,
    [],
    {
      skip: !isAuthenticated,
    },
  );

  async function redeemCode() {
    const presented = code.trim();
    if (!presented) {
      toast.error("Enter the WMPC Gift Card code");
      return;
    }
    setRedeemBusy(true);
    try {
      const result = await redeemGiftCardCodeToWallet({
        code: presented,
        pin: pin.trim() || undefined,
      });
      const credited = Number(result.wallet_amount ?? result.amount ?? 0);
      toast.success(
        credited > 0
          ? `Redeemed ${formatMoney(credited, result.wallet_currency ?? currency)} to your wallet`
          : "Gift card redeemed to your wallet",
      );
      setCode("");
      setPin("");
      reload();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not redeem this gift card"));
    } finally {
      setRedeemBusy(false);
    }
  }

  return (
    <Screen edges={false}>
      {!isAuthenticated ? (
        <AuthGate
          navigation={navigation}
          title="Gift cards"
          message="Gift card balances are tied to your account."
        />
      ) : (
        <>
          <AppHeader
            title="Gift cards"
            subtitle="Redeem a WMPC Gift Card to your wallet"
            onBack={() => navigation.goBack()}
          />
          {loading ? (
            <ListSkeleton rows={4} />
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
              ListHeaderComponent={
                <Panel>
                  <SectionHeader title="Redeem to wallet" />
                  <Text style={styles.hint}>
                    Enter a WMPC Gift Card code to credit the available balance to this account wallet.
                  </Text>
                  <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>
                    <Input
                      label="Gift card code"
                      value={code}
                      onChangeText={(value) => setCode(value.toUpperCase())}
                      autoCapitalize="characters"
                      autoCorrect={false}
                      placeholder="WMPC-XXXX-XXXX-XXXX"
                    />
                    <Input
                      label="PIN (if required)"
                      value={pin}
                      onChangeText={(value) => setPin(value.replace(/[^0-9]/g, ""))}
                      keyboardType="number-pad"
                      secureTextEntry
                    />
                    <Button
                      title="Redeem to wallet"
                      onPress={() => void redeemCode()}
                      loading={redeemBusy}
                      fullWidth
                    />
                  </View>
                </Panel>
              }
              renderItem={({ item }) => (
                <Pressable
                  onPress={() =>
                    navigation.navigate("GiftCardDetail", { id: item.id })
                  }
                  accessibilityRole="button"
                  accessibilityLabel={`Gift card ${item.code ?? item.id}, balance ${formatMoney(item.balance ?? 0, currency)}`}
                  style={styles.gift}
                >
                  <View style={styles.giftTop}>
                    <Ionicons name="gift" size={22} color="#2b1f06" />
                    <Badge
                      label={item.status ?? "ACTIVE"}
                      tone={item.status === "ACTIVE" ? "success" : "neutral"}
                    />
                  </View>
                  <Text style={styles.giftBalance}>
                    {formatMoney(item.balance ?? 0, currency)}
                  </Text>
                  <Text style={styles.giftCode}>
                    {item.code ?? "Code hidden"}
                  </Text>
                  <Text style={styles.giftMeta}>
                    {item.expires_at
                      ? `Expires ${formatDate(item.expires_at)}`
                      : "No expiry date"}
                  </Text>
                </Pressable>
              )}
              ListEmptyComponent={
                <EmptyState
                  icon="gift-outline"
                  title="No gift cards yet"
                  message="Gift cards issued to your account appear here with their live balance from the WMPC backend."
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
        </>
      )}
    </Screen>
  );
}

export function GiftCardDetailScreen({ navigation, route }: GiftDetailProps) {
  const { id } = route.params;
  const toast = useToast();
  const currency = useAppSelector((s) => s.prefs.currency);
  const [busy, setBusy] = useState(false);
  const [pin, setPin] = useState("");
  const info = useAsync(() => getGiftCardInfo(id), [id]);
  const transactions = useAsync(() => getGiftCardTransactions(id), [id]);
  const policy = useAsync(getGiftCardPolicy, []);

  return (
    <Screen edges={false}>
      <AppHeader title="Gift card" onBack={() => navigation.goBack()} />
      {info.loading ? (
        <ListSkeleton rows={5} />
      ) : info.error ? (
        <ErrorState message={info.error} onRetry={info.reload} />
      ) : (
        <ScrollView
          contentContainerStyle={{
            padding: spacing.lg,
            gap: spacing.lg,
            paddingBottom: 60,
          }}
        >
          <View style={styles.gift}>
            <View style={styles.giftTop}>
              <Ionicons name="gift" size={22} color="#2b1f06" />
              <Badge label={info.data?.status ?? "ACTIVE"} tone="success" />
            </View>
            <Text style={styles.giftBalance}>
              {formatMoney(info.data?.balance ?? 0, currency)}
            </Text>
            <Text style={styles.giftCode}>
              {info.data?.code ?? "Code hidden"}
            </Text>
            <Text style={styles.giftMeta}>
              Initial {formatMoney(info.data?.initial_balance ?? 0, currency)}
              {info.data?.expires_at
                ? ` · expires ${formatDate(info.data.expires_at)}`
                : ""}
            </Text>
          </View>
          <Input
            label="PIN (if your card has one)"
            value={pin}
            onChangeText={(value) => setPin(value.replace(/[^0-9]/g, ""))}
            keyboardType="number-pad"
            secureTextEntry
          />
          <Button
            title="Redeem to wallet"
            onPress={async () => {
              setBusy(true);
              try {
                const result = await redeemGiftCardToWallet(id, pin.trim() || undefined);
                const credited = Number(result.wallet_amount ?? result.amount ?? 0);
                toast.success(
                  credited > 0
                    ? `Redeemed ${formatMoney(credited, currency)} to your wallet`
                    : "Gift card redeemed to your wallet",
                );
                setPin("");
                info.reload();
              } catch (err) {
                toast.error(apiErrorMessage(err, "Could not redeem this card"));
              } finally {
                setBusy(false);
              }
            }}
            loading={busy}
            fullWidth
          />
          <Panel padded={false}>
            <SectionHeader
              title="Transactions"
              style={{ padding: spacing.md }}
            />
            {(transactions.data ?? []).length === 0 ? (
              <View style={{ padding: spacing.md }}>
                <Text style={styles.hint}>
                  No transactions on this card yet.
                </Text>
              </View>
            ) : (
              transactions.data!.map((tx, index) => (
                <ListRow
                  key={String(tx.id ?? index)}
                  icon="swap-horizontal-outline"
                  title={String(tx.description ?? tx.type ?? "Transaction")}
                  subtitle={String(tx.created_at ?? "")}
                  value={
                    tx.amount !== undefined
                      ? formatMoney(Number(tx.amount), currency)
                      : undefined
                  }
                  last={index === transactions.data!.length - 1}
                />
              ))
            )}
          </Panel>
          {policy.data ? (
            <Panel>
              <SectionHeader title="Gift card policy" />
              <Text style={styles.hint}>
                {String(
                  policy.data.terms ??
                    policy.data.summary ??
                    "Gift cards are subject to WMPC gift card terms.",
                )}
              </Text>
              {Number(policy.data.expiry_days ?? 0) > 0 ? (
                <Text style={styles.hint}>
                  Cards expire {String(policy.data.expiry_days)} days after
                  issue.
                </Text>
              ) : null}
            </Panel>
          ) : null}
          <Divider />
          <Text style={styles.hint}>
            Balances are read live from the WMPC gift card service.
          </Text>
        </ScrollView>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  planName: {
    ...typography.subtitle,
    color: colors.text.primary,
    flexShrink: 1,
  },
  price: { ...typography.title, color: colors.primary[800] },
  hint: { ...typography.caption, color: colors.text.muted, lineHeight: 18 },
  feature: { flexDirection: "row", alignItems: "center", gap: 6 },
  featureText: { ...typography.caption, color: colors.text.secondary, flex: 1 },
  license: { ...typography.small, color: colors.text.faint },
  link: { ...typography.small, color: colors.primary[700] },
  gift: {
    borderRadius: radius.lg,
    backgroundColor: "#f7e084",
    borderWidth: 1,
    borderColor: "#d4af37",
    padding: spacing.lg,
    gap: 4,
    ...shadows.card,
  },
  giftTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  giftBalance: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: "800",
    color: "#2b1f06",
  },
  giftCode: {
    ...typography.body,
    fontWeight: "800",
    letterSpacing: 2,
    color: "#3b2a05",
  },
  giftMeta: { ...typography.small, color: "#5a4207" },
});
