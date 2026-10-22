import React, { useMemo, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { AppHeader, Panel, Screen, SectionHeader } from "../../components/ui/Layout";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { colors, radius, spacing, typography } from "../../theme/tokens";
import { useAppSelector } from "../../store";
import {
  SERVICE_CATEGORIES,
  getServiceCategory,
  type ServiceCategoryDef,
} from "../../constants/serviceCategories";
import {
  createServiceListing,
  ServiceProviderRequiredError,
} from "../../services/serviceListing.service";
import type { RootStackParamList } from "../../navigation/types";

type Props = NativeStackScreenProps<RootStackParamList, "PostService">;

const MIN_DESCRIPTION = 20;

/**
 * "Post your service" — any WMPC user can publish a service into the category
 * that fits it. The chosen category is the one customers browse, so services
 * never end up in a shop listing that has nothing to do with the trade.
 */
export function PostServiceScreen({ navigation, route }: Props) {
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);

  const [categorySlug, setCategorySlug] = useState<string | undefined>(
    getServiceCategory(route.params?.slug)?.slug,
  );
  const [title, setTitle] = useState(route.params?.title ?? "");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [location, setLocation] = useState("");
  const [keywords, setKeywords] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [providerRequired, setProviderRequired] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [published, setPublished] = useState<{ name: string; category: ServiceCategoryDef } | null>(
    null,
  );

  const category = getServiceCategory(categorySlug);
  const priceNumber = useMemo(() => Number(price.replace(/[^0-9.]/g, "")), [price]);

  function validate(): boolean {
    const next: Record<string, string> = {};
    if (!categorySlug) next.category = "Choose the category that fits your service";
    if (title.trim().length < 3) next.title = "Give your service a clear title";
    if (description.trim().length < MIN_DESCRIPTION)
      next.description = `Describe what you do in at least ${MIN_DESCRIPTION} characters`;
    if (!Number.isFinite(priceNumber) || priceNumber <= 0)
      next.price = "Enter your starting price in naira";
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function submit() {
    setSubmitError(null);
    setProviderRequired(null);
    if (!validate()) return;
    if (!isAuthenticated) {
      navigation.navigate("Auth");
      return;
    }
    if (!category) return;

    setBusy(true);
    try {
      const listing = await createServiceListing({
        categorySlug: category.slug,
        title,
        description,
        price: priceNumber,
        location,
        keywords: keywords
          .split(",")
          .map((keyword) => keyword.trim())
          .filter(Boolean),
      });
      setPublished({ name: listing?.name ?? title.trim(), category });
    } catch (error) {
      if (error instanceof ServiceProviderRequiredError) {
        setProviderRequired(error.message);
      } else {
        setSubmitError(error instanceof Error ? error.message : "Could not publish your service");
      }
    } finally {
      setBusy(false);
    }
  }

  if (published) {
    return (
      <Screen edges={false}>
        <AppHeader title="Service published" onBack={() => navigation.goBack()} />
        <ScrollView contentContainerStyle={styles.body}>
          <Panel style={{ gap: spacing.sm }}>
            <View style={styles.successRow}>
              <Ionicons name="checkmark-circle" size={22} color={colors.success[600]} />
              <Text style={styles.successTitle}>Your service is live</Text>
            </View>
            <Text style={styles.muted}>
              “{published.name}” is now listed under {published.category.name}. Customers browsing
              that category can find and book you.
            </Text>
            <Button
              title={`View ${published.category.name}`}
              onPress={() => {
                const slug = published.category.slug;
                setPublished(null);
                navigation.replace("ServiceCategory", { slug });
              }}
              style={{ marginTop: spacing.sm }}
            />
            <Button
              title="Post another service"
              variant="secondary"
              onPress={() => {
                setPublished(null);
                setTitle("");
                setDescription("");
                setPrice("");
                setKeywords("");
                setErrors({});
              }}
            />
          </Panel>
        </ScrollView>
      </Screen>
    );
  }

  return (
    <Screen edges={false}>
      <AppHeader
        title="Post your service"
        subtitle="Pick the category that fits what you do"
        onBack={() => navigation.goBack()}
      />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {!isAuthenticated ? (
            <Panel>
              <SectionHeader title="Sign in to post" />
              <Text style={styles.muted}>
                Service listings are tied to your WMPC account so customers can trust who they are
                hiring. Sign in and your draft stays here.
              </Text>
              <Button
                title="Sign in"
                onPress={() => navigation.navigate("Auth")}
                style={{ marginTop: spacing.md }}
              />
            </Panel>
          ) : null}

          <Panel style={{ gap: spacing.sm }}>
            <SectionHeader
              title="1. Category"
              subtitle="Customers browse by category — post where your trade belongs."
            />
            <View style={styles.chips}>
              {SERVICE_CATEGORIES.map((entry) => {
                const selected = entry.slug === categorySlug;
                return (
                  <Pressable
                    key={entry.slug}
                    onPress={() => {
                      setCategorySlug(entry.slug);
                      setErrors((current) => ({ ...current, category: "" }));
                    }}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    accessibilityLabel={`${entry.name} category`}
                    style={({ pressed }) => [
                      styles.chip,
                      selected && styles.chipSelected,
                      pressed && { opacity: 0.85 },
                    ]}
                  >
                    <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                      {entry.icon} {entry.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            {category ? <Text style={styles.hint}>{category.blurb}</Text> : null}
            {errors.category ? <Text style={styles.error}>{errors.category}</Text> : null}
          </Panel>

          <Panel style={{ gap: spacing.sm }}>
            <SectionHeader title="2. Your service" />
            <Input
              label="Service title"
              required
              value={title}
              onChangeText={setTitle}
              placeholder="e.g. AC installation & servicing in Abuja"
              error={errors.title}
              maxLength={200}
            />
            <Input
              label="What you do"
              required
              value={description}
              onChangeText={setDescription}
              placeholder="Experience, what's included, callout fee, response time…"
              error={errors.description}
              multiline
              numberOfLines={5}
              style={{ minHeight: 104, textAlignVertical: "top" }}
              maxLength={5000}
            />
            <Input
              label="Starting price (₦)"
              required
              value={price}
              onChangeText={setPrice}
              placeholder="e.g. 15000"
              keyboardType="number-pad"
              error={errors.price}
            />
            <Input
              label="Service area"
              value={location}
              onChangeText={setLocation}
              placeholder="e.g. Abuja (Wuse, Gwarinpa) · callout available"
              icon="location-outline"
            />
            <Input
              label="Search keywords"
              value={keywords}
              onChangeText={setKeywords}
              placeholder="inverter, 24hr callout, installation"
              hint="Comma separated — helps customers find you in search."
            />
          </Panel>

          {providerRequired ? (
            <Panel style={{ gap: spacing.sm }}>
              <SectionHeader title="Service-provider profile needed" />
              <Text style={styles.muted}>{providerRequired}</Text>
              <Text style={styles.muted}>
                Activate it once from your account — it is the same WMPC login, no new marketplace.
              </Text>
              <Button
                title="Become a service provider"
                onPress={() => navigation.navigate("Register", { role: "VENDOR" })}
                style={{ marginTop: spacing.sm }}
              />
            </Panel>
          ) : null}

          {submitError ? <Text style={styles.error}>{submitError}</Text> : null}

          <Button
            title={category ? `Publish in ${category.name}` : "Publish my service"}
            onPress={submit}
            loading={busy}
            disabled={busy}
            fullWidth
            icon="cloud-upload-outline"
          />
          <Text style={styles.footnote}>
            Publishing reuses your WMPC catalogue listing — same account, same checkout, same
            payouts as wmpc.windels.com.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { padding: spacing.md, gap: spacing.md, paddingBottom: 48 },
  muted: { ...typography.small, color: colors.text.secondary, lineHeight: 18 },
  hint: { ...typography.micro, color: colors.text.muted, lineHeight: 15, letterSpacing: 0 },
  footnote: { ...typography.micro, color: colors.text.faint, lineHeight: 15, letterSpacing: 0 },
  error: { ...typography.small, color: colors.danger[600], fontWeight: "600" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: {
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  chipSelected: { borderColor: colors.primary[500], backgroundColor: colors.primary[50] },
  chipText: { ...typography.micro, fontSize: 10, fontWeight: "700", color: colors.text.secondary, letterSpacing: 0 },
  chipTextSelected: { color: colors.primary[700] },
  successRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  successTitle: { ...typography.bodyStrong, fontWeight: "800", color: colors.text.primary },
});
