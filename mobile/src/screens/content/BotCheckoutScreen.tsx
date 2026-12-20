import React, { useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { AppHeader, Panel, Screen, SectionHeader } from "../../components/ui/Layout";
import { Button } from "../../components/ui/Button";
import { useToast } from "../../components/feedback/Toast";
import { apiErrorMessage } from "../../api/client";
import { useAppSelector } from "../../store";
import { formatMoney } from "../../theme/format";
import { colors, spacing, typography } from "../../theme/tokens";
import type { RootStackParamList } from "../../navigation/types";
import { resumeBotCheckout, type BotCheckoutChannel } from "../../services/parity.service";

type Props = NativeStackScreenProps<RootStackParamList, "BotCheckout">;

// ============================================================================
// Telegram / WhatsApp checkout resume (/checkout/tg, /checkout/wa parity).
//
// The bot creates the order(s) in the chat and sends a 15-minute payment link
// carrying channelId + amount + currency + exp. This screen validates the
// link, completes the checkout on the linked WMPC account and reports the
// result — the same contract as the web resume pages.
// ============================================================================

export function BotCheckoutScreen({ route }: Props) {
  const { channel, channelId, amount, currency, exp } = route.params;
  const channelLabel = channel === "wa" ? "WhatsApp" : "Telegram";
  const toast = useToast();
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState<string | null>(null);

  const amountValue = useMemo(() => (Number.isFinite(Number(amount)) ? Number(amount) : 0), [amount]);
  const expired = useMemo(() => {
    const expMs = Number(exp);
    return Number.isFinite(expMs) && expMs > 0 && Date.now() > expMs;
  }, [exp]);
  const invalid = !channelId || amountValue <= 0;

  async function payWithWallet() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const data = await resumeBotCheckout(channel as BotCheckoutChannel, channelId);
      setResult(data);
      toast.show("Payment complete", "success");
    } catch (err) {
      const msg = apiErrorMessage(err);
      setError(
        msg ||
          "Could not complete this payment. Your order may already be paid or the link may have expired — check your orders or start a new checkout in the chat.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen edges={false}>
      <AppHeader title={`${channelLabel} checkout`} />
      <ScrollView contentContainerStyle={styles.content}>
        <Panel>
          <Text style={styles.heading}>{channelLabel} checkout</Text>
          <Text style={styles.subheading}>
            Complete the payment you started in {channelLabel} — securely on WMPC.
          </Text>
          {channelId ? (
            <Text style={styles.meta}>
              {formatMoney(amountValue, currency || "NGN")} · {channelLabel} ID {channelId}
            </Text>
          ) : null}
        </Panel>

        {invalid ? (
          <Panel style={styles.state}>
            <Text style={styles.stateTitle}>This link is missing required details</Text>
            <Text style={styles.stateBody}>
              Go back to the {channelLabel} chat and request a fresh payment link.
            </Text>
          </Panel>
        ) : expired ? (
          <Panel style={styles.state}>
            <Text style={styles.stateTitle}>This payment link expired</Text>
            <Text style={styles.stateBody}>
              Links are valid for 15 minutes. Go back to the {channelLabel} chat and request a fresh one.
            </Text>
          </Panel>
        ) : result ? (
          <Panel style={styles.state}>
            <Text style={styles.stateTitle}>Payment complete</Text>
            <Text style={styles.stateBody}>
              The order(s) created in the {channelLabel} chat are paid. Follow fulfilment from your orders.
            </Text>
          </Panel>
        ) : (
          <Panel style={styles.state}>
            <SectionHeader title="Pay from wallet" />
            {error ? <Text style={styles.error}>{error}</Text> : null}
            {!isAuthenticated ? (
              <Text style={styles.stateBody}>
                Sign in with the WMPC account linked to your {channelLabel} identity to pay this checkout.
              </Text>
            ) : (
              <Button
                title={busy ? "Processing…" : `Pay ${formatMoney(amountValue, currency || "NGN")}`}
                onPress={payWithWallet}
                disabled={busy}
              />
            )}
            <Text style={styles.footnote}>
              This payment completes the order(s) created in the {channelLabel} chat. Only the WMPC account
              linked to your {channelLabel} identity can pay it.
            </Text>
          </Panel>
        )}

        <View style={styles.channelBadge}>
          <Text style={styles.channelBadgeText}>
            {channel === "wa" ? "💬" : "✈️"} {channelLabel} channel
          </Text>
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl },
  heading: { ...typography.title, color: colors.text.primary },
  subheading: { ...typography.body, color: colors.text.muted, marginTop: spacing.xs },
  meta: { ...typography.label, color: colors.text.primary, marginTop: spacing.sm },
  state: { gap: spacing.sm },
  stateTitle: { ...typography.subtitle, color: colors.text.primary },
  stateBody: { ...typography.body, color: colors.text.muted },
  error: { ...typography.body, color: colors.danger[700] },
  footnote: { ...typography.caption, color: colors.text.muted },
  channelBadge: { alignItems: "center", paddingVertical: spacing.sm },
  channelBadgeText: { ...typography.label, color: colors.text.muted },
});
