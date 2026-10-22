import React, { useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

import {
  AppHeader,
  Screen,
  Panel,
  ListRow,
  Badge,
  SectionHeader,
} from "../../components/ui/Layout";
import { Button } from "../../components/ui/Button";
import { Input, SwitchRow } from "../../components/ui/Input";
import { useToast } from "../../components/feedback/Toast";
import { apiErrorMessage } from "../../api/client";
import { useAppDispatch, useAppSelector } from "../../store";
import { setUser } from "../../store/authSlice";
import {
  changePassword,
  deleteAccountRequest,
  getNotificationPreferences,
  getSecurityDevices,
  getTwoFactorStatus,
  getNewsletterSubscription,
  updateNewsletterSubscription,
  updateNotificationPreferences,
  updateProfile,
} from "../../services/account.service";
import { colors, radius, spacing, typography } from "../../theme/tokens";
import type { RootStackParamList } from "../../navigation/types";

type ProfileProps = NativeStackScreenProps<RootStackParamList, "ProfileEdit">;
type SecurityProps = NativeStackScreenProps<RootStackParamList, "Security">;
type SettingsProps = NativeStackScreenProps<RootStackParamList, "Settings">;

export function ProfileEditScreen({ navigation }: ProfileProps) {
  const dispatch = useAppDispatch();
  const toast = useToast();
  const user = useAppSelector((s) => s.auth.user);
  const [form, setForm] = useState({
    firstName: user?.firstName ?? "",
    lastName: user?.lastName ?? "",
    phone: user?.phone ?? "",
    countryCode: user?.countryCode ?? "NG",
    avatarUrl: user?.avatarUrl ?? "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setError(null);
    if (!form.firstName.trim() || !form.lastName.trim()) {
      setError("First and last name are required");
      return;
    }
    setBusy(true);
    try {
      const updated = await updateProfile({
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        phone: form.phone.trim() || undefined,
        countryCode: form.countryCode.trim().toUpperCase(),
        avatarUrl: form.avatarUrl.trim() || undefined,
      });
      dispatch(setUser(updated));
      toast.success("Profile updated");
      navigation.goBack();
    } catch (err) {
      setError(apiErrorMessage(err, "Could not update your profile"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Screen edges={false}>
        <AppHeader title="Edit profile" onBack={() => navigation.goBack()} />
        <ScrollView
          contentContainerStyle={{
            padding: spacing.lg,
            gap: spacing.lg,
            paddingBottom: 60,
          }}
          keyboardShouldPersistTaps="handled"
        >
          <Panel>
            <SectionHeader
              title="Personal details"
              subtitle="Visible to vendors on your orders"
            />
            <View style={{ gap: spacing.md }}>
              <View style={styles.row}>
                <Input
                  label="First name"
                  value={form.firstName}
                  onChangeText={(v) => setForm({ ...form, firstName: v })}
                  containerStyle={{ flex: 1 }}
                  required
                />
                <Input
                  label="Last name"
                  value={form.lastName}
                  onChangeText={(v) => setForm({ ...form, lastName: v })}
                  containerStyle={{ flex: 1 }}
                  required
                />
              </View>
              <Input
                label="Email"
                value={user?.email ?? ""}
                editable={false}
                hint="Contact support to change the email on your account."
                icon="mail-outline"
              />
              <Input
                label="Phone"
                value={form.phone}
                onChangeText={(v) => setForm({ ...form, phone: v })}
                keyboardType="phone-pad"
                icon="call-outline"
              />
              <Input
                label="Country code"
                value={form.countryCode}
                onChangeText={(v) =>
                  setForm({ ...form, countryCode: v.toUpperCase().slice(0, 2) })
                }
                autoCapitalize="characters"
                maxLength={2}
                hint="Two-letter ISO code, e.g. NG."
              />
              <Input
                label="Avatar image URL"
                value={form.avatarUrl}
                onChangeText={(v) => setForm({ ...form, avatarUrl: v })}
                autoCapitalize="none"
                placeholder="https://…"
                icon="image-outline"
                hint="Use an https URL or a WMPC upload path."
              />
            </View>
          </Panel>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Button
            title="Save changes"
            onPress={save}
            loading={busy}
            size="lg"
            fullWidth
          />
        </ScrollView>
      </Screen>
    </KeyboardAvoidingView>
  );
}

export function SecurityScreen({ navigation }: SecurityProps) {
  const toast = useToast();
  const user = useAppSelector((s) => s.auth.user);
  const [devices, setDevices] = useState<
    Awaited<ReturnType<typeof getSecurityDevices>>
  >([]);
  const [twoFactor, setTwoFactor] = useState<{ enabled?: boolean } | null>(
    null,
  );
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const [deviceList, status] = await Promise.all([
        getSecurityDevices().catch(() => []),
        getTwoFactorStatus().catch(() => null),
      ]);
      if (!active) return;
      setDevices(deviceList);
      setTwoFactor(status);
    })();
    return () => {
      active = false;
    };
  }, []);

  async function updatePassword() {
    setError(null);
    if (newPassword.length < 8)
      return setError("New password must be at least 8 characters");
    if (newPassword !== confirm) return setError("New passwords do not match");
    setBusy(true);
    try {
      await changePassword(currentPassword, newPassword);
      toast.success("Password updated");
      setCurrentPassword("");
      setNewPassword("");
      setConfirm("");
    } catch (err) {
      setError(apiErrorMessage(err, "Could not change your password"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen edges={false}>
      <AppHeader
        title="Security"
        subtitle="Password, 2FA and devices"
        onBack={() => navigation.goBack()}
      />
      <ScrollView
        contentContainerStyle={{
          padding: spacing.lg,
          gap: spacing.lg,
          paddingBottom: 60,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <Panel>
          <SectionHeader title="Two-factor authentication" />
          <View style={styles.statusRow}>
            <Badge
              label={twoFactor?.enabled ? "2FA enabled" : "2FA not enabled"}
              tone={twoFactor?.enabled ? "success" : "warning"}
            />
            <Text style={styles.statusNote}>
              {twoFactor?.enabled
                ? "Sign-in asks for a code from your authenticator app."
                : "Ask WMPC support to enable 2FA for your account. Sign-in will then require a code."}
            </Text>
          </View>
        </Panel>

        <Panel>
          <SectionHeader
            title="Change password"
            subtitle="Use at least 8 characters"
          />
          <View style={{ gap: spacing.md }}>
            <Input
              label="Current password"
              value={currentPassword}
              onChangeText={setCurrentPassword}
              secureTextEntry
              autoCapitalize="none"
            />
            <Input
              label="New password"
              value={newPassword}
              onChangeText={setNewPassword}
              secureTextEntry
              autoCapitalize="none"
            />
            <Input
              label="Confirm new password"
              value={confirm}
              onChangeText={setConfirm}
              secureTextEntry
              autoCapitalize="none"
            />
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <Button
              title="Update password"
              onPress={updatePassword}
              loading={busy}
              fullWidth
            />
          </View>
        </Panel>

        <Panel padded={false}>
          <SectionHeader
            title="Signed-in devices"
            subtitle="Security events from your account"
            style={{ padding: spacing.md }}
          />
          {devices.length ? (
            devices.map((device, index) => (
              <ListRow
                key={device.id ?? index}
                icon="phone-portrait-outline"
                title={
                  device.device_info ?? device.ip_address ?? "Unknown device"
                }
                subtitle={`Last used ${device.last_used_at ?? device.created_at ?? "unknown"}${device.is_revoked ? " · revoked" : ""}`}
                last={index === devices.length - 1}
              />
            ))
          ) : (
            <View style={{ padding: spacing.md }}>
              <Text style={styles.statusNote}>
                No device history is available for this account yet.
              </Text>
            </View>
          )}
        </Panel>

        <Panel padded={false}>
          <ListRow
            icon="trash-outline"
            title="Delete my account"
            subtitle="Requests deletion; WMPC reviews and processes it"
            danger
            onPress={async () => {
              try {
                await deleteAccountRequest();
                toast.success("Deletion request submitted");
              } catch (err) {
                toast.error(
                  apiErrorMessage(err, "Could not submit the request"),
                );
              }
            }}
            last
          />
        </Panel>
        <Text style={styles.hint}>Signed in as {user?.email}.</Text>
      </ScrollView>
    </Screen>
  );
}

export function SettingsScreen({ navigation }: SettingsProps) {
  const toast = useToast();
  const [prefs, setPrefs] = useState<Record<string, boolean>>({});
  const [newsletter, setNewsletter] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      const [preferences, subscription] = await Promise.all([
        getNotificationPreferences().catch(() => null),
        getNewsletterSubscription().catch(() => null),
      ]);
      if (!active) return;
      setPrefs(preferences ?? {});
      setNewsletter(Boolean(subscription?.subscribed));
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  async function toggle(key: string, value: boolean) {
    const next = { ...prefs, [key]: value };
    setPrefs(next);
    try {
      await updateNotificationPreferences(next);
    } catch (err) {
      setPrefs(prefs);
      toast.error(apiErrorMessage(err, "Could not save your preference"));
    }
  }

  return (
    <Screen edges={false}>
      <AppHeader title="Settings" onBack={() => navigation.goBack()} />
      <ScrollView
        contentContainerStyle={{
          padding: spacing.lg,
          gap: spacing.lg,
          paddingBottom: 60,
        }}
      >
        <Panel>
          <SectionHeader
            title="Notifications"
            subtitle="Delivered by the WMPC notification service"
          />
          <View>
            {[
              {
                key: "order_updates",
                label: "Order updates",
                description: "Payment, shipping and delivery events",
              },
              {
                key: "promotions",
                label: "Deals & promotions",
                description: "Flash sales and vendor offers",
              },
              {
                key: "wallet",
                label: "Wallet activity",
                description: "Credits, withdrawals and refunds",
              },
              {
                key: "messages",
                label: "Vendor messages",
                description: "Chat replies and support updates",
              },
            ].map((item) => (
              <SwitchRow
                key={item.key}
                label={item.label}
                description={item.description}
                value={prefs[item.key] !== false}
                onChange={(value) => toggle(item.key, value)}
                disabled={loading}
              />
            ))}
          </View>
        </Panel>
        <Panel>
          <SectionHeader title="Communication" />
          <SwitchRow
            label="WMPC newsletter"
            description="Marketplace news, new vendors and events"
            value={newsletter}
            onChange={async (value) => {
              setNewsletter(value);
              try {
                await updateNewsletterSubscription(value);
                toast.success(
                  value
                    ? "Subscribed to the newsletter"
                    : "Unsubscribed from the newsletter",
                );
              } catch (err) {
                setNewsletter(!value);
                toast.error(
                  apiErrorMessage(
                    err,
                    "Could not update the newsletter preference",
                  ),
                );
              }
            }}
          />
        </Panel>
        <Panel padded={false}>
          <ListRow
            icon="shield-checkmark-outline"
            title="Security"
            onPress={() => navigation.navigate("Security")}
          />
          <ListRow
            icon="document-text-outline"
            title="Policies"
            onPress={() => navigation.navigate("Info", { page: "policies" })}
          />
          <ListRow
            icon="accessibility-outline"
            title="Accessibility"
            onPress={() =>
              navigation.navigate("Info", { page: "accessibility" })
            }
            last
          />
        </Panel>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: spacing.md },
  error: {
    ...typography.caption,
    color: colors.danger[700],
    backgroundColor: colors.danger[50],
    padding: spacing.sm,
    borderRadius: radius.sm,
  },
  statusRow: { gap: spacing.sm, alignItems: "flex-start" },
  statusNote: {
    ...typography.caption,
    color: colors.text.muted,
    lineHeight: 18,
  },
  hint: { ...typography.small, color: colors.text.faint, textAlign: "center" },
});
