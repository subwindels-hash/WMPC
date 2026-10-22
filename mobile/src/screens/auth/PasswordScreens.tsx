import React, { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BrandLockup } from "../../components/brand/BrandLockup";
import { openPath } from "../../navigation/linkRouter";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import {
  requestPasswordReset,
  resetPassword,
} from "../../services/auth.service";
import { apiErrorMessage } from "../../api/client";
import { colors, radius, spacing, typography } from "../../theme/tokens";
import type { RootStackParamList } from "../../navigation/types";
import { useToast } from "../../components/feedback/Toast";

export function ForgotPasswordScreen({
  navigation,
}: NativeStackScreenProps<RootStackParamList, "ForgotPassword">) {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError("Enter a valid email address");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await requestPasswordReset(email);
      setMessage(result);
      toast.success("Check your inbox for the reset link");
    } catch (err) {
      setError(apiErrorMessage(err, "Could not start the reset"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={[
        styles.container,
        { paddingTop: insets.top + spacing.xxl },
      ]}
      keyboardShouldPersistTaps="handled"
    >
      <Pressable
        onPress={() => navigation.goBack()}
        style={styles.back}
        accessibilityRole="button"
        accessibilityLabel="Go back"
      >
        <Ionicons name="chevron-back" size={22} color={colors.text.primary} />
      </Pressable>
      <BrandLockup
        height={34}
        onPress={() => openPath(navigation as never, "/")}
      />
      <Text style={styles.title}>Reset your password</Text>
      <Text style={styles.subtitle}>
        Enter the email address on your WMPC account. If it exists, we will send
        a reset link.
      </Text>
      <View style={styles.card}>
        <Input
          label="Email address"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          icon="mail-outline"
          editable={!message}
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {message ? (
          <View style={styles.success}>
            <Ionicons
              name="checkmark-circle"
              size={17}
              color={colors.success[700]}
            />
            <Text style={styles.successText}>{message}</Text>
          </View>
        ) : null}
        <Button
          title={message ? "Resend reset link" : "Send reset link"}
          onPress={submit}
          loading={busy}
          fullWidth
        />
        <Button
          title="I have a reset token"
          variant="ghost"
          onPress={() => navigation.navigate("ResetPassword")}
        />
      </View>
      <Text style={styles.help}>
        Reset links expire for your security. If you no longer have access to
        the email, contact WMPC customer care from the Help Center.
      </Text>
    </ScrollView>
  );
}

export function ResetPasswordScreen({
  navigation,
  route,
}: NativeStackScreenProps<RootStackParamList, "ResetPassword">) {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [token, setToken] = useState(route.params?.token ?? "");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setError(null);
    if (!token.trim()) return setError("Paste the reset token from your email");
    if (password.length < 8)
      return setError("Password must be at least 8 characters");
    if (password !== confirm) return setError("Passwords do not match");
    setBusy(true);
    try {
      await resetPassword(token.trim(), password);
      toast.success("Password updated — sign in with your new password");
      navigation.reset({ index: 0, routes: [{ name: "Auth" }] });
    } catch (err) {
      setError(apiErrorMessage(err, "Could not reset your password"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={[
        styles.container,
        { paddingTop: insets.top + spacing.xxl },
      ]}
      keyboardShouldPersistTaps="handled"
    >
      <Pressable
        onPress={() => navigation.goBack()}
        style={styles.back}
        accessibilityRole="button"
        accessibilityLabel="Go back"
      >
        <Ionicons name="chevron-back" size={22} color={colors.text.primary} />
      </Pressable>
      <Text style={styles.title}>Choose a new password</Text>
      <Text style={styles.subtitle}>
        Paste the token from your reset email, then set a new password.
      </Text>
      <View style={styles.card}>
        <Input
          label="Reset token"
          value={token}
          onChangeText={setToken}
          autoCapitalize="none"
          icon="key-outline"
        />
        <Input
          label="New password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoCapitalize="none"
          icon="lock-closed-outline"
        />
        <Input
          label="Confirm new password"
          value={confirm}
          onChangeText={setConfirm}
          secureTextEntry
          autoCapitalize="none"
          icon="lock-closed-outline"
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Button
          title="Update password"
          onPress={submit}
          loading={busy}
          fullWidth
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: spacing.xl,
    paddingBottom: spacing.xxxl,
    gap: spacing.md,
  },
  back: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: -spacing.md,
  },
  title: {
    ...typography.hero,
    color: colors.text.primary,
    marginTop: spacing.md,
  },
  subtitle: { ...typography.body, color: colors.text.muted, lineHeight: 20 },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
    marginTop: spacing.sm,
  },
  error: {
    ...typography.caption,
    color: colors.danger[700],
    backgroundColor: colors.danger[50],
    padding: spacing.sm,
    borderRadius: radius.sm,
  },
  success: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.success[50],
    padding: spacing.sm,
    borderRadius: radius.sm,
  },
  successText: { ...typography.caption, color: colors.success[800], flex: 1 },
  help: {
    ...typography.small,
    color: colors.text.faint,
    lineHeight: 16,
    marginTop: spacing.sm,
  },
});
