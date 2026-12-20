import React, { useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { ScrollViewInstance } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  AppHeader,
  Screen,
  Panel,
  ListRow,
  Badge,
  SectionHeader,
} from "../../components/ui/Layout";
import { Button } from "../../components/ui/Button";
import { BottomSheet } from "../../components/ui/Sheet";
import { EmptyState } from "../../components/ui/EmptyState";
import { ScreenFooter } from "../../components/footer/ScreenFooter";
import { useAppDispatch, useAppSelector } from "../../store";
import { logout } from "../../store/authSlice";
import { setCurrency } from "../../store/prefsSlice";
import { roleLabel } from "../../services/auth.service";
import { DISPLAY_CURRENCIES, findCurrency } from "../../theme/format";
import { colors, radius, spacing, typography } from "../../theme/tokens";
import type { RootStackParamList } from "../../navigation/types";

type Props = NativeStackScreenProps<RootStackParamList, "Account">;

export function AccountScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const dispatch = useAppDispatch();
  const user = useAppSelector((s) => s.auth.user);
  const currency = useAppSelector((s) => s.prefs.currency);
  const [currencyOpen, setCurrencyOpen] = useState(false);

  const isVendor = user?.roleName === "VENDOR";
  const isDelivery = user?.roleName === "DELIVERY";
  const isStaff =
    user && ["ADMIN", "SUPER_ADMIN", "CONTROL_ADMIN"].includes(user.roleName);

  if (!user) {
    return (
      <Screen edges={false}>
        <AppHeader title="Account" />
        <EmptyState
          icon="person-circle-outline"
          title="You’re browsing as a guest"
          message="Sign in to see orders, wallet, wishlist, saved addresses and your dashboards."
          actionLabel="Sign in"
          onAction={() => navigation.navigate("Auth")}
          secondaryLabel="Create an account"
          onSecondary={() => navigation.navigate("Register")}
        />
        <View style={{ padding: spacing.lg, gap: spacing.sm }}>
          <Panel padded={false}>
            <ListRow
              icon="help-buoy-outline"
              title="Help Center"
              onPress={() => navigation.navigate("Help")}
            />
            <ListRow
              icon="information-circle-outline"
              title="About WMPC"
              onPress={() => navigation.navigate("Info", { page: "about" })}
            />
            <ListRow
              icon="chatbubble-ellipses-outline"
              title="Contact support"
              onPress={() => navigation.navigate("SupportTickets")}
              last
            />
          </Panel>
          <Button
            title="Sign in or create account"
            onPress={() => navigation.navigate("Auth")}
            size="lg"
          />
        </View>
      </Screen>
    );
  }

  const initials =
    `${user.firstName?.[0] ?? ""}${user.lastName?.[0] ?? ""}`.toUpperCase() ||
    "W";

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <AppHeader
        title="Account"
        onBack={navigation.canGoBack() ? () => navigation.goBack() : undefined}
      />
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={{
          padding: spacing.lg,
          // The footer closes the screen flush on the icon bar, which owns the
          // safe-area inset; 80px of trailing padding left a white gap.
          paddingBottom: 0,
          gap: spacing.lg,
        }}
      >
        <Panel>
          <View style={styles.profile}>
            <View style={styles.avatar}>
              <Text style={styles.initials}>{initials}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>
                {user.firstName} {user.lastName}
              </Text>
              <Text style={styles.email}>{user.email}</Text>
              <View
                style={{
                  flexDirection: "row",
                  gap: 6,
                  marginTop: 6,
                  flexWrap: "wrap",
                }}
              >
                <Badge label={roleLabel(user.roleName)} tone="primary" />
                <Badge
                  label={user.accountStatus ?? "ACTIVE"}
                  tone={
                    user.accountStatus === "SUSPENDED" ? "danger" : "success"
                  }
                />
              </View>
            </View>
            <Pressable
              onPress={() => navigation.navigate("ProfileEdit")}
              accessibilityRole="button"
              accessibilityLabel="Edit profile"
              style={styles.editButton}
            >
              <Ionicons
                name="create-outline"
                size={17}
                color={colors.primary[700]}
              />
            </Pressable>
          </View>
        </Panel>

        {isVendor || isDelivery || isStaff ? (
          <Panel padded={false}>
            <SectionHeader
              title="Your workspace"
              style={{ padding: spacing.md }}
            />
            {isVendor ? (
              <ListRow
                icon="storefront-outline"
                title="Vendor dashboard"
                subtitle="Products, orders, analytics, settlements"
                onPress={() => navigation.navigate("VendorWorkspace")}
              />
            ) : null}
            {isDelivery ? (
              <ListRow
                icon="bicycle-outline"
                title="Delivery hub"
                subtitle="Jobs, status updates and proof of delivery"
                onPress={() => navigation.navigate("DeliveryWorkspace")}
              />
            ) : null}
            {isStaff ? (
              <ListRow
                icon="shield-checkmark-outline"
                title="Admin workspace"
                subtitle="Users, refunds, support, flags and reports"
                onPress={() => navigation.navigate("AdminWorkspace")}
                last
              />
            ) : null}
          </Panel>
        ) : null}

        <Panel padded={false}>
          <SectionHeader title="Shopping" style={{ padding: spacing.md }} />
          <ListRow
            icon="receipt-outline"
            title="My orders"
            subtitle="Purchase history, tracking and returns"
            onPress={() => navigation.navigate("Orders")}
          />
          <ListRow
            icon="heart-outline"
            title="Wishlist"
            subtitle="Saved products and price drops"
            onPress={() => navigation.navigate("Wishlist")}
          />
          <ListRow
            icon="wallet-outline"
            title="Wallet"
            subtitle="Balance, top-ups and ledger"
            onPress={() => navigation.navigate("Wallet")}
          />
          <ListRow
            icon="location-outline"
            title="Delivery location"
            subtitle="Change your default city and area"
            onPress={() => navigation.navigate("Location")}
          />
          <ListRow
            icon="repeat-outline"
            title="Subscriptions"
            subtitle="Vendor plans and your membership"
            onPress={() => navigation.navigate("Subscriptions")}
            last
          />
        </Panel>

        <Panel padded={false}>
          <SectionHeader
            title="Content & activity"
            style={{ padding: spacing.md }}
          />
          <ListRow
            icon="cloud-download-outline"
            title="Digital library"
            subtitle="Downloads, courses and progress"
            onPress={() => navigation.navigate("Library")}
          />
          <ListRow
            icon="calendar-outline"
            title="Bookings & appointments"
            onPress={() => navigation.navigate("Bookings")}
          />
          <ListRow
            icon="ticket-outline"
            title="Event tickets"
            onPress={() => navigation.navigate("Events")}
          />
          <ListRow
            icon="card-outline"
            title="Installment plans"
            onPress={() => navigation.navigate("Installments")}
          />
          <ListRow
            icon="airplane-outline"
            title="Flights & travel"
            onPress={() => navigation.navigate("Flights")}
          />
          <ListRow
            icon="people-outline"
            title="Community forum"
            onPress={() => navigation.navigate("Forum")}
          />
          <ListRow
            icon="share-social-outline"
            title="Affiliate links"
            onPress={() => navigation.navigate("Affiliate")}
          />
          <ListRow
            icon="notifications-outline"
            title="Notifications"
            onPress={() => navigation.navigate("Notifications")}
          />
          <ListRow
            icon="chatbubble-ellipses-outline"
            title="Messages"
            onPress={() => navigation.navigate("Messages")}
            last
          />
        </Panel>

        <Panel padded={false}>
          <SectionHeader
            title="Preferences & support"
            style={{ padding: spacing.md }}
          />
          <ListRow
            icon="cash-outline"
            title="Display currency"
            value={findCurrency(currency).code}
            subtitle={`${findCurrency(currency).symbol} ${findCurrency(currency).name} · prices convert for display only`}
            onPress={() => setCurrencyOpen(true)}
          />
          <ListRow
            icon="shield-checkmark-outline"
            title="Security & devices"
            subtitle="Password, 2FA and active sessions"
            onPress={() => navigation.navigate("Security")}
          />
          {/* Session 40 — Customer ID, 24-hour Security PIN and payout
              destination protection, with the same statuses as the web app. */}
          <ListRow
            icon="key-outline"
            title="Customer ID, PIN & payouts"
            subtitle="Identity, 24-hour Security PIN and payout protection"
            onPress={() => navigation.navigate("AccountSecurity")}
          />
          <ListRow
            icon="settings-outline"
            title="Settings"
            subtitle="Notifications, privacy and account"
            onPress={() => navigation.navigate("Settings")}
          />
          <ListRow
            icon="help-buoy-outline"
            title="Help Center"
            onPress={() => navigation.navigate("Help")}
          />
          <ListRow
            icon="chatbox-ellipses-outline"
            title="Support tickets"
            onPress={() => navigation.navigate("SupportTickets")}
            last
          />
        </Panel>

        <Panel padded={false}>
          <ListRow
            icon="document-text-outline"
            title="Terms of service"
            onPress={() => navigation.navigate("Info", { page: "terms" })}
          />
          <ListRow
            icon="lock-closed-outline"
            title="Privacy policy"
            onPress={() => navigation.navigate("Info", { page: "privacy" })}
          />
          <ListRow
            icon="information-circle-outline"
            title="About WMPC"
            onPress={() => navigation.navigate("Info", { page: "about" })}
            last
          />
        </Panel>

        <Button
          title="Sign out"
          variant="ghost"
          onPress={async () => {
            await dispatch(logout());
            navigation.navigate("Tabs");
          }}
          icon="log-out-outline"
          fullWidth
        />
        <Text style={styles.version}>
          WMPC mobile · v2.0.0 · Shop. Sell. Succeed.
        </Text>

        <ScreenFooter
          flush
          navigation={navigation}
          onBackToTop={() => scrollRef.current?.scrollTo({ y: 0, animated: true })}
          style={{ marginHorizontal: -spacing.lg, marginTop: spacing.sm }}
        />
      </ScrollView>

      <BottomSheet
        visible={currencyOpen}
        onClose={() => setCurrencyOpen(false)}
        title="Display currency"
      >
        <View
          style={{
            padding: spacing.lg,
            gap: spacing.xs,
            paddingBottom: insets.bottom + spacing.lg,
          }}
        >
          {DISPLAY_CURRENCIES.map((option) => (
            <Pressable
              key={option.code}
              onPress={() => {
                dispatch(setCurrency(option.code));
                setCurrencyOpen(false);
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected: option.code === currency }}
              style={styles.currencyRow}
            >
              <Text style={styles.currencySymbol}>{option.symbol}</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.currencyName}>{option.name}</Text>
                <Text style={styles.currencyCode}>
                  {option.code} · 1 NGN ≈ {(1 / option.rateFromNgn).toFixed(2)}{" "}
                  {option.code}
                </Text>
              </View>
              {option.code === currency ? (
                <Ionicons
                  name="checkmark-circle"
                  size={20}
                  color={colors.primary[600]}
                />
              ) : null}
            </Pressable>
          ))}
          <Text style={styles.currencyNote}>
            Display currency is a client-side conversion. The backend always
            charges every order in NGN.
          </Text>
        </View>
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  profile: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  avatar: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: colors.primary[100],
    alignItems: "center",
    justifyContent: "center",
  },
  initials: { ...typography.title, color: colors.primary[800] },
  name: { ...typography.subtitle, color: colors.text.primary },
  email: { ...typography.caption, color: colors.text.muted },
  editButton: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    backgroundColor: colors.primary[50],
    alignItems: "center",
    justifyContent: "center",
  },
  version: {
    ...typography.small,
    color: colors.text.faint,
    textAlign: "center",
  },
  currencyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
  },
  currencySymbol: {
    ...typography.subtitle,
    color: colors.primary[700],
    width: 34,
  },
  currencyName: {
    ...typography.body,
    fontWeight: "600",
    color: colors.text.primary,
  },
  currencyCode: { ...typography.small, color: colors.text.muted },
  currencyNote: {
    ...typography.small,
    color: colors.text.faint,
    marginTop: spacing.sm,
    lineHeight: 16,
  },
});
