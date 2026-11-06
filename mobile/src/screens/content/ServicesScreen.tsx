import React, { useCallback, useMemo, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { AppHeader, Panel, Screen, SectionHeader } from "../../components/ui/Layout";
import { Loading } from "../../components/ui/Loading";
import { Button } from "../../components/ui/Button";
import { colors, radius, spacing, typography } from "../../theme/tokens";
import { formatMoney } from "../../theme/format";
import { useAsync } from "../../hooks/useAsync";
import { useAppSelector } from "../../store";
import { apiErrorMessage } from "../../api/client";
import {
  listServiceCatalog,
  productLabel,
  purchaseService,
  quoteService,
  serviceCategory,
  type NigerianCatalogEntry,
  type QuoteResult,
} from "../../services/nigerianServices.service";
import type { RootStackParamList } from "../../navigation/types";
import { OTHER_SERVICES } from "../../components/home/sections/data";

type Props = NativeStackScreenProps<RootStackParamList, "Services">;

function iconFor(serviceType: string) {
  const tile = OTHER_SERVICES.find((item) => item.type === serviceType);
  return tile?.icon ?? "🛠️";
}

function newIdempotencyKey() {
  return `svc-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Other services — the destination behind the home page's
 * "Other services" rail. Real catalog, real authoritative quotes, real wallet
 * purchase; nothing here is simulated.
 */
export function ServicesScreen({ navigation, route }: Props) {
  const initialType = route.params?.type;
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const currency = useAppSelector((state) => state.prefs.currency);
  const catalog = useAsync(listServiceCatalog, []);
  const [selected, setSelected] = useState<NigerianCatalogEntry | null>(null);

  const entries = useMemo(() => catalog.data ?? [], [catalog.data]);
  const active = useMemo(() => {
    if (selected) return selected;
    if (!initialType) return null;
    const wanted = initialType.toUpperCase();
    return entries.find((entry) => entry.service_type === wanted) ?? null;
  }, [entries, initialType, selected]);

  const grouped = useMemo(() => {
    const map = new Map<string, NigerianCatalogEntry[]>();
    for (const entry of entries) {
      const key = serviceCategory(entry);
      map.set(key, [...(map.get(key) ?? []), entry]);
    }
    return Array.from(map.entries());
  }, [entries]);

  const open = useCallback((entry: NigerianCatalogEntry | null) => {
    setSelected(entry);
  }, []);

  return (
    <Screen edges={false}>
      <AppHeader
        title={active ? active.label : "Other services"}
        subtitle={active ? "Other services" : "Digital, professional, local and specialised services"}
        onBack={() =>
          active && !initialType ? open(null) : navigation.goBack()
        }
      />
      <ScrollView contentContainerStyle={styles.body}>
        {active ? (
          <ServicePurchaseForm
            key={active.id}
            entry={active}
            currency={currency}
            isAuthenticated={isAuthenticated}
            onSignIn={() => navigation.navigate("Auth")}
            onDone={() => navigation.goBack()}
          />
        ) : catalog.loading ? (
          <View style={styles.loading}>
            <Loading label="Loading services…" />
          </View>
        ) : catalog.error && !entries.length ? (
          <Panel>
            <SectionHeader title="Services are unavailable" />
            <Text style={styles.muted}>{catalog.error}</Text>
            <Button
              title="Try again"
              variant="secondary"
              onPress={catalog.reload}
              style={{ marginTop: spacing.md }}
            />
          </Panel>
        ) : entries.length === 0 ? (
          <Panel>
            <SectionHeader title="No services published" />
            <Text style={styles.muted}>
              This marketplace has no enabled services yet. They appear here as
              soon as an administrator or vendor publishes them.
            </Text>
          </Panel>
        ) : (
          grouped.map(([category, items]) => (
            <Panel key={category}>
              <SectionHeader
                title={category.charAt(0).toUpperCase() + category.slice(1)}
                subtitle={`${items.length} service${items.length === 1 ? "" : "s"}`}
              />
              <View style={{ gap: spacing.sm }}>
                {items.map((entry) => (
                  <Pressable
                    key={entry.id}
                    onPress={() => open(entry)}
                    accessibilityRole="button"
                    accessibilityLabel={`Open ${entry.label}`}
                    style={styles.serviceRow}
                  >
                    <Text style={styles.serviceIcon}>{iconFor(entry.service_type)}</Text>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.serviceLabel} numberOfLines={1}>
                        {entry.label}
                      </Text>
                      <Text style={styles.serviceMeta} numberOfLines={1}>
                        {entry.config?.destinationLabel ?? "Destination"} ·{" "}
                        {entry.provider}
                      </Text>
                    </View>
                    <Ionicons
                      name="chevron-forward"
                      size={16}
                      color={colors.text.faint}
                    />
                  </Pressable>
                ))}
              </View>
            </Panel>
          ))
        )}
      </ScrollView>
    </Screen>
  );
}

function ServicePurchaseForm({
  entry,
  currency,
  isAuthenticated,
  onSignIn,
  onDone,
}: {
  entry: NigerianCatalogEntry;
  currency: string;
  isAuthenticated: boolean;
  onSignIn: () => void;
  onDone: () => void;
}) {
  const config = entry.config ?? {};
  const products = config.products ?? [];
  const [destination, setDestination] = useState("");
  const [productCode, setProductCode] = useState<string>(
    products.length === 1 ? products[0].code : "",
  );
  const [amount, setAmount] = useState<string>(
    config.fixedAmount ? String(config.fixedAmount) : "",
  );
  const [units, setUnits] = useState("");
  const [quote, setQuote] = useState<QuoteResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [order, setOrder] = useState<{ id?: number; status?: string } | null>(null);

  const needsProduct = config.productCodeRequired === true || products.length > 1;
  const minAmount = Number(config.minAmount ?? 0);
  const maxAmount = Number(config.maxAmount ?? 20_000_000);
  const amountValue = Number(amount);
  const amountValid =
    config.fixedAmount !== undefined ||
    (Number.isFinite(amountValue) &&
      amountValue > 0 &&
      amountValue >= minAmount &&
      amountValue <= maxAmount);
  const canQuote =
    destination.trim().length > 0 &&
    (!needsProduct || productCode.length > 0) &&
    amountValid;

  async function requestQuote() {
    if (!canQuote || busy) return;
    setBusy(true);
    setError("");
    setOrder(null);
    try {
      const result = await quoteService({
        catalogId: entry.id,
        serviceType: entry.service_type,
        productCode: productCode || undefined,
        destination: destination.trim(),
        amount: config.fixedAmount !== undefined ? undefined : amountValue,
      });
      setQuote(result);
    } catch (cause) {
      setQuote(null);
      setError(apiErrorMessage(cause, "The quote could not be calculated."));
    } finally {
      setBusy(false);
    }
  }

  async function pay() {
    if (!quote || busy || !isAuthenticated) return;
    setBusy(true);
    setError("");
    try {
      const result = await purchaseService(
        {
          catalogId: entry.id,
          serviceType: entry.service_type,
          productCode: productCode || undefined,
          destination: destination.trim(),
          amount: config.fixedAmount !== undefined ? undefined : amountValue,
          units: units.trim() || undefined,
        },
        newIdempotencyKey(),
      );
      setOrder({
        id: Number(result.orderId ?? result.id ?? 0) || undefined,
        status: typeof result.status === "string" ? result.status : undefined,
      });
    } catch (cause) {
      setError(apiErrorMessage(cause, "The purchase could not be completed."));
    } finally {
      setBusy(false);
    }
  }

  if (order) {
    return (
      <Panel>
        <SectionHeader title="Purchase submitted" />
        <Text style={styles.muted}>
          {entry.label} for {destination}
          {order.id ? ` · order #${order.id}` : ""} was submitted to{" "}
          {entry.provider}.
        </Text>
        {order.status ? (
          <Text style={styles.status}>Status: {order.status}</Text>
        ) : null}
        <Text style={[styles.muted, { marginTop: spacing.sm }]}>
          This purchase is recorded against your WMPC account.
        </Text>
        <Button title="Done" onPress={onDone} style={{ marginTop: spacing.md }} />
      </Panel>
    );
  }

  return (
    <>
      <Panel>
        <SectionHeader title={entry.label} subtitle={`Provided by ${entry.provider}`} />
        <View style={{ gap: spacing.md }}>
          <View style={{ gap: 5 }}>
            <Text style={styles.fieldLabel}>
              {(config.destinationLabel ?? "Destination").toUpperCase()} *
            </Text>
            <TextInput
              value={destination}
              onChangeText={(value) => {
                setDestination(value);
                setQuote(null);
              }}
              placeholder={config.destinationLabel ?? "Destination"}
              placeholderTextColor={colors.text.faint}
              autoCapitalize="none"
              accessibilityLabel={config.destinationLabel ?? "Destination"}
              style={styles.input}
            />
          </View>

          {products.length > 1 ? (
            <View style={{ gap: 6 }}>
              <Text style={styles.fieldLabel}>
                {(config.productCodeLabel ?? "Option").toUpperCase()}
                {config.productCodeRequired ? " *" : ""}
              </Text>
              <View style={styles.chipWrap}>
                {products.map((product) => {
                  const active = productCode === product.code;
                  return (
                    <Pressable
                      key={product.code}
                      onPress={() => {
                        setProductCode(product.code);
                        if (product.amount != null) setAmount(String(product.amount));
                        setQuote(null);
                      }}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      accessibilityLabel={productLabel(entry, product.code)}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {productLabel(entry, product.code)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}

          {config.fixedAmount !== undefined ? (
            <Text style={styles.fixedAmount}>
              Amount: {formatMoney(Number(config.fixedAmount), currency)}
            </Text>
          ) : (
            <View style={{ gap: 5 }}>
              <Text style={styles.fieldLabel}>AMOUNT ({currency}) *</Text>
              <TextInput
                value={amount}
                onChangeText={(value) => {
                  setAmount(value.replace(/[^0-9.]/g, ""));
                  setQuote(null);
                }}
                placeholder={
                  minAmount ? `Minimum ${formatMoney(minAmount, currency)}` : "Amount"
                }
                keyboardType="numeric"
                placeholderTextColor={colors.text.faint}
                accessibilityLabel="Amount"
                style={styles.input}
              />
              {amount && !amountValid ? (
                <Text style={styles.fieldError}>
                  Enter an amount between {formatMoney(minAmount, currency)} and{" "}
                  {formatMoney(maxAmount, currency)}.
                </Text>
              ) : null}
            </View>
          )}

          <View style={{ gap: 5 }}>
            <Text style={styles.fieldLabel}>UNITS / NOTE (OPTIONAL)</Text>
            <TextInput
              value={units}
              onChangeText={setUnits}
              placeholder="e.g. 1 month, 2 tickets"
              placeholderTextColor={colors.text.faint}
              accessibilityLabel="Units or note"
              style={styles.input}
            />
          </View>

          <Button
            title={busy ? "Checking price…" : "Get price"}
            onPress={requestQuote}
            disabled={!canQuote || busy}
          />
          {error ? <Text style={styles.error}>{error}</Text> : null}
        </View>
      </Panel>

      {quote ? (
        <Panel>
          <SectionHeader title="Price check" subtitle="Authoritative quote from WMPC" />
          <View style={{ gap: 5 }}>
            <QuoteRow label="Face value" value={formatMoney(quote.quote.faceValue, quote.quote.currency)} />
            <QuoteRow
              label={`Service fee (${quote.quote.markupPercent}%)`}
              value={formatMoney(quote.quote.markupAmount, quote.quote.currency)}
            />
            <QuoteRow
              label="You pay"
              value={formatMoney(quote.quote.chargeAmount, quote.quote.currency)}
              strong
            />
          </View>
          {isAuthenticated ? (
            <Button
              title={busy ? "Paying…" : `Pay ${formatMoney(quote.quote.chargeAmount, quote.quote.currency)} from wallet`}
              onPress={pay}
              disabled={busy}
              style={{ marginTop: spacing.md }}
            />
          ) : (
            <>
              <Text style={[styles.muted, { marginTop: spacing.md }]}>
                Sign in to pay for this service from your WMPC wallet.
              </Text>
              <Button
                title="Sign in to continue"
                onPress={onSignIn}
                style={{ marginTop: spacing.sm }}
              />
            </>
          )}
        </Panel>
      ) : null}
    </>
  );
}

function QuoteRow({
  label,
  value,
  strong,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <View style={styles.quoteRow}>
      <Text style={[styles.quoteLabel, strong && styles.quoteStrong]}>{label}</Text>
      <Text style={[styles.quoteValue, strong && styles.quoteStrong]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { padding: spacing.md, gap: spacing.md, paddingBottom: 60 },
  loading: { paddingVertical: 60, alignItems: "center" },
  muted: { ...typography.caption, color: colors.text.muted, lineHeight: 19 },
  status: {
    ...typography.caption,
    fontWeight: "700",
    color: colors.primary[800],
    marginTop: spacing.sm,
  },
  serviceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: 11,
    backgroundColor: colors.surface,
  },
  serviceIcon: { fontSize: 19 },
  serviceLabel: { ...typography.bodyStrong, color: colors.text.primary },
  serviceMeta: { ...typography.micro, color: colors.text.muted, letterSpacing: 0 },
  fieldLabel: {
    ...typography.micro,
    fontSize: 9,
    letterSpacing: 0.8,
    fontWeight: "800",
    color: colors.text.muted,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.silver[300],
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 11,
    ...typography.caption,
    color: colors.text.primary,
  },
  fieldError: { ...typography.micro, color: "#b91c1c", letterSpacing: 0 },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    backgroundColor: colors.surface,
  },
  chipActive: { backgroundColor: colors.primary[700], borderColor: colors.primary[700] },
  chipText: { ...typography.small, fontWeight: "700", color: colors.text.secondary },
  chipTextActive: { color: "#ffffff" },
  fixedAmount: { ...typography.caption, fontWeight: "700", color: colors.text.primary },
  error: { ...typography.small, color: "#b91c1c" },
  quoteRow: { flexDirection: "row", justifyContent: "space-between", gap: spacing.md },
  quoteLabel: { ...typography.caption, color: colors.text.muted },
  quoteValue: { ...typography.caption, color: colors.text.primary, fontWeight: "600" },
  quoteStrong: { fontWeight: "800", color: colors.text.primary, fontSize: 15 },
});
