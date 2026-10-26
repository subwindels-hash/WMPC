import React, { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import {
  AppHeader,
  Screen,
  Panel,
  ListRow,
  Badge,
  SectionHeader,
  InlineSpinner,
} from "../../components/ui/Layout";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { ErrorState } from "../../components/ui/EmptyState";
import { trackShipment } from "../../services/orders.service";
import { SHIPMENT_FLOW, shipmentStatusMeta } from "../../utils/orderStatus";
import { formatDate, formatAddress } from "../../theme/format";
import { colors, radius, spacing, typography } from "../../theme/tokens";
import type { RootStackParamList } from "../../navigation/types";
import type { Shipment } from "../../types";

type Props = NativeStackScreenProps<RootStackParamList, "TrackOrder">;

export function TrackOrderScreen({ navigation, route }: Props) {
  const [number, setNumber] = useState(route.params?.number ?? "");
  const [shipment, setShipment] = useState<Shipment | null>(null);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function lookup() {
    if (!number.trim()) {
      setError("Enter the tracking number from your order");
      return;
    }
    setLoading(true);
    setError(null);
    setSearched(true);
    try {
      const result = await trackShipment(number.trim());
      setShipment(result);
      if (!result)
        setError(
          "No shipment matches that tracking number yet. It can take a moment after dispatch.",
        );
    } catch {
      setError("Tracking is unavailable right now. Try again in a moment.");
    } finally {
      setLoading(false);
    }
  }

  React.useEffect(() => {
    if (route.params?.number) void lookup();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const meta = shipmentStatusMeta(shipment?.status);
  const stepIndex = SHIPMENT_FLOW.indexOf(
    (shipment?.status ?? "").toUpperCase() as (typeof SHIPMENT_FLOW)[number],
  );

  return (
    <Screen edges={false}>
      <AppHeader
        title="Track a delivery"
        subtitle="Public WMPC shipment tracking"
        onBack={() => navigation.goBack()}
      />
      <ScrollView
        contentContainerStyle={{
          padding: spacing.lg,
          gap: spacing.lg,
          paddingBottom: 60,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <Panel>
          <SectionHeader
            title="Tracking number"
            subtitle="Found on your order confirmation"
          />
          <View style={{ gap: spacing.md }}>
            <Input
              label="Tracking number"
              value={number}
              onChangeText={setNumber}
              autoCapitalize="characters"
              placeholder="e.g. WMPC-123456"
              icon="barcode-outline"
              onSubmitEditing={lookup}
              returnKeyType="search"
            />
            <Button
              title="Track shipment"
              onPress={lookup}
              loading={loading}
              fullWidth
              icon="search-outline"
            />
          </View>
        </Panel>

        {loading ? <InlineSpinner label="Looking up your shipment…" /> : null}

        {!loading && shipment ? (
          <>
            <Panel>
              <View style={styles.head}>
                <View style={styles.icon}>
                  <Ionicons
                    name={meta.icon}
                    size={22}
                    color={colors.primary[700]}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.number}>{shipment.tracking_number}</Text>
                  <Text style={styles.sub}>
                    Order {shipment.order?.order_number ?? shipment.order_id}
                  </Text>
                </View>
                <Badge label={meta.label} tone={meta.tone} />
              </View>
              {shipment.status !== "CANCELLED" &&
              shipment.status !== "FAILED" ? (
                <View style={styles.timeline}>
                  {SHIPMENT_FLOW.map((step, index) => {
                    const done = stepIndex >= index;
                    return (
                      <View key={step} style={styles.step}>
                        <View
                          style={[
                            styles.dot,
                            done && {
                              backgroundColor: colors.primary[600],
                              borderColor: colors.primary[600],
                            },
                          ]}
                        >
                          {done ? (
                            <Ionicons name="checkmark" size={10} color="#fff" />
                          ) : null}
                        </View>
                        <Text
                          style={[
                            styles.stepLabel,
                            done && {
                              color: colors.text.primary,
                              fontWeight: "700",
                            },
                          ]}
                        >
                          {shipmentStatusMeta(step).label}
                        </Text>
                        {index < SHIPMENT_FLOW.length - 1 ? (
                          <View
                            style={[
                              styles.line,
                              done && { backgroundColor: colors.primary[200] },
                            ]}
                          />
                        ) : null}
                      </View>
                    );
                  })}
                </View>
              ) : null}
            </Panel>

            <Panel padded={false}>
              {shipment.pickup_address ? (
                <ListRow
                  icon="cube-outline"
                  title="Pickup"
                  subtitle={formatAddress(shipment.pickup_address)}
                  chevron={false}
                />
              ) : null}
              {shipment.delivery_address ? (
                <ListRow
                  icon="home-outline"
                  title="Delivery"
                  subtitle={formatAddress(shipment.delivery_address)}
                  chevron={false}
                />
              ) : null}
              <ListRow
                icon="calendar-outline"
                title="Last update"
                subtitle={formatDate(
                  shipment.updated_at ?? shipment.created_at,
                )}
                chevron={false}
                last
              />
            </Panel>

            {shipment.order_id ? (
              <Button
                title="Open order details"
                variant="secondary"
                onPress={() =>
                  navigation.navigate("OrderDetail", {
                    id: Number(shipment.order_id),
                  })
                }
              />
            ) : null}
          </>
        ) : null}

        {!loading && searched && !shipment && error ? (
          <ErrorState
            title="Shipment not found"
            message={error}
            onRetry={lookup}
          />
        ) : null}

        {!searched && !loading ? (
          <Panel>
            <Text style={styles.hint}>
              Tracking is public: anyone with the tracking number can see the
              shipment status. Sign in to see tracking numbers for all your
              orders in one place.
            </Text>
          </Panel>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingBottom: spacing.md,
  },
  icon: {
    width: 44,
    height: 44,
    borderRadius: radius.lg,
    backgroundColor: colors.primary[50],
    alignItems: "center",
    justifyContent: "center",
  },
  number: { ...typography.subtitle, color: colors.text.primary },
  sub: { ...typography.small, color: colors.text.muted },
  timeline: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingTop: spacing.sm,
  },
  step: { alignItems: "center", flex: 1, gap: 4 },
  dot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  stepLabel: {
    ...typography.micro,
    color: colors.text.muted,
    textAlign: "center",
    letterSpacing: 0,
    fontWeight: "600",
  },
  line: {
    position: "absolute",
    top: 8,
    left: "60%",
    right: "-40%",
    height: 2,
    backgroundColor: colors.border,
    zIndex: -1,
  },
  hint: { ...typography.caption, color: colors.text.muted, lineHeight: 18 },
});
