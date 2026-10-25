/**
 * Session 40 — mobile account security center.
 *
 * Mirrors `frontend/src/app/dashboard/security/page.tsx` and renders the SAME
 * status vocabulary from `src/lib/securityStatus.ts`, so a customer sees
 * identical wording on web and mobile (acceptance test AC-11).
 *
 * The Security PIN is shown only after a purpose-bound re-authentication and is
 * never written to device storage.
 */
import React, { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import {
  AppHeader,
  Badge,
  Panel,
  Screen,
  SectionHeader,
} from "../../components/ui/Layout";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { apiErrorMessage } from "../../api/client";
import {
  changeUsername,
  getAccountSecurityStatus,
  issueStepUp,
  revealSecurityPin,
  submitDestinationOwnershipEvidence,
  verifyDestinationIdentity,
  type AccountSecurityStatus,
} from "../../services/account.service";
import type { RootStackParamList } from "../../navigation/types";
import { colors, spacing, typography } from "../../theme/tokens";
import {
  securityStatusDescription,
  securityStatusLabel,
  securityStatusTone,
} from "../../lib/securityStatus";

type Props = NativeStackScreenProps<RootStackParamList, "AccountSecurity">;

const toneToBadge = (
  tone: ReturnType<typeof securityStatusTone>,
): "neutral" | "success" | "warning" | "danger" | "info" =>
  tone === "default" ? "neutral" : tone;

export function AccountSecurityScreen({ navigation }: Props) {
  const [data, setData] = useState<AccountSecurityStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState("");
  const [revealed, setRevealed] = useState<{ pin: string; expiresAt: string } | null>(null);
  const [username, setUsername] = useState("");

  const load = useCallback(async () => {
    setError(null);
    try {
      const status = await getAccountSecurityStatus();
      setData(status);
      setUsername(status.identity.username ?? "");
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(action: () => Promise<void>, message: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await action();
      setNotice(message);
      await load();
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const reveal = () =>
    run(async () => {
      const grant = await issueStepUp(password, "VIEW_SECURITY_PIN");
      const pin = await revealSecurityPin(grant.token);
      setRevealed({ pin: pin.pin, expiresAt: pin.expiresAt });
      setPassword("");
    }, "Security PIN revealed. It rotates automatically and then stops working.");

  const updateUsername = () =>
    run(async () => {
      await changeUsername(username);
    }, "Username updated. You have been notified on your registered email.");

  const verifyIdentity = (changeUid: string) =>
    run(async () => {
      const grant = await issueStepUp(password, "PAYOUT_DESTINATION_CHANGE");
      await verifyDestinationIdentity(changeUid, grant.token);
      setPassword("");
    }, "Identity re-authenticated for this payout destination change.");

  const submitEvidence = (changeUid: string) =>
    run(async () => {
      await submitDestinationOwnershipEvidence(changeUid, {
        method: "BANK_STATEMENT",
        reference: `Mobile submission ${new Date().toISOString()}`,
      });
    }, "Ownership evidence submitted for review.");

  return (
    <Screen>
      <AppHeader title="Account security" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.body}>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {notice ? <Text style={styles.notice}>{notice}</Text> : null}

        <SectionHeader title="Identity" />
        <Panel>
          <Text style={styles.label}>Customer ID</Text>
          <Text style={styles.valueMono}>{data?.identity.customerId ?? "—"}</Text>
          <Text style={[styles.label, { marginTop: spacing.sm }]}>Username</Text>
          <Input
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
            placeholder="username"
          />
          <Button
            title="Change username"
            onPress={updateUsername}
            loading={busy}
            disabled={!data?.identity.canChangeUsername}
          />
          {data?.identity.canChangeUsername === false ? (
            <Text style={styles.hint}>
              Usernames can be changed once every 30 days.
            </Text>
          ) : null}
        </Panel>

        <SectionHeader title="Security PIN" />
        <Panel>
          <View style={styles.row}>
            <Badge
              label={securityStatusLabel(data?.securityPin.status)}
              tone={toneToBadge(securityStatusTone(data?.securityPin.status))}
            />
            <Text style={styles.hint}>
              {securityStatusDescription(data?.securityPin.status)}
            </Text>
          </View>
          {data?.securityPin.expiresAt ? (
            <Text style={styles.hint}>
              Valid until {new Date(data.securityPin.expiresAt).toLocaleString()}.
            </Text>
          ) : null}
          <Input
            label="Account password (re-authentication)"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="current-password"
          />
          <Button
            title="Reveal Security PIN"
            onPress={reveal}
            loading={busy}
            disabled={password.length < 1}
          />
          {revealed ? (
            <Panel style={{ marginTop: spacing.sm }}>
              <Text style={styles.label}>Current Security PIN</Text>
              <Text style={styles.pin}>{revealed.pin}</Text>
              <Text style={styles.hint}>
                Valid until {new Date(revealed.expiresAt).toLocaleString()}. Never share it — WMPC staff
                will never ask for your PIN.
              </Text>
              <Button title="Hide" variant="secondary" onPress={() => setRevealed(null)} />
            </Panel>
          ) : null}
        </Panel>

        <SectionHeader title="Payout destinations" />
        <Panel>
          {data?.payouts.securityHold ? (
            <Text style={styles.warning}>
              A security hold is open on this account. Funds are not lost; the review is
              protecting them.
            </Text>
          ) : null}
          {(data?.payouts.destinations ?? []).length === 0 ? (
            <Text style={styles.hint}>No payout destination yet.</Text>
          ) : null}
          {(data?.payouts.destinations ?? []).map((destination) => (
            <View key={destination.id} style={styles.destination}>
              <Text style={styles.value}>
                {destination.bankName} · {destination.maskedAccountNumber ?? "••••"}
              </Text>
              <Badge
                label={securityStatusLabel(destination.payoutStatus)}
                tone={toneToBadge(securityStatusTone(destination.payoutStatus))}
              />
            </View>
          ))}
        </Panel>

        {(data?.payouts.openDestinationChanges ?? []).map((change) => (
          <Panel key={change.changeUid} style={{ marginTop: spacing.sm }}>
            <Text style={styles.value}>Destination change · case {change.caseRef}</Text>
            <Text style={styles.hint}>
              {change.previousDestination
                ? `${change.previousDestination.bankName ?? ""} ${change.previousDestination.maskedAccount}`
                : "First destination"}{" "}
              → {change.newDestination.bankName} {change.newDestination.maskedAccount}
            </Text>
            <Badge
              label={securityStatusLabel(change.status)}
              tone={toneToBadge(securityStatusTone(change.status))}
            />
            <Text style={styles.hint}>{securityStatusDescription(change.status)}</Text>
            <Button
              title="Step 1 · Re-authenticate"
              onPress={() => verifyIdentity(change.changeUid)}
              loading={busy}
              disabled={password.length < 1}
            />
            <Button
              title="Step 2 · Submit ownership evidence"
              variant="secondary"
              onPress={() => submitEvidence(change.changeUid)}
              loading={busy}
            />
          </Panel>
        ))}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { padding: spacing.md, paddingBottom: spacing.xxl, gap: spacing.sm },
  row: { gap: spacing.xs },
  label: { ...typography.caption, color: colors.text.secondary },
  value: { ...typography.body, color: colors.text.primary },
  valueMono: { ...typography.title, color: colors.text.primary, letterSpacing: 2 },
  pin: { ...typography.display, letterSpacing: 8, color: colors.text.primary },
  hint: { ...typography.caption, color: colors.text.secondary },
  error: { ...typography.body, color: colors.danger[700] },
  notice: { ...typography.body, color: colors.success[700] },
  warning: { ...typography.body, color: colors.warning[700] },
  destination: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: spacing.xs,
  },
});
