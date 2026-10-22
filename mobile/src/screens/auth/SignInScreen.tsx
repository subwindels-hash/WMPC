import React, { useEffect, useMemo, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { BrandLockup } from "../../components/brand/BrandLockup";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { useAppDispatch, useAppSelector } from "../../store";
import {
  clearAuthError,
  clearTwoFactor,
  login,
  logout,
  verifyTwoFactor,
} from "../../store/authSlice";
import { colors, radius, spacing, typography } from "../../theme/tokens";
import { useToast } from "../../components/feedback/Toast";
import { useNavigation } from "@react-navigation/native";
import type { RootStackParamList } from "../../navigation/types";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { openPath } from "../../navigation/linkRouter";

export type SignInVariant = "customer" | "vendor" | "delivery" | "admin";

const COPY: Record<
  SignInVariant,
  {
    title: string;
    subtitle: string;
    codeTitle: string;
    emailHint: string;
    badge: string;
    roles: string[];
    roleLabel: string;
  }
> = {
  customer: {
    title: "Sign in to WMPC",
    subtitle: "Access your orders, cart, wallet and saved items.",
    codeTitle: "Two-factor verification",
    emailHint: "Use the email address on your WMPC account.",
    badge: "Customer",
    roles: ["CUSTOMER"],
    roleLabel: "customer",
  },
  vendor: {
    title: "Vendor sign-in",
    subtitle:
      "Manage products, orders and settlements for your WMPC storefront.",
    codeTitle: "Vendor two-factor verification",
    emailHint: "Use the email address registered to your vendor store.",
    badge: "Vendor",
    roles: ["VENDOR"],
    roleLabel: "vendor",
  },
  delivery: {
    title: "Delivery partner sign-in",
    subtitle:
      "See assigned jobs, update deliveries and upload proof of delivery.",
    codeTitle: "Delivery two-factor verification",
    emailHint: "Use the email address registered with your delivery account.",
    badge: "Delivery",
    roles: ["DELIVERY"],
    roleLabel: "delivery partner",
  },
  admin: {
    title: "Admin sign-in",
    subtitle:
      "Restricted WMPC operations console. Activity is logged for audit.",
    codeTitle: "Admin two-factor verification",
    emailHint: "Use your WMPC staff email address.",
    badge: "Staff",
    roles: ["ADMIN", "SUPER_ADMIN", "CONTROL_ADMIN"],
    roleLabel: "admin",
  },
};

const ROLE_LABEL: Record<string, string> = {
  CUSTOMER: "customer",
  VENDOR: "vendor",
  DELIVERY: "delivery partner",
  ADMIN: "admin",
  SUPER_ADMIN: "super admin",
  CONTROL_ADMIN: "control admin",
};

export function SignInScreen({ variant }: { variant: SignInVariant }) {
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const toast = useToast();
  const copy = COPY[variant];
  const { isLoading, error, twoFactorUserId, user } = useAppSelector(
    (s) => s.auth,
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [code, setCode] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const expectedRoles = useMemo(() => copy.roles, [copy.roles]);

  useEffect(() => {
    dispatch(clearAuthError());
    dispatch(clearTwoFactor());
    return () => {
      dispatch(clearAuthError());
    };
  }, [dispatch]);

  useEffect(() => {
    if (!user) return;
    if (!expectedRoles.includes(user.roleName ?? "")) {
      const actual = ROLE_LABEL[user.roleName ?? ""] ?? "different";
      void dispatch(logout());
      setLocalError(
        `That is a ${actual} account, not a ${copy.roleLabel} account. Use the ${actual} sign-in instead.`,
      );
      return;
    }
    toast.success(
      `Welcome back${user.firstName ? `, ${user.firstName}` : ""}${
        variant === "customer" ? "" : ` · ${copy.badge}`
      }`,
    );
    navigation.reset({ index: 0, routes: [{ name: "Tabs" }] });
  }, [
    user,
    expectedRoles,
    copy.roleLabel,
    copy.badge,
    variant,
    navigation,
    toast,
    dispatch,
  ]);

  async function submit() {
    setLocalError(null);
    if (!email.trim() || !password) {
      setLocalError("Enter your email and password");
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setLocalError("Enter a valid email address");
      return;
    }
    await dispatch(login({ email: email.trim(), password }));
  }

  async function submitCode() {
    if (!twoFactorUserId) return;
    if (code.trim().length < 6) {
      setLocalError("Enter the 6-digit code from your authenticator app");
      return;
    }
    setLocalError(null);
    await dispatch(
      verifyTwoFactor({ userId: twoFactorUserId, token: code.trim() }),
    );
  }

  function close() {
    if (navigation.canGoBack()) navigation.goBack();
    else navigation.navigate("Tabs");
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={[
          styles.container,
          { paddingTop: insets.top + spacing.xxl },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <Pressable
          onPress={close}
          style={styles.close}
          accessibilityRole="button"
          accessibilityLabel="Close sign in"
        >
          <Ionicons name="close" size={22} color={colors.text.secondary} />
        </Pressable>

        <View style={styles.brandBlock}>
          <BrandLockup
            height={44}
            onPress={() => openPath(navigation as never, "/")}
          />
          <View
            style={[
              styles.badge,
              variant === "admin" && { backgroundColor: colors.surfaceMuted },
            ]}
          >
            <Ionicons
              name={
                variant === "vendor"
                  ? "storefront-outline"
                  : variant === "delivery"
                    ? "bicycle-outline"
                    : variant === "admin"
                      ? "shield-checkmark-outline"
                      : "person-outline"
              }
              size={13}
              color={colors.primary[700]}
            />
            <Text style={styles.badgeText}>{copy.badge}</Text>
          </View>
          <Text style={styles.title}>
            {twoFactorUserId ? copy.codeTitle : copy.title}
          </Text>
          <Text style={styles.subtitle}>
            {twoFactorUserId
              ? "Enter the code from your authenticator app to finish signing in."
              : copy.subtitle}
          </Text>
        </View>

        {twoFactorUserId ? (
          <View style={styles.form}>
            <Input
              label="Authentication code"
              value={code}
              onChangeText={setCode}
              keyboardType="number-pad"
              maxLength={8}
              autoFocus
              placeholder="123456"
              icon="keypad-outline"
              hint="Open your authenticator app and enter the current code."
            />
            {localError || error ? (
              <Text style={styles.error}>{localError ?? error}</Text>
            ) : null}
            <Button
              title="Verify and continue"
              onPress={submitCode}
              loading={isLoading}
              size="lg"
            />
            <Button
              title="Use a different account"
              variant="ghost"
              onPress={() => {
                setLocalError(null);
                dispatch(clearTwoFactor());
              }}
            />
          </View>
        ) : (
          <View style={styles.form}>
            <Input
              label="Email address"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              autoComplete="email"
              textContentType="emailAddress"
              placeholder="you@example.com"
              icon="mail-outline"
              hint={copy.emailHint}
            />
            <View>
              <Input
                label="Password"
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoComplete="password"
                textContentType="password"
                placeholder="Your password"
                icon="lock-closed-outline"
              />
              <Pressable
                onPress={() => setShowPassword((value) => !value)}
                style={styles.showPassword}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={
                  showPassword ? "Hide password" : "Show password"
                }
              >
                <Ionicons
                  name={showPassword ? "eye-off-outline" : "eye-outline"}
                  size={18}
                  color={colors.text.muted}
                />
              </Pressable>
            </View>
            {localError || error ? (
              <Text style={styles.error}>{localError ?? error}</Text>
            ) : null}
            <Button
              title={
                variant === "customer"
                  ? "Sign in"
                  : `Sign in to ${copy.badge.toLowerCase()} console`
              }
              onPress={submit}
              loading={isLoading}
              size="lg"
            />
            <Pressable
              onPress={() => navigation.navigate("ForgotPassword")}
              accessibilityRole="link"
            >
              <Text style={styles.link}>Forgot your password?</Text>
            </Pressable>

            {variant === "customer" ? (
              <>
                <View style={styles.dividerRow}>
                  <View style={styles.divider} />
                  <Text style={styles.dividerText}>New to WMPC?</Text>
                  <View style={styles.divider} />
                </View>
                <Button
                  title="Create an account"
                  variant="secondary"
                  onPress={() => navigation.navigate("Register")}
                  size="lg"
                />
                <Button
                  title="Continue browsing as a guest"
                  variant="ghost"
                  onPress={close}
                />
                <View style={styles.portalLinks}>
                  <Pressable
                    onPress={() => navigation.navigate("VendorLogin")}
                    accessibilityRole="link"
                  >
                    <Text style={styles.portalLink}>Vendor sign-in</Text>
                  </Pressable>
                  <Text style={styles.portalDot}>·</Text>
                  <Pressable
                    onPress={() => navigation.navigate("DeliveryLogin")}
                    accessibilityRole="link"
                  >
                    <Text style={styles.portalLink}>Delivery sign-in</Text>
                  </Pressable>
                  <Text style={styles.portalDot}>·</Text>
                  <Pressable
                    onPress={() => navigation.navigate("AdminLogin")}
                    accessibilityRole="link"
                  >
                    <Text style={styles.portalLink}>Admin</Text>
                  </Pressable>
                </View>
              </>
            ) : null}

            {variant === "vendor" || variant === "delivery" ? (
              <>
                <View style={styles.dividerRow}>
                  <View style={styles.divider} />
                  <Text style={styles.dividerText}>
                    {variant === "vendor"
                      ? "New to selling?"
                      : "Want to deliver?"}
                  </Text>
                  <View style={styles.divider} />
                </View>
                <Button
                  title={
                    variant === "vendor"
                      ? "Register your store"
                      : "Apply as a delivery partner"
                  }
                  variant="secondary"
                  onPress={() =>
                    navigation.navigate("Register", {
                      role: variant === "vendor" ? "VENDOR" : "DELIVERY",
                    })
                  }
                  size="lg"
                />
              </>
            ) : null}

            {variant === "admin" ? (
              <Text style={styles.staffNote}>
                Admin accounts are provisioned by WMPC Super Admins. Staff
                sign-in is monitored and every action is written to the audit
                log.
              </Text>
            ) : null}

            <View style={styles.portalLinks}>
              {variant !== "customer" ? (
                <Pressable
                  onPress={() => navigation.navigate("Auth")}
                  accessibilityRole="link"
                >
                  <Text style={styles.portalLink}>Customer sign-in</Text>
                </Pressable>
              ) : null}
              {variant !== "vendor" ? (
                <Pressable
                  onPress={() => navigation.navigate("VendorLogin")}
                  accessibilityRole="link"
                >
                  <Text style={styles.portalLink}>Vendor</Text>
                </Pressable>
              ) : null}
              {variant !== "delivery" ? (
                <Pressable
                  onPress={() => navigation.navigate("DeliveryLogin")}
                  accessibilityRole="link"
                >
                  <Text style={styles.portalLink}>Delivery</Text>
                </Pressable>
              ) : null}
              {variant !== "admin" ? (
                <Pressable
                  onPress={() => navigation.navigate("AdminLogin")}
                  accessibilityRole="link"
                >
                  <Text style={styles.portalLink}>Admin</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        )}

        <Text style={styles.legal}>
          By signing in you agree to the WMPC Terms of Service and Privacy
          Policy. Payments and wallet balances are protected by WMPC account
          security.
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: spacing.xl,
    paddingBottom: spacing.xxxl,
    gap: spacing.xl,
  },
  close: {
    alignSelf: "flex-end",
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  brandBlock: { gap: spacing.sm },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    alignSelf: "flex-start",
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: radius.full,
    backgroundColor: colors.primary[50],
    marginTop: spacing.md,
  },
  badgeText: {
    ...typography.micro,
    color: colors.primary[700],
    fontWeight: "700",
    letterSpacing: 0.4,
    textTransform: "uppercase",
  },
  title: {
    ...typography.display,
    color: colors.text.primary,
    marginTop: spacing.sm,
  },
  subtitle: { ...typography.body, color: colors.text.muted, lineHeight: 20 },
  form: { gap: spacing.md },
  showPassword: { position: "absolute", right: spacing.md, top: 38 },
  error: {
    ...typography.caption,
    color: colors.danger[700],
    backgroundColor: colors.danger[50],
    borderRadius: radius.sm,
    padding: spacing.sm,
  },
  link: {
    ...typography.body,
    color: colors.primary[700],
    fontWeight: "700",
    textAlign: "right",
  },
  dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginVertical: spacing.sm,
  },
  divider: { flex: 1, height: 1, backgroundColor: colors.border },
  dividerText: { ...typography.small, color: colors.text.muted },
  portalLinks: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    alignItems: "center",
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  portalLink: {
    ...typography.small,
    color: colors.text.secondary,
    fontWeight: "600",
  },
  portalDot: { ...typography.small, color: colors.text.faint },
  staffNote: {
    ...typography.small,
    color: colors.text.muted,
    lineHeight: 18,
  },
  legal: {
    ...typography.small,
    color: colors.text.faint,
    lineHeight: 16,
    textAlign: "center",
  },
});
