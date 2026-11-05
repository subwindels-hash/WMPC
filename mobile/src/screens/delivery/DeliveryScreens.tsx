import { Image } from "expo-image";
import React, { useState } from "react";
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import {
  AppHeader,
  Screen,
  Badge,
  Panel,
  ListRow,
  SectionHeader,
} from "../../components/ui/Layout";
import { Button } from "../../components/ui/Button";
import { Input, OptionChips } from "../../components/ui/Input";
import { EmptyState, ErrorState } from "../../components/ui/EmptyState";
import { ListSkeleton } from "../../components/ui/Loading";
import {
  WorkspaceHeader,
  type WorkspaceSection,
} from "../../components/nav/WorkspaceHeader";
import { SectionSwitcher } from "../../components/nav/SectionSwitcher";
import { useAsync } from "../../hooks/useAsync";
import { useToast } from "../../components/feedback/Toast";
import { apiErrorMessage } from "../../api/client";
import {
  DELIVERY_STATUS_FLOW,
  getDriverJobs,
  getShipment,
  updateShipmentStatus,
  uploadProofImage,
  uploadProofOfDelivery,
} from "../../services/delivery.service";
import { useAppSelector } from "../../store";
import { formatMoney, formatDate, formatAddress } from "../../theme/format";
import { shipmentStatusMeta } from "../../utils/orderStatus";
import {
  colors,
  radius,
  shadows,
  spacing,
  typography,
} from "../../theme/tokens";
import type { DeliveryStackParamList } from "../../navigation/types";
import type { Shipment } from "../../types";

type HomeProps = NativeStackScreenProps<DeliveryStackParamList, "DeliveryHome">;
type JobProps = NativeStackScreenProps<DeliveryStackParamList, "DeliveryJob">;

export function DeliveryHomeScreen({ navigation }: HomeProps) {
  const user = useAppSelector((s) => s.auth.user);
  const [menuOpen, setMenuOpen] = useState(false);
  const [filter, setFilter] = useState<string | undefined>();
  const jobs = useAsync(() => getDriverJobs(filter), [filter]);
  const sections: WorkspaceSection[] = [
    {
      key: "jobs",
      label: "Jobs",
      icon: "bicycle-outline",
      onPress: () => {},
      active: true,
    },
    {
      key: "account",
      label: "Account",
      icon: "person-outline",
      onPress: () => navigation.getParent()?.navigate("Tabs" as never),
    },
    {
      key: "home",
      label: "Marketplace",
      icon: "storefront-outline",
      onPress: () => navigation.getParent()?.navigate("Tabs" as never),
    },
  ];

  return (
    <Screen edges={false}>
      <WorkspaceHeader
        title="Delivery hub"
        subtitle={`${user?.firstName ?? "Driver"} · ${jobs.data?.length ?? 0} job(s)`}
        sections={sections}
        onOpenMenu={() => setMenuOpen(true)}
      />
      <SectionSwitcher
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        sections={sections}
        title="Delivery sections"
      />
      <View style={styles.chips}>
        {[undefined, ...DELIVERY_STATUS_FLOW.map((step) => step.value)].map(
          (item) => (
            <Pressable
              key={item ?? "all"}
              onPress={() => setFilter(item)}
              accessibilityRole="button"
              style={[styles.chip, filter === item && styles.chipActive]}
            >
              <Text
                style={[
                  styles.chipText,
                  filter === item && styles.chipTextActive,
                ]}
              >
                {item ? shipmentStatusMeta(item).label : "All jobs"}
              </Text>
            </Pressable>
          ),
        )}
      </View>
      {jobs.loading ? (
        <ListSkeleton rows={6} />
      ) : jobs.error ? (
        <ErrorState message={jobs.error} onRetry={jobs.reload} />
      ) : (
        <FlatList
          data={jobs.data ?? []}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={{
            padding: spacing.lg,
            gap: spacing.sm,
            paddingBottom: 60,
          }}
          refreshing={jobs.refreshing}
          onRefresh={jobs.refresh}
          renderItem={({ item }) => (
            <JobCard
              job={item}
              onPress={() =>
                navigation.navigate("DeliveryJob", { id: item.id })
              }
            />
          )}
          ListEmptyComponent={
            <EmptyState
              icon="bicycle-outline"
              title={
                filter
                  ? "No jobs with this status"
                  : "No delivery jobs assigned"
              }
              message="Assigned shipments appear here. WMPC dispatch assigns jobs from vendor shipments."
              actionLabel={filter ? "Show all jobs" : undefined}
              onAction={filter ? () => setFilter(undefined) : undefined}
            />
          }
        />
      )}
    </Screen>
  );
}

function JobCard({ job, onPress }: { job: Shipment; onPress: () => void }) {
  const meta = shipmentStatusMeta(job.status);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Job ${job.tracking_number}, ${meta.label}`}
      style={styles.card}
    >
      <View
        style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}
      >
        <Text style={styles.tracking}>{job.tracking_number}</Text>
        <Badge label={meta.label} tone={meta.tone} />
      </View>
      <Text style={styles.hint} numberOfLines={2}>
        {formatAddress(job.delivery_address, "Delivery address on job")}
      </Text>
      <Text style={styles.meta}>
        Order {job.order?.order_number ?? job.order_id ?? "—"}
        {job.order?.total_amount
          ? ` · ${formatMoney(job.order.total_amount)}`
          : ""}
      </Text>
      <Ionicons
        name="chevron-forward"
        size={16}
        color={colors.text.faint}
        style={{ position: "absolute", right: spacing.md, top: spacing.md }}
      />
    </Pressable>
  );
}

export function DeliveryJobScreen({ navigation, route }: JobProps) {
  const { id } = route.params;
  const toast = useToast();
  const [status, setStatus] = useState<string>("PICKED_UP");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [proofBusy, setProofBusy] = useState(false);
  const { data, loading, error, reload } = useAsync(
    () => getShipment(id),
    [id],
  );

  React.useEffect(() => {
    if (data?.status) {
      const index = DELIVERY_STATUS_FLOW.findIndex(
        (step) => step.value === data.status,
      );
      const next = DELIVERY_STATUS_FLOW[
        Math.min(index + 1, DELIVERY_STATUS_FLOW.length - 1)
      ]?.value ?? "PICKED_UP";
      setStatus(next === "DELIVERED" ? "" : next);
    }
  }, [data?.status]);

  async function update() {
    setBusy(true);
    try {
      await updateShipmentStatus(id, status, note.trim() || undefined);
      toast.success(`Shipment marked ${shipmentStatusMeta(status).label}`);
      setNote("");
      reload();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not update the shipment"));
    } finally {
      setBusy(false);
    }
  }

  async function uploadProof() {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      toast.info("Camera access is needed for proof of delivery");
      return;
    }
    const picked = await ImagePicker.launchCameraAsync({ quality: 0.7 });
    if (picked.canceled || !picked.assets?.length) return;
    const asset = picked.assets[0];
    setProofBusy(true);
    try {
      const url = await uploadProofImage({
        uri: asset.uri,
        name: asset.fileName ?? `proof-${Date.now()}.jpg`,
        type: asset.mimeType ?? "image/jpeg",
      });
      await uploadProofOfDelivery(id, url);
      toast.success("Proof of delivery uploaded");
      reload();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not upload proof of delivery"));
    } finally {
      setProofBusy(false);
    }
  }

  if (loading) {
    return (
      <Screen edges={false}>
        <AppHeader title="Delivery job" onBack={() => navigation.goBack()} />
        <ListSkeleton rows={6} />
      </Screen>
    );
  }
  if (error || !data) {
    return (
      <Screen edges={false}>
        <AppHeader title="Delivery job" onBack={() => navigation.goBack()} />
        <ErrorState message={error ?? "Job not found"} onRetry={reload} />
      </Screen>
    );
  }

  const meta = shipmentStatusMeta(data.status);
  return (
    <Screen edges={false}>
      <AppHeader
        title={data.tracking_number}
        subtitle={meta.label}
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
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: spacing.sm,
            }}
          >
            <View style={styles.iconWrap}>
              <Ionicons
                name={meta.icon}
                size={20}
                color={colors.primary[700]}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.tracking}>{meta.label}</Text>
              <Text style={styles.hint}>
                Order {data.order?.order_number ?? data.order_id ?? "—"}
              </Text>
            </View>
            <Badge label={data.status} tone={meta.tone} />
          </View>
          <ListRow
            icon="cube-outline"
            title="Pickup"
            subtitle={formatAddress(data.pickup_address, "See vendor address")}
            chevron={false}
          />
          <ListRow
            icon="location-outline"
            title="Delivery"
            subtitle={formatAddress(data.delivery_address, "See order address")}
            chevron={false}
            last
          />
        </Panel>

        <Panel>
          <SectionHeader
            title="Update status"
            subtitle="Completion requires the verified delivery confirmation workflow."
          />
          <View style={{ gap: spacing.md }}>
            <OptionChips
              label="New status"
              value={status}
              onChange={setStatus}
              options={DELIVERY_STATUS_FLOW.filter((step) => step.value !== "DELIVERED").map((step) => ({
                value: step.value,
                label: step.label,
              }))}
            />
            <Input
              label="Note (optional)"
              value={note}
              onChangeText={setNote}
              placeholder="Gate access, failed attempt reason…"
            />
            <Button
              title="Save status"
              onPress={update}
              disabled={!status}
              loading={busy}
              fullWidth
            />
          </View>
        </Panel>

        <Panel>
          <SectionHeader
            title="Proof of delivery"
            subtitle="Required by WMPC for completed deliveries"
          />
          {data.proof_of_delivery_url ? (
            <Image
              source={{ uri: data.proof_of_delivery_url }}
              style={styles.proof}
              contentFit="cover"
            />
          ) : (
            <Text style={styles.hint}>
              No proof uploaded yet. Take a photo at hand-off.
            </Text>
          )}
          <Button
            title={
              data.proof_of_delivery_url
                ? "Replace proof photo"
                : "Take proof photo"
            }
            variant="secondary"
            onPress={uploadProof}
            loading={proofBusy}
            style={{ marginTop: spacing.md }}
            icon="camera-outline"
          />
        </Panel>

        <Panel padded={false}>
          <ListRow
            icon="time-outline"
            title="Updated"
            subtitle={formatDate(data.updated_at ?? data.created_at)}
            chevron={false}
          />
          <ListRow
            icon="call-outline"
            title="Contact WMPC dispatch"
            subtitle="Raise an issue with this job"
            onPress={() =>
              navigation.getParent()?.navigate("Messages" as never)
            }
            last
          />
        </Panel>
        <Text style={styles.hint}>
          Deliveries are recorded on the shipment record the customer tracks in
          the app.
        </Text>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    padding: spacing.md,
  },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
  },
  chipActive: {
    backgroundColor: colors.chrome[900],
    borderColor: colors.chrome[900],
  },
  chipText: {
    ...typography.small,
    color: colors.text.secondary,
    fontWeight: "600",
  },
  chipTextActive: { color: "#fff" },
  card: {
    padding: spacing.md,
    gap: 3,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    ...shadows.card,
  },
  tracking: {
    ...typography.body,
    fontWeight: "800",
    color: colors.text.primary,
    flexShrink: 1,
  },
  hint: { ...typography.small, color: colors.text.muted, lineHeight: 16 },
  meta: { ...typography.small, color: colors.text.faint },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.primary[50],
    alignItems: "center",
    justifyContent: "center",
  },
  proof: {
    width: "100%",
    height: 180,
    borderRadius: radius.md,
    marginTop: spacing.sm,
  },
});
