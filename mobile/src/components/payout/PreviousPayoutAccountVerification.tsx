import React, { useCallback, useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import { apiErrorMessage } from "../../api/client";
import {
  getPreviousPayoutAccountContext,
  issueStepUp,
  verifyPreviousPayoutAccount,
  type PayoutAccountType,
  type PreviousPayoutAccountContext,
} from "../../services/account.service";
import { colors, spacing, typography } from "../../theme/tokens";

export interface MobilePreviousPayoutAccountGrant {
  token: string;
  stepUpToken: string;
  maskedAccount: string;
}

const SECURITY_MESSAGE =
  "Verify your previous bank account before changing your payout destination. The new destination remains pending security review.";

/**
 * Mobile counterpart of the web owner-verification panel. Tokens and passwords
 * live only in component memory; they are never written to device storage.
 */
export default function PreviousPayoutAccountVerification({
  accountType,
  onVerified,
  disabled = false,
  resetKey = 0,
  onContextChange,
}: {
  accountType: PayoutAccountType;
  onVerified: (grant: MobilePreviousPayoutAccountGrant | null) => void;
  disabled?: boolean;
  resetKey?: number;
  onContextChange?: (requiresVerification: boolean | null) => void;
}) {
  const [context, setContext] = useState<PreviousPayoutAccountContext | null>(null);
  const [previousAccountNumber, setPreviousAccountNumber] = useState("");
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [verified, setVerified] = useState(false);
  const callbackRef = useRef(onVerified);
  const contextCallbackRef = useRef(onContextChange);

  useEffect(() => {
    callbackRef.current = onVerified;
  }, [onVerified]);
  useEffect(() => {
    contextCallbackRef.current = onContextChange;
  }, [onContextChange]);

  const load = useCallback(async () => {
    setContext(null);
    setError(null);
    try {
      const nextContext = await getPreviousPayoutAccountContext(accountType);
      setContext(nextContext);
      contextCallbackRef.current?.(
        typeof nextContext?.requiresPreviousVerification === "boolean"
          ? nextContext.requiresPreviousVerification
          : null,
      );
    } catch (reason) {
      setContext(null);
      contextCallbackRef.current?.(null);
      setError(apiErrorMessage(reason, "Could not load the previous payout account"));
    }
  }, [accountType]);

  useEffect(() => {
    setVerified(false);
    setPreviousAccountNumber("");
    setPassword("");
    setTotpCode("");
    setError(null);
    callbackRef.current(null);
    contextCallbackRef.current?.(null);
    void load();
  }, [load, resetKey]);

  const verify = async () => {
    setBusy(true);
    setError(null);
    try {
      const stepUp = await issueStepUp(
        password,
        "PAYOUT_DESTINATION_CHANGE",
        totpCode || undefined,
      );
      const result = await verifyPreviousPayoutAccount({
        accountType,
        previousAccountNumber,
        stepUpToken: stepUp.token,
      });
      if (!result.verificationToken) {
        throw new Error("Verification did not return a single-use grant");
      }
      const maskedAccount =
        result.previousAccount?.maskedAccountNumber
        ?? context?.previousAccount?.maskedAccountNumber
        ?? "••••";
      setVerified(true);
      setPreviousAccountNumber("");
      setPassword("");
      setTotpCode("");
      callbackRef.current({
        token: result.verificationToken,
        stepUpToken: stepUp.token,
        maskedAccount,
      });
    } catch (reason) {
      setError(apiErrorMessage(reason, "Previous account verification failed"));
      setPassword("");
      setTotpCode("");
    } finally {
      setBusy(false);
    }
  };

  const requiresVerification = context?.requiresPreviousVerification ?? false;
  return (
    <View style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderColor: colors.warning[200], borderRadius: 8 }}>
      <Text style={{ ...typography.caption, color: colors.text.primary }}>
        {context?.message ?? SECURITY_MESSAGE}
      </Text>
      {context?.previousAccount ? (
        <Text style={{ ...typography.caption, color: colors.text.secondary }}>
          Previous account: {context.previousAccount.bankName} · {context.previousAccount.maskedAccountNumber}
        </Text>
      ) : null}
      {requiresVerification && !verified ? (
        <>
          <Input
            label="Account password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="current-password"
          />
          <Input
            label="OTP / 2FA code (if enabled)"
            value={totpCode}
            onChangeText={setTotpCode}
            keyboardType="number-pad"
            autoComplete="one-time-code"
          />
          <Input
            label="Full previous bank account number"
            value={previousAccountNumber}
            onChangeText={setPreviousAccountNumber}
            secureTextEntry
            autoCapitalize="none"
            autoComplete="off"
          />
          <Button
            title={busy ? "Verifying…" : "Verify previous account"}
            onPress={() => void verify()}
            loading={busy}
            disabled={disabled || !password || !previousAccountNumber}
            fullWidth
          />
        </>
      ) : null}
      {verified ? (
        <Text style={{ ...typography.caption, color: colors.success[700] }}>
          Previous account verified. You can submit the new destination for security review.
        </Text>
      ) : null}
      {error ? <Text style={{ ...typography.caption, color: colors.danger[700] }}>{error}</Text> : null}
    </View>
  );
}
