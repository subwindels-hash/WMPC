import React, { useEffect, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BrandLockup } from "../../components/brand/BrandLockup";
import { openPath } from "../../navigation/linkRouter";
import { Button } from "../../components/ui/Button";
import { Input, OptionChips } from "../../components/ui/Input";
import { useAppDispatch, useAppSelector } from "../../store";
import { clearAuthError, register } from "../../store/authSlice";
import { resendVerificationEmail } from "../../services/auth.service";
import { apiErrorMessage } from "../../api/client";
import { colors, radius, spacing, typography } from "../../theme/tokens";
import type { RootStackParamList } from "../../navigation/types";

type Props = NativeStackScreenProps<RootStackParamList, "Register">;
type Role = "CUSTOMER" | "VENDOR" | "DELIVERY";

export function RegisterScreen({ navigation, route }: Props) {
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const { isLoading, error, user } = useAppSelector((s) => s.auth);
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    password: "",
    confirmPassword: "",
    roleName: (route.params?.role ?? "CUSTOMER") as Role,
    businessName: "",
    whatAreYouSelling: "",
    vendorType: "GENERAL" as "GENERAL" | "FOOD" | "DIGITAL" | "SERVICE",
  });
  const [localError, setLocalError] = useState<string | null>(null);
  const [registeredEmail, setRegisteredEmail] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const [resendStatus, setResendStatus] = useState<string | null>(null);
  const [resendError, setResendError] = useState<string | null>(null);
  const submittingRef = useRef(false);

  useEffect(() => {
    dispatch(clearAuthError());
  }, [dispatch]);

  useEffect(() => {
    if (user && !submittingRef.current && !registeredEmail) {
      navigation.reset({ index: 0, routes: [{ name: "Tabs" }] });
    }
  }, [user, registeredEmail, navigation]);

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submit() {
    setLocalError(null);
    if (!form.firstName.trim() || !form.lastName.trim())
      return setLocalError("Enter your first and last name");
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim()))
      return setLocalError("Enter a valid email address");
    if (form.password.length < 8)
      return setLocalError("Password must be at least 8 characters");
    if (form.password !== form.confirmPassword)
      return setLocalError("Passwords do not match");
    if (
      form.roleName === "VENDOR" &&
      (!form.businessName.trim() || !form.whatAreYouSelling.trim())
    ) {
      return setLocalError(
        "Vendor accounts need a business name and what you are selling",
      );
    }
    const trimmedEmail = form.email.trim();
    submittingRef.current = true;
    const result = await dispatch(
      register({
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        email: trimmedEmail,
        phone: form.phone.trim() || undefined,
        password: form.password,
        roleName: form.roleName,
        businessName:
          form.roleName === "VENDOR" ? form.businessName.trim() : undefined,
        whatAreYouSelling:
          form.roleName === "VENDOR"
            ? form.whatAreYouSelling.trim()
            : undefined,
        vendorType: form.roleName === "VENDOR" ? form.vendorType : undefined,
      }),
    );
    if (register.fulfilled.match(result)) {
      setRegisteredEmail(trimmedEmail);
    } else {
      submittingRef.current = false;
    }
  }

  async function handleResend() {
    setResending(true);
    setResendStatus(null);
    setResendError(null);
    try {
      const message = await resendVerificationEmail();
      setResendStatus(message);
    } catch (err) {
      setResendError(
        apiErrorMessage(
          err,
          "Unable to send a verification email right now. Please try again later.",
        ),
      );
    } finally {
      setResending(false);
    }
  }

  if (registeredEmail) {
    return (
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.background }}
        contentContainerStyle={[
          styles.container,
          { paddingTop: insets.top + spacing.xl },
        ]}
      >
        <BrandLockup
          height={38}
          style={{ alignSelf: "center" }}
          onPress={() => openPath(navigation as never, "/")}
        />
        <View style={styles.card}>
          <Text style={styles.eyebrow}>WMPC ACCOUNT SECURITY</Text>
          <Text style={styles.title}>Verify Your Email Address</Text>
          <Text style={styles.lead}>
            Please check your email to complete verification.
          </Text>
          <Text style={styles.noticeBody}>
            We&apos;ve sent a verification link to{" "}
            <Text style={styles.bold}>{registeredEmail}</Text>. If you
            don&apos;t see it in your inbox, please check your{" "}
            <Text style={styles.bold}>Spam, Junk, or Promotions</Text> folder,
            as the email may have been filtered there.
          </Text>
          <Text style={styles.noticeBody}>
            If you still can&apos;t find the email, please request a new
            verification link or contact our support team for assistance.
          </Text>
          <Text style={styles.noticeBody}>
            Thank you for choosing Windels Marketplace Community!
          </Text>
          <View style={styles.warningBox}>
            <Text style={styles.warningText}>
              Your account will be automatically deleted if your email address
              is not verified within five days of registration.
            </Text>
          </View>
          {resendStatus ? (
            <Text style={styles.success}>{resendStatus}</Text>
          ) : null}
          {resendError ? <Text style={styles.error}>{resendError}</Text> : null}
          <Button
            title="Resend verification email"
            onPress={() => void handleResend()}
            loading={resending}
            size="lg"
          />
          <Button
            title="Contact support"
            variant="secondary"
            onPress={() => openPath(navigation as never, "/contact")}
          />
          <Button
            title="Continue"
            variant="ghost"
            onPress={() =>
              navigation.reset({ index: 0, routes: [{ name: "Tabs" }] })
            }
          />
        </View>
      </ScrollView>
    );
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={[
          styles.container,
          { paddingTop: insets.top + spacing.lg },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <Pressable
          onPress={() =>
            navigation.canGoBack()
              ? navigation.goBack()
              : navigation.navigate("Auth")
          }
          style={styles.close}
          accessibilityRole="button"
          accessibilityLabel="Close registration"
        >
          <Ionicons name="close" size={22} color={colors.text.secondary} />
        </Pressable>
        <BrandLockup
          height={38}
          style={{ alignSelf: "center" }}
          onPress={() => openPath(navigation as never, "/")}
        />
        <View style={{ gap: 4 }}>
          <Text style={styles.title}>Create your WMPC account</Text>
          <Text style={styles.subtitle}>
            One account for shopping, selling, live shows and payouts — the same
            account you use on web.
          </Text>
        </View>

        <OptionChips<Role>
          label="I am joining as"
          value={form.roleName}
          onChange={(value) => set("roleName", value)}
          options={[
            { value: "CUSTOMER", label: "Shopper", icon: "bag-handle-outline" },
            { value: "VENDOR", label: "Vendor", icon: "storefront-outline" },
            { value: "DELIVERY", label: "Delivery", icon: "bicycle-outline" },
          ]}
        />

        <View style={styles.card}>
          <View style={styles.row}>
            <Input
              label="First name"
              value={form.firstName}
              onChangeText={(value) => set("firstName", value)}
              containerStyle={{ flex: 1 }}
              autoComplete="given-name"
            />
            <Input
              label="Last name"
              value={form.lastName}
              onChangeText={(value) => set("lastName", value)}
              containerStyle={{ flex: 1 }}
              autoComplete="family-name"
            />
          </View>
          <Input
            label="Email address"
            value={form.email}
            onChangeText={(value) => set("email", value)}
            autoCapitalize="none"
            keyboardType="email-address"
            autoComplete="email"
            icon="mail-outline"
            required
          />
          <Input
            label="Phone (optional)"
            value={form.phone}
            onChangeText={(value) => set("phone", value)}
            keyboardType="phone-pad"
            autoComplete="tel"
            icon="call-outline"
          />
          <Input
            label="Password"
            value={form.password}
            onChangeText={(value) => set("password", value)}
            secureTextEntry
            autoCapitalize="none"
            hint="At least 8 characters."
            icon="lock-closed-outline"
            required
          />
          <Input
            label="Confirm password"
            value={form.confirmPassword}
            onChangeText={(value) => set("confirmPassword", value)}
            secureTextEntry
            autoCapitalize="none"
            icon="lock-closed-outline"
            required
          />
        </View>

        {form.roleName === "VENDOR" ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Vendor details</Text>
            <Text style={styles.cardHint}>
              Your storefront is created with your account. Verification and
              payouts continue in the vendor workspace after sign-up.
            </Text>
            <Input
              label="Business / store name"
              value={form.businessName}
              onChangeText={(value) => set("businessName", value)}
              icon="storefront-outline"
              required
            />
            <Input
              label="What are you selling?"
              value={form.whatAreYouSelling}
              onChangeText={(value) => set("whatAreYouSelling", value)}
              placeholder="e.g. Organic skincare, home appliances, digital courses"
              required
            />
            <OptionChips
              label="Vendor type"
              value={form.vendorType}
              onChange={(value) => set("vendorType", value)}
              options={[
                { value: "GENERAL", label: "General goods" },
                { value: "FOOD", label: "Food" },
                { value: "DIGITAL", label: "Digital" },
                { value: "SERVICE", label: "Services" },
              ]}
            />
          </View>
        ) : null}

        {localError || error ? (
          <Text style={styles.error}>{localError ?? error}</Text>
        ) : null}

        <Button
          title="Create account"
          onPress={submit}
          loading={isLoading}
          size="lg"
        />
        <Pressable
          onPress={() => navigation.navigate("Auth")}
          accessibilityRole="link"
        >
          <Text style={styles.link}>Already have an account? Sign in</Text>
        </Pressable>
        <Text style={styles.legal}>
          Staff, admin and Super Admin accounts are provisioned by WMPC — they
          cannot be self-registered.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: spacing.xl,
    paddingBottom: spacing.xxxl,
    gap: spacing.lg,
  },
  close: {
    alignSelf: "flex-end",
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { ...typography.hero, color: colors.text.primary },
  subtitle: { ...typography.body, color: colors.text.muted, lineHeight: 20 },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  cardTitle: { ...typography.subtitle, color: colors.text.primary },
  cardHint: { ...typography.caption, color: colors.text.muted, lineHeight: 17 },
  row: { flexDirection: "row", gap: spacing.md },
  error: {
    ...typography.caption,
    color: colors.danger[700],
    backgroundColor: colors.danger[50],
    borderRadius: radius.sm,
    padding: spacing.sm,
  },
  success: {
    ...typography.caption,
    color: colors.success[800],
    backgroundColor: colors.success[50],
    borderRadius: radius.sm,
    padding: spacing.sm,
  },
  eyebrow: {
    ...typography.small,
    color: colors.primary[700],
    fontWeight: "700",
    letterSpacing: 1.4,
  },
  lead: {
    ...typography.body,
    color: colors.text.primary,
    fontWeight: "700",
    lineHeight: 20,
  },
  noticeBody: {
    ...typography.body,
    color: colors.text.secondary,
    lineHeight: 21,
  },
  bold: {
    color: colors.text.primary,
    fontWeight: "700",
  },
  warningBox: {
    backgroundColor: colors.warning[50],
    borderWidth: 1,
    borderColor: colors.warning[200],
    borderRadius: radius.md,
    padding: spacing.md,
  },
  warningText: {
    ...typography.caption,
    color: colors.warning[800],
    lineHeight: 19,
  },
  link: {
    ...typography.body,
    color: colors.primary[700],
    fontWeight: "700",
    textAlign: "center",
  },
  legal: {
    ...typography.small,
    color: colors.text.faint,
    textAlign: "center",
    lineHeight: 16,
  },
});
