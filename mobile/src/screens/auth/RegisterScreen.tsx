import React, { useEffect, useState } from "react";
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
import { colors, radius, spacing, typography } from "../../theme/tokens";
import type { RootStackParamList } from "../../navigation/types";
import { useToast } from "../../components/feedback/Toast";

type Props = NativeStackScreenProps<RootStackParamList, "Register">;
type Role = "CUSTOMER" | "VENDOR" | "DELIVERY";

export function RegisterScreen({ navigation, route }: Props) {
  const insets = useSafeAreaInsets();
  const dispatch = useAppDispatch();
  const toast = useToast();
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

  useEffect(() => {
    dispatch(clearAuthError());
  }, [dispatch]);

  useEffect(() => {
    if (user) {
      toast.success("Account created — welcome to WMPC");
      navigation.reset({ index: 0, routes: [{ name: "Tabs" }] });
    }
  }, [user, navigation, toast]);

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
    await dispatch(
      register({
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        email: form.email.trim(),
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
