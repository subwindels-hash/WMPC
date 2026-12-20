import React, { useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { AppHeader, Badge, Panel, Screen, SectionHeader } from "../../components/ui/Layout";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { EmptyState } from "../../components/ui/EmptyState";
import { ListSkeleton } from "../../components/ui/Loading";
import { useAsync } from "../../hooks/useAsync";
import { useToast } from "../../components/feedback/Toast";
import { apiErrorMessage } from "../../api/client";
import { useAppSelector } from "../../store";
import { formatMoney } from "../../theme/format";
import { colors, spacing, typography } from "../../theme/tokens";
import type { RootStackParamList } from "../../navigation/types";
import {
  confirmServiceOrderPayment,
  gatewayCheckoutService,
  listMyServiceOrders,
  listServiceCatalog,
  pollServiceOrder,
  purchaseService,
  quoteService,
  resumeServiceOrderFulfilment,
  type NigerianCatalogEntry,
  type QuoteResult,
  type ServiceOrderRecord,
} from "../../services/nigerianServices.service";

type Props = NativeStackScreenProps<RootStackParamList, "ServiceMarketplace">;

// ============================================================================
// Service marketplace checkout (/services parity) — the catalog the Telegram
// and WhatsApp bots sell from, purchasable in-app: quote → wallet purchase or
// gateway checkout → order poll / payment confirm / resume.
// ============================================================================

function orderStatusBadge(status?: string): string {
  return (status ?? "PENDING").replaceAll("_", " ");
}

function orderAmount(order: ServiceOrderRecord): string {
  const amount = Number(order.charge_amount ?? order.chargeAmount ?? 0);
  return formatMoney(amount, order.currency ?? "NGN");
}

export function ServiceMarketplaceScreen(_props: Props) {
  const toast = useToast();
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const [selected, setSelected] = useState<NigerianCatalogEntry | null>(null);
  const [productCode, setProductCode] = useState("");
  const [destination, setDestination] = useState("");
  const [amountNaira, setAmountNaira] = useState("");
  const [quote, setQuote] = useState<QuoteResult | null>(null);
  const [busy, setBusy] = useState(false);

  const catalog = useAsync(listServiceCatalog, []);
  const orders = useAsync(() => (isAuthenticated ? listMyServiceOrders() : Promise.resolve([])), [isAuthenticated]);

  const selectedProduct = useMemo(
    () => selected?.config?.products?.find((p) => p.code === productCode),
    [selected, productCode],
  );

  const canQuote = useMemo(() => {
    if (!selected) return false;
    if (selected.config?.productCodeRequired && !productCode) return false;
    if (selected.provider !== "paystack") return Boolean(destination.trim());
    return destination.trim() && Number(amountNaira) > 0;
  }, [selected, productCode, destination, amountNaira]);

  async function handleQuote() {
    if (!selected || !canQuote) return;
    setBusy(true);
    setQuote(null);
    try {
      const input: Parameters<typeof quoteService>[0] = {
        catalogId: selected.id,
        serviceType: selected.service_type,
        productCode: productCode || undefined,
        destination: destination.trim(),
      };
      if (selected.provider === "paystack") {
        input.amount = Number(amountNaira) || selectedProduct?.amount || 0;
        input.destination = `wallet:${destination.trim()}`;
      }
      const result = await quoteService(input);
      setQuote(result);
    } catch (err) {
      toast.show(apiErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  }

  async function purchase(funding: "wallet" | "gateway") {
    if (!selected) return;
    setBusy(true);
    try {
      const input = {
        catalogId: selected.id,
        serviceType: selected.service_type,
        productCode: productCode || undefined,
        destination:
          selected.provider === "paystack" ? `wallet:${destination.trim()}` : destination.trim(),
        ...(selected.provider === "paystack"
          ? { amount: Number(amountNaira) || selectedProduct?.amount || 0 }
          : {}),
      };
      const key = `m-${selected.id}-${Date.now()}`;
      const result =
        funding === "wallet"
          ? await purchaseService(input, key)
          : await gatewayCheckoutService(input, key);
      toast.show(funding === "wallet" ? "Purchase complete" : "Checkout started", "success");
      setSelected(null);
      setQuote(null);
      setDestination("");
      setAmountNaira("");
      orders.reload();
      void result;
    } catch (err) {
      toast.show(apiErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  }

  async function orderAction(order: ServiceOrderRecord, action: "poll" | "confirm" | "resume") {
    setBusy(true);
    try {
      const fn =
        action === "poll" ? pollServiceOrder : action === "confirm" ? confirmServiceOrderPayment : resumeServiceOrderFulfilment;
      await fn(order.id);
      toast.show(
        action === "poll" ? "Provider status updated" : action === "confirm" ? "Payment checked" : "Fulfilment resumed",
        "success",
      );
      orders.reload();
    } catch (err) {
      toast.show(apiErrorMessage(err), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen edges={false}>
      <AppHeader title="Services" />
      <ScrollView contentContainerStyle={styles.content}>
        <SectionHeader title="Catalog" subtitle="Airtime, data, bills and more" />
        {catalog.loading && !catalog.data ? (
          <ListSkeleton rows={4} />
        ) : (catalog.data?.length ?? 0) === 0 ? (
          <EmptyState title="No services available" message="Check back soon." />
        ) : (
          catalog.data!.map((entry) => (
            <Panel
              key={entry.id}
              style={
                selected?.id === entry.id
                  ? { ...styles.entry, borderColor: colors.primary[600] }
                  : styles.entry
              }
            >
              <View style={styles.entryHeader}>
                <Text style={styles.entryLabel}>{entry.label}</Text>
                <Badge label={entry.provider.toUpperCase()} />
              </View>
              <Text style={styles.entryMeta}>
                {entry.service_type} ·{" "}
                {entry.config?.fixedAmount ? formatMoney(entry.config.fixedAmount) : "variable amount"}
              </Text>
              <Button
                title={selected?.id === entry.id ? "Selected" : "Buy"}
                variant={selected?.id === entry.id ? "primary" : "secondary"}
                size="sm"
                onPress={() => {
                  setSelected(entry);
                  setProductCode("");
                  setQuote(null);
                }}
              />
            </Panel>
          ))
        )}

        {selected ? (
          <Panel style={styles.checkout}>
            <SectionHeader title={`Buy ${selected.label}`} />
            {(selected.config?.products?.length ?? 0) > 0 ? (
              <View style={styles.chips}>
                {selected.config!.products!.map((product) => (
                  <Button
                    key={product.code}
                    title={product.label ?? product.code}
                    variant={productCode === product.code ? "primary" : "secondary"}
                    size="sm"
                    onPress={() => {
                      setProductCode(product.code);
                      setQuote(null);
                      if (product.amount) setAmountNaira(String(product.amount));
                    }}
                  />
                ))}
              </View>
            ) : null}
            <Input
              label={selected.provider === "paystack" ? "Wallet email" : "Phone / account"}
              value={destination}
              onChangeText={setDestination}
              placeholder={selected.provider === "paystack" ? "wallet@example.com" : "Recipient"}
              autoCapitalize="none"
            />
            {selected.provider === "paystack" ? (
              <Input
                label="Amount (₦)"
                value={amountNaira}
                onChangeText={setAmountNaira}
                placeholder="2000"
                keyboardType="numeric"
              />
            ) : null}
            {quote ? (
              <Panel style={styles.quote}>
                <Text style={styles.quoteText}>
                  Total: {formatMoney(quote.quote.chargeAmount, quote.quote.currency)}
                </Text>
              </Panel>
            ) : null}
            <View style={styles.row}>
              <Button
                title={busy ? "…" : "Get quote"}
                variant="secondary"
                onPress={handleQuote}
                disabled={!canQuote || busy}
                style={styles.flex}
              />
              <Button
                title="Pay with wallet"
                onPress={() => purchase("wallet")}
                disabled={!quote || busy || !isAuthenticated}
                style={styles.flex}
              />
            </View>
            <Button
              title="Pay with card / bank"
              variant="secondary"
              onPress={() => purchase("gateway")}
              disabled={!quote || busy || !isAuthenticated}
            />
            {!isAuthenticated ? <Text style={styles.hint}>Sign in to purchase.</Text> : null}
          </Panel>
        ) : null}

        <SectionHeader title="My orders" />
        {!isAuthenticated ? (
          <EmptyState title="Sign in to see your orders" message="Your service purchases appear here." />
        ) : orders.loading && !orders.data ? (
          <ListSkeleton rows={3} />
        ) : (orders.data?.length ?? 0) === 0 ? (
          <EmptyState title="No orders yet" message="Services you buy appear here." />
        ) : (
          orders.data!.map((order) => (
            <Panel key={order.id} style={styles.order}>
              <View style={styles.entryHeader}>
                <Text style={styles.orderLabel}>
                  {String(order.label ?? order.service_type ?? order.serviceType ?? `Order #${order.id}`)}
                </Text>
                <Badge label={orderStatusBadge(order.status)} />
              </View>
              <Text style={styles.entryMeta}>{orderAmount(order)}</Text>
              <View style={styles.row}>
                <Button title="Poll" variant="secondary" size="sm" onPress={() => orderAction(order, "poll")} disabled={busy} style={styles.flex} />
                <Button title="Confirm pay" variant="secondary" size="sm" onPress={() => orderAction(order, "confirm")} disabled={busy} style={styles.flex} />
                <Button title="Resume" variant="secondary" size="sm" onPress={() => orderAction(order, "resume")} disabled={busy} style={styles.flex} />
              </View>
            </Panel>
          ))
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl },
  entry: { gap: spacing.sm },
  entrySelected: { borderColor: colors.primary[600] },
  entryHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  entryLabel: { ...typography.subtitle, color: colors.text.primary, flex: 1 },
  entryMeta: { ...typography.caption, color: colors.text.muted },
  checkout: { gap: spacing.sm },
  quote: { padding: spacing.sm },
  quoteText: { ...typography.label, color: colors.text.primary },
  row: { flexDirection: "row", gap: spacing.sm },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  flex: { flex: 1 },
  hint: { ...typography.caption, color: colors.text.muted },
  order: { gap: spacing.sm },
  orderLabel: { ...typography.label, color: colors.text.primary, flex: 1 },
});
