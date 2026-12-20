import React, { useState } from "react";
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import {
  AppHeader,
  Screen,
  Badge,
  Panel,
  ListRow,
  SectionHeader,
  InlineSpinner,
  Divider,
} from "../../components/ui/Layout";
import { Button } from "../../components/ui/Button";
import { Input, TextArea, OptionChips } from "../../components/ui/Input";
import { BottomSheet } from "../../components/ui/Sheet";
import { StatTile } from "../../components/ui/Card";
import { EmptyState, ErrorState } from "../../components/ui/EmptyState";
import { ListSkeleton } from "../../components/ui/Loading";
import {
  WorkspaceHeader,
  type WorkspaceSection,
} from "../../components/nav/WorkspaceHeader";
import { SectionSwitcher } from "../../components/nav/SectionSwitcher";
import { useAsync } from "../../hooks/useAsync";
import { usePagedList } from "../../hooks/usePagedList";
import { useToast } from "../../components/feedback/Toast";
import { apiErrorMessage } from "../../api/client";
import {
  approveRefund,
  createAnnouncement,
  deleteFeatureFlag,
  dispatchAnnouncement,
  escalateSupportTicket,
  getAdminStats,
  getConfiguration,
  getAuditLog,
  getOperationsOverview,
  getPayoutReport,
  getRevenueReport,
  getSupportQueue,
  getTaxReport,
  listAllAnnouncements,
  listFeatureFlags,
  listRefunds,
  listUsers,
  rejectRefund,
  saveFeatureFlag,
  setAnnouncementStatus,
  toggleFeatureFlag,
  updateConfigurationSetting,
  updateSupportTicket,
  updateUserRole,
  updateUserStatus,
  type SuperAdminSetting,
} from "../../services/admin.service";
import { useAppSelector } from "../../store";
import { formatMoney, formatDate, humanise, timeAgo } from "../../theme/format";
import {
  colors,
  radius,
  shadows,
  spacing,
  typography,
} from "../../theme/tokens";
import type { AdminStackParamList } from "../../navigation/types";
import type { User } from "../../types";

type HomeProps = NativeStackScreenProps<AdminStackParamList, "AdminHome">;
type UsersProps = NativeStackScreenProps<AdminStackParamList, "AdminUsers">;
type UserProps = NativeStackScreenProps<AdminStackParamList, "AdminUserDetail">;
type RefundsProps = NativeStackScreenProps<AdminStackParamList, "AdminRefunds">;
type SupportProps = NativeStackScreenProps<AdminStackParamList, "AdminSupport">;
type FlagsProps = NativeStackScreenProps<
  AdminStackParamList,
  "AdminFeatureFlags"
>;
type AnnouncementsProps = NativeStackScreenProps<
  AdminStackParamList,
  "AdminAnnouncements"
>;
type ReportsProps = NativeStackScreenProps<AdminStackParamList, "AdminReports">;

const ADMIN_ROLES = [
  "CUSTOMER",
  "VENDOR",
  "DELIVERY",
  "CONTROL_ADMIN",
  "ADMIN",
  "SUPER_ADMIN",
];

function adminSections(
  navigation: { navigate: (screen: string) => void },
  active: string,
): WorkspaceSection[] {
  return [
    {
      key: "home",
      label: "Overview",
      icon: "speedometer-outline",
      onPress: () => navigation.navigate("AdminHome"),
      active: active === "home",
    },
    {
      key: "users",
      label: "Users",
      icon: "people-outline",
      onPress: () => navigation.navigate("AdminUsers"),
      active: active === "users",
    },
    {
      key: "refunds",
      label: "Refunds",
      icon: "return-down-back-outline",
      onPress: () => navigation.navigate("AdminRefunds"),
      active: active === "refunds",
    },
    {
      key: "support",
      label: "Support",
      icon: "headset-outline",
      onPress: () => navigation.navigate("AdminSupport"),
      active: active === "support",
    },
    {
      key: "flags",
      label: "Feature flags",
      icon: "toggle-outline",
      onPress: () => navigation.navigate("AdminFeatureFlags"),
      active: active === "flags",
    },
    {
      key: "announcements",
      label: "Announcements",
      icon: "megaphone-outline",
      onPress: () => navigation.navigate("AdminAnnouncements"),
      active: active === "announcements",
    },
    {
      key: "reports",
      label: "Reports",
      icon: "stats-chart-outline",
      onPress: () => navigation.navigate("AdminReports"),
      active: active === "reports",
    },
    {
      key: "config",
      label: "API configuration",
      icon: "options-outline",
      onPress: () => navigation.navigate("AdminConfiguration"),
      active: active === "config",
    },
  ];
}

export function AdminHomeScreen({ navigation }: HomeProps) {
  const user = useAppSelector((s) => s.auth.user);
  const [menuOpen, setMenuOpen] = useState(false);
  const stats = useAsync(getAdminStats, []);
  const operations = useAsync(getOperationsOverview, []);
  const sections = adminSections(navigation as never, "home");

  const ops = operations.data ?? {};

  return (
    <Screen edges={false}>
      <WorkspaceHeader
        title={
          user?.roleName === "SUPER_ADMIN" ? "Super Admin" : "Admin workspace"
        }
        subtitle={`${user?.roleName ?? "Admin"} · platform operations`}
        sections={sections}
        onOpenMenu={() => setMenuOpen(true)}
        accent={colors.chrome[950]}
      />
      <SectionSwitcher
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        sections={sections}
        title="Admin sections"
      />
      <ScrollView
        contentContainerStyle={{
          padding: spacing.lg,
          gap: spacing.lg,
          paddingBottom: 60,
        }}
      >
        {stats.loading ? (
          <ListSkeleton rows={3} />
        ) : stats.error ? (
          <ErrorState message={stats.error} onRetry={stats.reload} />
        ) : (
          <View style={styles.statGrid}>
            <StatTile
              icon="people-outline"
              label="Total users"
              value={String(stats.data?.totalUsers ?? 0)}
              tone="primary"
            />
            <StatTile
              icon="person-outline"
              label="Customers"
              value={String(stats.data?.totalCustomers ?? 0)}
            />
            <StatTile
              icon="storefront-outline"
              label="Vendors"
              value={String(stats.data?.totalVendors ?? 0)}
            />
            <StatTile
              icon="pulse-outline"
              label="Active users"
              value={String(stats.data?.activeUsers ?? 0)}
            />
            <StatTile
              icon="shield-outline"
              label="Admins"
              value={String(stats.data?.totalAdmins ?? 0)}
            />
            <StatTile
              icon="warning-outline"
              label="Suspended"
              value={String(stats.data?.suspendedUsers ?? 0)}
              tone="danger"
            />
          </View>
        )}

        <Panel>
          <SectionHeader
            title="Platform operations"
            subtitle="Live counts from the admin service"
          />
          <View style={{ gap: spacing.sm }}>
            {[
              {
                label: "Platform status",
                value: (ops as any).status as string | undefined,
              },
              {
                label: "Database",
                value:
                  (ops as any).database?.reachable === false
                    ? "Unreachable"
                    : (ops as any).database?.latencyMs !== undefined
                      ? `${(ops as any).database.latencyMs} ms`
                      : undefined,
              },
              {
                label: "Failed jobs",
                value: (ops as any).queueSummary?.failedJobs as
                  | number
                  | undefined,
              },
              {
                label: "Critical alerts",
                value: (ops as any).alerts?.critical as number | undefined,
              },
              {
                label: "Open support tickets",
                value: (ops as any).support?.open as number | undefined,
              },
              {
                label: "Degraded providers",
                value: Array.isArray((ops as any).providers)
                  ? (
                      (ops as any).providers as { degraded?: boolean }[]
                    ).filter((provider) => provider.degraded).length
                  : undefined,
              },
            ].map((row) => (
              <View key={row.label} style={styles.opRow}>
                <Text style={styles.hint}>{row.label}</Text>
                <Text style={styles.opValue}>
                  {row.value !== undefined ? String(row.value) : "—"}
                </Text>
              </View>
            ))}
          </View>
        </Panel>

        <Panel padded={false}>
          <SectionHeader title="Management" style={{ padding: spacing.md }} />
          <ListRow
            icon="people-outline"
            title="Users & roles"
            subtitle="Search, suspend and assign roles"
            onPress={() => navigation.navigate("AdminUsers")}
          />
          <ListRow
            icon="return-down-back-outline"
            title="Refund requests"
            subtitle="Approve or reject with audit trail"
            onPress={() => navigation.navigate("AdminRefunds")}
          />
          <ListRow
            icon="headset-outline"
            title="Support queue"
            subtitle="Ticket triage and escalation"
            onPress={() => navigation.navigate("AdminSupport")}
          />
          <ListRow
            icon="toggle-outline"
            title="Feature flags"
            subtitle="Rollout control for platform features"
            onPress={() => navigation.navigate("AdminFeatureFlags")}
          />
          <ListRow
            icon="megaphone-outline"
            title="Announcements"
            subtitle="Publish and dispatch marketplace notices"
            onPress={() => navigation.navigate("AdminAnnouncements")}
          />
          <ListRow
            icon="stats-chart-outline"
            title="Reports & audit"
            subtitle="Revenue, payouts, tax and audit log"
            onPress={() => navigation.navigate("AdminReports")}
            last
          />
        </Panel>
        <Text style={styles.hint}>
          Permissions are enforced by the backend: role changes are Super Admin
          only, and every admin route re-checks your role.
        </Text>
      </ScrollView>
    </Screen>
  );
}

export function AdminUsersScreen({ navigation }: UsersProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [role, setRole] = useState<string | undefined>();
  const sections = adminSections(navigation as never, "users");
  const list = usePagedList<User>(
    async (page) => {
      const result = await listUsers({
        page,
        limit: 20,
        search: query,
        roleName: role,
      });
      return { items: result.users, pagination: result.pagination };
    },
    [query, role],
  );

  return (
    <Screen edges={false}>
      <WorkspaceHeader
        title="Users & roles"
        subtitle={`${list.total} user(s)`}
        sections={sections}
        onOpenMenu={() => setMenuOpen(true)}
        accent={colors.chrome[950]}
      />
      <SectionSwitcher
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        sections={sections}
        title="Admin sections"
      />
      <View style={{ padding: spacing.lg, gap: spacing.sm }}>
        <Input
          value={search}
          onChangeText={setSearch}
          onSubmitEditing={() => setQuery(search)}
          placeholder="Search name or email"
          icon="search-outline"
          returnKeyType="search"
        />
        <OptionChips
          label="Role"
          value={role ?? "ALL"}
          onChange={(value) => setRole(value === "ALL" ? undefined : value)}
          options={[
            { value: "ALL", label: "All roles" },
            ...ADMIN_ROLES.map((item) => ({
              value: item,
              label: humanise(item),
            })),
          ]}
        />
      </View>
      {list.loading ? (
        <ListSkeleton rows={8} />
      ) : list.error ? (
        <ErrorState message={list.error} onRetry={list.reload} />
      ) : (
        <FlatList
          data={list.items}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={{
            paddingHorizontal: spacing.lg,
            paddingBottom: 60,
            gap: spacing.sm,
          }}
          refreshing={list.refreshing}
          onRefresh={list.refresh}
          onEndReached={list.loadMore}
          renderItem={({ item }) => (
            <Pressable
              onPress={() =>
                navigation.navigate("AdminUserDetail", { id: item.id })
              }
              accessibilityRole="button"
              accessibilityLabel={`${item.firstName} ${item.lastName}, ${item.roleName}`}
              style={styles.userRow}
            >
              <View style={styles.userAvatar}>
                <Text style={styles.userInitials}>
                  {`${item.firstName?.[0] ?? ""}${item.lastName?.[0] ?? ""}`.toUpperCase() ||
                    "W"}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.userName} numberOfLines={1}>
                  {item.firstName} {item.lastName}
                </Text>
                <Text style={styles.hint} numberOfLines={1}>
                  {item.email}
                </Text>
              </View>
              <View style={{ alignItems: "flex-end", gap: 3 }}>
                <Badge label={humanise(item.roleName)} tone="neutral" />
                <Badge
                  label={humanise(item.accountStatus)}
                  tone={item.accountStatus === "ACTIVE" ? "success" : "danger"}
                />
              </View>
            </Pressable>
          )}
          ListEmptyComponent={
            <EmptyState
              icon="people-outline"
              title="No users match"
              message="Adjust the search or role filter."
            />
          }
          ListFooterComponent={
            list.loadingMore ? <InlineSpinner label="Loading users" /> : undefined
          }
        />
      )}
    </Screen>
  );
}

export function AdminUserDetailScreen({ navigation, route }: UserProps) {
  const { id } = route.params;
  const toast = useToast();
  const actor = useAppSelector((s) => s.auth.user);
  const isSuperAdmin = actor?.roleName === "SUPER_ADMIN";
  const [busy, setBusy] = useState(false);
  const [role, setRole] = useState<string | undefined>();
  const [sheetOpen, setSheetOpen] = useState(false);
  const user = useAsync(async () => {
    const result = await listUsers({ page: 1, limit: 50 });
    return result.users.find((entry) => entry.id === id) ?? null;
  }, [id]);

  async function changeRole() {
    if (!role || !isSuperAdmin) return;
    setBusy(true);
    try {
      await updateUserRole(id, role);
      toast.success("Role updated");
      setSheetOpen(false);
      user.reload();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not update the role"));
    } finally {
      setBusy(false);
    }
  }

  async function toggleStatus() {
    if (!user.data) return;
    setBusy(true);
    try {
      const next =
        user.data.accountStatus === "SUSPENDED" ? "ACTIVE" : "SUSPENDED";
      await updateUserStatus(id, next);
      toast.success(`Account ${next.toLowerCase()}`);
      user.reload();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not update the account"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen edges={false}>
      <AppHeader title="User detail" onBack={() => navigation.goBack()} />
      {user.loading ? (
        <ListSkeleton rows={5} />
      ) : !user.data ? (
        <ErrorState
          message="User not found or not visible to your role."
          onRetry={user.reload}
        />
      ) : (
        <ScrollView
          contentContainerStyle={{
            padding: spacing.lg,
            gap: spacing.lg,
            paddingBottom: 60,
          }}
        >
          <Panel>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: spacing.md,
              }}
            >
              <View
                style={[
                  styles.userAvatar,
                  { width: 54, height: 54, borderRadius: 27 },
                ]}
              >
                <Text style={styles.userInitials}>
                  {`${user.data.firstName?.[0] ?? ""}${user.data.lastName?.[0] ?? ""}`.toUpperCase()}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.userName}>
                  {user.data.firstName} {user.data.lastName}
                </Text>
                <Text style={styles.hint}>{user.data.email}</Text>
                <View style={{ flexDirection: "row", gap: 5, marginTop: 5 }}>
                  <Badge label={humanise(user.data.roleName)} tone="primary" />
                  <Badge
                    label={humanise(user.data.accountStatus)}
                    tone={
                      user.data.accountStatus === "ACTIVE"
                        ? "success"
                        : "danger"
                    }
                  />
                </View>
              </View>
            </View>
            <Divider style={{ marginVertical: spacing.md }} />
            <ListRow
              icon="call-outline"
              title="Phone"
              value={user.data.phone ?? "—"}
              chevron={false}
            />
            <ListRow
              icon="flag-outline"
              title="Country"
              value={user.data.countryCode ?? "—"}
              chevron={false}
            />
            <ListRow
              icon="storefront-outline"
              title="Vendor profile"
              value={user.data.vendorProfile?.businessName ?? "None"}
              chevron={false}
              last
            />
          </Panel>
          <Panel>
            <SectionHeader
              title="Administration"
              subtitle="Every action is audited by the backend"
            />
            <View style={{ gap: spacing.sm }}>
              <Button
                title="Suspend / reactivate account"
                variant="secondary"
                onPress={toggleStatus}
                loading={busy}
              />
              <Button
                title={
                  isSuperAdmin
                    ? "Change role"
                    : "Change role (Super Admin only)"
                }
                variant="secondary"
                disabled={!isSuperAdmin}
                onPress={() => {
                  setRole(user.data?.roleName);
                  setSheetOpen(true);
                }}
              />
              {!isSuperAdmin ? (
                <Text style={styles.hint}>
                  Your role cannot change user roles. The backend rejects this
                  action too.
                </Text>
              ) : null}
            </View>
          </Panel>
        </ScrollView>
      )}
      <BottomSheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title="Assign role"
      >
        <View
          style={{
            padding: spacing.lg,
            gap: spacing.md,
            paddingBottom: spacing.xxl,
          }}
        >
          <OptionChips
            label="Role"
            value={role}
            onChange={setRole}
            options={ADMIN_ROLES.map((item) => ({
              value: item,
              label: humanise(item),
            }))}
          />
          <Button
            title="Save role"
            onPress={changeRole}
            loading={busy}
            fullWidth
          />
        </View>
      </BottomSheet>
    </Screen>
  );
}

export function AdminRefundsScreen({ navigation }: RefundsProps) {
  const toast = useToast();
  const currency = useAppSelector((s) => s.prefs.currency);
  const [menuOpen, setMenuOpen] = useState(false);
  const [busy, setBusy] = useState<number | null>(null);
  const sections = adminSections(navigation as never, "refunds");
  const { data, loading, error, reload, refreshing, refresh } = useAsync(
    listRefunds,
    [],
  );

  async function act(id: number, approve: boolean) {
    setBusy(id);
    try {
      await (approve ? approveRefund(id) : rejectRefund(id));
      toast.success(approve ? "Refund approved" : "Refund rejected");
      reload();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not update the refund"));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Screen edges={false}>
      <WorkspaceHeader
        title="Refunds"
        subtitle={`${data?.length ?? 0} request(s)`}
        sections={sections}
        onOpenMenu={() => setMenuOpen(true)}
        accent={colors.chrome[950]}
      />
      <SectionSwitcher
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        sections={sections}
        title="Admin sections"
      />
      {loading ? (
        <ListSkeleton rows={5} />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : (
        <FlatList
          data={data ?? []}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={{
            padding: spacing.lg,
            gap: spacing.sm,
            paddingBottom: 60,
          }}
          refreshing={refreshing}
          onRefresh={refresh}
          renderItem={({ item }) => (
            <Panel>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: spacing.sm,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.userName}>Refund #{item.id}</Text>
                  <Text style={styles.hint}>
                    Order {item.order?.order_number ?? item.order_id} ·{" "}
                    {formatDate(item.created_at)}
                  </Text>
                </View>
                <Badge
                  label={humanise(item.status)}
                  tone={
                    item.status === "APPROVED"
                      ? "success"
                      : item.status === "REJECTED"
                        ? "danger"
                        : "warning"
                  }
                />
              </View>
              <Text style={styles.hint}>
                {item.reason ?? "No reason provided"}
              </Text>
              <Text style={styles.amount}>
                {item.amount !== undefined
                  ? formatMoney(Number(item.amount), currency)
                  : "Amount on order"}
              </Text>
              {["PENDING", "REQUESTED"].includes(item.status) ? (
                <View
                  style={{
                    flexDirection: "row",
                    gap: spacing.sm,
                    marginTop: spacing.sm,
                  }}
                >
                  <Button
                    title="Approve"
                    size="sm"
                    onPress={() => act(item.id, true)}
                    loading={busy === item.id}
                  />
                  <Button
                    title="Reject"
                    size="sm"
                    variant="ghost"
                    onPress={() => act(item.id, false)}
                    loading={busy === item.id}
                  />
                </View>
              ) : null}
            </Panel>
          )}
          ListEmptyComponent={
            <EmptyState
              icon="return-down-back-outline"
              title="No refund requests"
              message="Customer refund requests appear here for review."
            />
          }
        />
      )}
    </Screen>
  );
}

export function AdminSupportScreen({ navigation }: SupportProps) {
  const toast = useToast();
  const [menuOpen, setMenuOpen] = useState(false);
  const [status, setStatus] = useState("OPEN");
  const [escalateTarget, setEscalateTarget] = useState<number | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const sections = adminSections(navigation as never, "support");
  const queue = useAsync(() => getSupportQueue(status), [status]);

  return (
    <Screen edges={false}>
      <WorkspaceHeader
        title="Support queue"
        subtitle="Ticket triage"
        sections={sections}
        onOpenMenu={() => setMenuOpen(true)}
        accent={colors.chrome[950]}
      />
      <SectionSwitcher
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        sections={sections}
        title="Admin sections"
      />
      <View style={{ padding: spacing.lg }}>
        <OptionChips
          label="Queue"
          value={status}
          onChange={setStatus}
          options={[
            "OPEN",
            "PENDING",
            "IN_PROGRESS",
            "ESCALATED",
            "RESOLVED",
          ].map((item) => ({ value: item, label: humanise(item) }))}
        />
      </View>
      {queue.loading ? (
        <ListSkeleton rows={5} />
      ) : queue.error ? (
        <ErrorState message={queue.error} onRetry={queue.reload} />
      ) : (
        <FlatList
          data={queue.data ?? []}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={{
            paddingHorizontal: spacing.lg,
            paddingBottom: 60,
            gap: spacing.sm,
          }}
          renderItem={({ item }) => (
            <Panel>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: spacing.sm,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.userName} numberOfLines={2}>
                    {item.subject}
                  </Text>
                  <Text style={styles.hint}>
                    #{item.id} · {formatDate(item.created_at)} ·{" "}
                    {humanise(item.priority ?? "NORMAL")}
                  </Text>
                </View>
                <Badge
                  label={humanise(item.status)}
                  tone={item.status === "ESCALATED" ? "danger" : "warning"}
                />
              </View>
              <Text style={styles.hint} numberOfLines={3}>
                {item.description}
              </Text>
              <View
                style={{
                  flexDirection: "row",
                  gap: spacing.sm,
                  marginTop: spacing.sm,
                  flexWrap: "wrap",
                }}
              >
                <Button
                  title="Mark in progress"
                  size="sm"
                  variant="secondary"
                  onPress={async () => {
                    try {
                      await updateSupportTicket(item.id, {
                        status: "IN_PROGRESS",
                      });
                      toast.success("Ticket updated");
                      queue.reload();
                    } catch (err) {
                      toast.error(
                        apiErrorMessage(err, "Could not update the ticket"),
                      );
                    }
                  }}
                />
                <Button
                  title="Resolve"
                  size="sm"
                  onPress={async () => {
                    try {
                      await updateSupportTicket(item.id, {
                        status: "RESOLVED",
                      });
                      toast.success("Ticket resolved");
                      queue.reload();
                    } catch (err) {
                      toast.error(
                        apiErrorMessage(err, "Could not resolve the ticket"),
                      );
                    }
                  }}
                />
                <Button
                  title="Escalate"
                  size="sm"
                  variant="ghost"
                  onPress={() => setEscalateTarget(item.id)}
                />
              </View>
            </Panel>
          )}
          ListEmptyComponent={
            <EmptyState
              icon="headset-outline"
              title="Queue is clear"
              message="No tickets with this status right now."
            />
          }
        />
      )}
      <BottomSheet
        visible={escalateTarget !== null}
        onClose={() => setEscalateTarget(null)}
        title="Escalate ticket"
      >
        <View
          style={{
            padding: spacing.lg,
            gap: spacing.md,
            paddingBottom: spacing.xxl,
          }}
        >
          <TextArea
            label="Reason"
            value={reason}
            onChangeText={setReason}
            minHeight={90}
          />
          <Button
            title="Escalate"
            loading={busy}
            onPress={async () => {
              if (!escalateTarget || reason.trim().length < 5) {
                toast.error("Add an escalation reason");
                return;
              }
              setBusy(true);
              try {
                await escalateSupportTicket(escalateTarget, reason.trim());
                toast.success("Ticket escalated");
                setEscalateTarget(null);
                setReason("");
                queue.reload();
              } catch (err) {
                toast.error(
                  apiErrorMessage(err, "Could not escalate the ticket"),
                );
              } finally {
                setBusy(false);
              }
            }}
            fullWidth
          />
        </View>
      </BottomSheet>
    </Screen>
  );
}

export function AdminFeatureFlagsScreen({ navigation }: FlagsProps) {
  const toast = useToast();
  const [menuOpen, setMenuOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    key: "",
    description: "",
    rolloutPercentage: "100",
  });
  const [busy, setBusy] = useState(false);
  const sections = adminSections(navigation as never, "flags");
  const flags = useAsync(listFeatureFlags, []);

  return (
    <Screen edges={false}>
      <WorkspaceHeader
        title="Feature flags"
        subtitle="Rollout control"
        sections={sections}
        onOpenMenu={() => setMenuOpen(true)}
        accent={colors.chrome[950]}
        right={
          <Pressable
            onPress={() => setCreateOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Create feature flag"
            style={styles.headAction}
          >
            <Ionicons name="add" size={20} color="#fff" />
          </Pressable>
        }
      />
      <SectionSwitcher
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        sections={sections}
        title="Admin sections"
      />
      {flags.loading ? (
        <ListSkeleton rows={6} />
      ) : flags.error ? (
        <ErrorState message={flags.error} onRetry={flags.reload} />
      ) : (
        <FlatList
          data={flags.data ?? []}
          keyExtractor={(item) => String(item.key)}
          contentContainerStyle={{
            padding: spacing.lg,
            gap: spacing.sm,
            paddingBottom: 60,
          }}
          renderItem={({ item }) => {
            const enabled = item.status
              ? item.status === "ENABLED"
              : Boolean(item.is_enabled);
            return (
              <View style={styles.flagRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.userName}>{item.name ?? item.key}</Text>
                  <Text style={styles.hint}>
                    {item.description ?? item.key}
                  </Text>
                  <Text style={styles.hint}>
                    rollout {item.rollout_percentage ?? 0}% ·{" "}
                    {humanise(item.status ?? "DISABLED")}
                  </Text>
                </View>
                <Switch
                  value={enabled}
                  onValueChange={async (value) => {
                    try {
                      await toggleFeatureFlag(item, value);
                      toast.success(
                        `${item.key} ${value ? "enabled" : "disabled"}`,
                      );
                      flags.reload();
                    } catch (err) {
                      toast.error(
                        apiErrorMessage(err, "Could not update the flag"),
                      );
                    }
                  }}
                  trackColor={{
                    true: colors.primary[400],
                    false: colors.silver[300],
                  }}
                  accessibilityLabel={`Toggle ${item.key}`}
                />
                <Pressable
                  onPress={async () => {
                    try {
                      await deleteFeatureFlag(item.key);
                      toast.success("Flag deleted");
                      flags.reload();
                    } catch (err) {
                      toast.error(
                        apiErrorMessage(err, "Could not delete the flag"),
                      );
                    }
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Delete ${item.key}`}
                  style={{ marginLeft: spacing.sm }}
                >
                  <Ionicons
                    name="trash-outline"
                    size={17}
                    color={colors.danger[600]}
                  />
                </Pressable>
              </View>
            );
          }}
          ListEmptyComponent={
            <EmptyState
              icon="toggle-outline"
              title="No feature flags"
              message="Create a flag to control a platform feature safely."
              actionLabel="Create flag"
              onAction={() => setCreateOpen(true)}
            />
          }
        />
      )}
      <BottomSheet
        visible={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create feature flag"
      >
        <View
          style={{
            padding: spacing.lg,
            gap: spacing.md,
            paddingBottom: spacing.xxl,
          }}
        >
          <Input
            label="Key"
            value={form.key}
            onChangeText={(value) => setForm({ ...form, key: value })}
            autoCapitalize="none"
            placeholder="checkout.new-flow"
          />
          <Input
            label="Description"
            value={form.description}
            onChangeText={(value) => setForm({ ...form, description: value })}
          />
          <Input
            label="Rollout %"
            value={form.rolloutPercentage}
            onChangeText={(value) =>
              setForm({
                ...form,
                rolloutPercentage: value.replace(/[^0-9]/g, ""),
              })
            }
            keyboardType="number-pad"
          />
          <Button
            title="Create flag"
            loading={busy}
            onPress={async () => {
              if (!form.key.trim()) {
                toast.error("Enter a flag key");
                return;
              }
              setBusy(true);
              try {
                await saveFeatureFlag({
                  key: form.key.trim(),
                  status: "DISABLED",
                  rolloutPercentage: Number(form.rolloutPercentage),
                  description: form.description.trim() || undefined,
                });
                toast.success("Feature flag created");
                setCreateOpen(false);
                setForm({ key: "", description: "", rolloutPercentage: "100" });
                flags.reload();
              } catch (err) {
                toast.error(apiErrorMessage(err, "Could not create the flag"));
              } finally {
                setBusy(false);
              }
            }}
            fullWidth
          />
        </View>
      </BottomSheet>
    </Screen>
  );
}

export function AdminAnnouncementsScreen({ navigation }: AnnouncementsProps) {
  const toast = useToast();
  const [menuOpen, setMenuOpen] = useState(false);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ title: "", message: "", internalUrl: "" });
  const [busy, setBusy] = useState(false);
  const sections = adminSections(navigation as never, "announcements");
  const list = useAsync(listAllAnnouncements, []);

  return (
    <Screen edges={false}>
      <WorkspaceHeader
        title="Announcements"
        subtitle="Marketplace notices"
        sections={sections}
        onOpenMenu={() => setMenuOpen(true)}
        accent={colors.chrome[950]}
        right={
          <Pressable
            onPress={() => setOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Create announcement"
            style={styles.headAction}
          >
            <Ionicons name="add" size={20} color="#fff" />
          </Pressable>
        }
      />
      <SectionSwitcher
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        sections={sections}
        title="Admin sections"
      />
      {list.loading ? (
        <ListSkeleton rows={5} />
      ) : list.error ? (
        <ErrorState message={list.error} onRetry={list.reload} />
      ) : (
        <FlatList
          data={list.data ?? []}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={{
            padding: spacing.lg,
            gap: spacing.sm,
            paddingBottom: 60,
          }}
          renderItem={({ item }) => (
            <Panel>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: spacing.sm,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.userName}>{item.title}</Text>
                  <Text style={styles.hint}>
                    {formatDate(item.created_at)} ·{" "}
                    {item.location ?? "STOREFRONT"}
                  </Text>
                </View>
                <Badge
                  label={humanise(item.status)}
                  tone={item.status === "PUBLISHED" ? "success" : "warning"}
                />
              </View>
              <Text style={styles.hint} numberOfLines={2}>
                {item.message}
              </Text>
              <View
                style={{
                  flexDirection: "row",
                  gap: spacing.sm,
                  marginTop: spacing.sm,
                }}
              >
                <Button
                  title={item.status === "PUBLISHED" ? "Unpublish" : "Publish"}
                  size="sm"
                  variant="secondary"
                  onPress={async () => {
                    try {
                      await setAnnouncementStatus(
                        item.id,
                        item.status === "PUBLISHED" ? "DRAFT" : "PUBLISHED",
                      );
                      toast.success("Announcement updated");
                      list.reload();
                    } catch (err) {
                      toast.error(
                        apiErrorMessage(
                          err,
                          "Could not update the announcement",
                        ),
                      );
                    }
                  }}
                />
                <Button
                  title="Dispatch"
                  size="sm"
                  onPress={async () => {
                    try {
                      await dispatchAnnouncement(item.id);
                      toast.success("Announcement dispatched");
                    } catch (err) {
                      toast.error(
                        apiErrorMessage(
                          err,
                          "Could not dispatch the announcement",
                        ),
                      );
                    }
                  }}
                />
              </View>
            </Panel>
          )}
          ListEmptyComponent={
            <EmptyState
              icon="megaphone-outline"
              title="No announcements"
              message="Publish marketplace notices and dispatch them to the app."
              actionLabel="Create announcement"
              onAction={() => setOpen(true)}
            />
          }
        />
      )}
      <BottomSheet
        visible={open}
        onClose={() => setOpen(false)}
        title="New announcement"
      >
        <View
          style={{
            padding: spacing.lg,
            gap: spacing.md,
            paddingBottom: spacing.xxl,
          }}
        >
          <Input
            label="Title"
            value={form.title}
            onChangeText={(value) => setForm({ ...form, title: value })}
          />
          <TextArea
            label="Message"
            value={form.message}
            onChangeText={(value) => setForm({ ...form, message: value })}
            minHeight={90}
          />
          <Input
            label="Internal link (optional)"
            value={form.internalUrl}
            onChangeText={(value) => setForm({ ...form, internalUrl: value })}
            placeholder="/deals"
            autoCapitalize="none"
          />
          <Button
            title="Create announcement"
            loading={busy}
            onPress={async () => {
              if (!form.title.trim() || !form.message.trim()) {
                toast.error("Title and message are required");
                return;
              }
              setBusy(true);
              try {
                await createAnnouncement({
                  title: form.title.trim(),
                  message: form.message.trim(),
                  internalUrl: form.internalUrl.trim() || undefined,
                  status: "DRAFT",
                });
                toast.success("Announcement created");
                setOpen(false);
                setForm({ title: "", message: "", internalUrl: "" });
                list.reload();
              } catch (err) {
                toast.error(
                  apiErrorMessage(err, "Could not create the announcement"),
                );
              } finally {
                setBusy(false);
              }
            }}
            fullWidth
          />
        </View>
      </BottomSheet>
    </Screen>
  );
}

export function AdminReportsScreen({ navigation }: ReportsProps) {
  const currency = useAppSelector((s) => s.prefs.currency);
  const [menuOpen, setMenuOpen] = useState(false);
  const sections = adminSections(navigation as never, "reports");
  const revenue = useAsync(getRevenueReport, []);
  const payouts = useAsync(getPayoutReport, []);
  const tax = useAsync(getTaxReport, []);
  const audit = useAsync(() => getAuditLog(30), []);

  function renderReport(title: string, rows?: Record<string, unknown>[]) {
    return (
      <Panel padded={false}>
        <SectionHeader title={title} style={{ padding: spacing.md }} />
        {!rows?.length ? (
          <View style={{ padding: spacing.md }}>
            <Text style={styles.hint}>No rows available for this period.</Text>
          </View>
        ) : (
          rows.slice(0, 12).map((row, index) => {
            const label = String(
              row.period ??
                row.date ??
                row.month ??
                row.label ??
                `Row ${index + 1}`,
            );
            const amount = row.amount ?? row.total ?? row.revenue ?? row.payout;
            return (
              <ListRow
                key={`${label}-${index}`}
                icon="stats-chart-outline"
                title={label}
                value={
                  amount !== undefined
                    ? formatMoney(Number(amount), currency)
                    : undefined
                }
                subtitle={row.status ? humanise(String(row.status)) : undefined}
                last={index === Math.min(rows.length, 12) - 1}
              />
            );
          })
        )}
      </Panel>
    );
  }

  return (
    <Screen edges={false}>
      <WorkspaceHeader
        title="Reports & audit"
        subtitle="Finance and compliance"
        sections={sections}
        onOpenMenu={() => setMenuOpen(true)}
        accent={colors.chrome[950]}
      />
      <SectionSwitcher
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        sections={sections}
        title="Admin sections"
      />
      <ScrollView
        contentContainerStyle={{
          padding: spacing.lg,
          gap: spacing.lg,
          paddingBottom: 60,
        }}
      >
        {renderReport(
          "Revenue",
          revenue.data as unknown as Record<string, unknown>[] | undefined,
        )}
        {renderReport(
          "Vendor payouts",
          payouts.data as unknown as Record<string, unknown>[] | undefined,
        )}
        {renderReport(
          "Tax",
          tax.data as unknown as Record<string, unknown>[] | undefined,
        )}
        <Panel padded={false}>
          <SectionHeader
            title="Audit log"
            subtitle="Most recent privileged actions"
            style={{ padding: spacing.md }}
          />
          {(audit.data ?? []).length === 0 ? (
            <View style={{ padding: spacing.md }}>
              <Text style={styles.hint}>No audit entries returned.</Text>
            </View>
          ) : (
            audit
              .data!.slice(0, 20)
              .map((entry, index) => (
                <ListRow
                  key={String(entry.id ?? index)}
                  icon="shield-checkmark-outline"
                  title={String(entry.action ?? entry.event ?? "Action")}
                  subtitle={`${String(entry.actor_email ?? entry.user_email ?? entry.actor ?? "Admin")} · ${timeAgo(String(entry.created_at ?? entry.timestamp ?? ""))}`}
                  last={index === Math.min(audit.data!.length, 20) - 1}
                />
              ))
          )}
        </Panel>
      </ScrollView>
    </Screen>
  );
}

/* ---------------- Super Admin: API / platform configuration ---------------- */

type ConfigurationProps = NativeStackScreenProps<
  AdminStackParamList,
  "AdminConfiguration"
>;

export function AdminConfigurationScreen({ navigation }: ConfigurationProps) {
  const user = useAppSelector((s) => s.auth.user);
  const toast = useToast();
  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing] = useState<SuperAdminSetting | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const config = useAsync(getConfiguration, []);
  const sections = adminSections(navigation as never, "config");
  const isSuperAdmin = user?.roleName === "SUPER_ADMIN";

  function openSetting(setting: SuperAdminSetting) {
    setEditing(setting);
    setDraft(
      typeof setting.value === "string"
        ? setting.value
        : JSON.stringify(setting.value ?? null, null, 2),
    );
  }

  async function saveSetting() {
    if (!editing) return;
    setBusy(true);
    try {
      let value: unknown = draft;
      const trimmed = draft.trim();
      if (
        /^(true|false|null|-?\d+(\.\d+)?)$/.test(trimmed) ||
        /^[[{]/.test(trimmed)
      ) {
        try {
          value = JSON.parse(trimmed);
        } catch {
          value = draft;
        }
      }
      await updateConfigurationSetting(editing.key, value);
      toast.success(`${editing.label ?? editing.key} updated`);
      setEditing(null);
      config.reload();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not update the setting"));
    } finally {
      setBusy(false);
    }
  }

  const settings = config.data?.settings ?? [];
  const integrations = config.data?.integrations ?? [];
  const secrets = config.data?.secrets ?? [];
  const grouped = settings.reduce<Record<string, SuperAdminSetting[]>>(
    (acc, setting) => {
      const key = setting.category ?? "General";
      acc[key] = [...(acc[key] ?? []), setting];
      return acc;
    },
    {},
  );

  return (
    <Screen edges={false}>
      <WorkspaceHeader
        title="API configuration"
        subtitle="Platform settings, integrations and secrets"
        sections={sections}
        onOpenMenu={() => setMenuOpen(true)}
      />
      <SectionSwitcher
        visible={menuOpen}
        onClose={() => setMenuOpen(false)}
        sections={sections}
        title="Admin sections"
      />
      <ScrollView
        contentContainerStyle={{
          padding: spacing.lg,
          gap: spacing.lg,
          paddingBottom: 60,
        }}
        refreshControl={undefined}
      >
        {!isSuperAdmin ? (
          <Panel>
            <ListRow
              icon="lock-closed-outline"
              title="Super Admin only"
              subtitle="API configuration can be read here, but only a Super Admin can change it."
              last
            />
          </Panel>
        ) : null}
        {config.loading ? (
          <ListSkeleton rows={6} />
        ) : config.error ? (
          <ErrorState message={config.error} onRetry={config.reload} />
        ) : (
          <>
            {Object.keys(grouped).length === 0 ? (
              <EmptyState
                icon="options-outline"
                title="No configuration settings"
                message="The configuration service returned no editable settings."
                actionLabel="Refresh"
                onAction={config.reload}
              />
            ) : (
              Object.entries(grouped).map(([category, items]) => (
                <View key={category}>
                  <SectionHeader
                    title={humanise(category)}
                    subtitle={`${items.length} settings`}
                  />
                  <Panel padded={false}>
                    {items.map((setting, index) => (
                      <ListRow
                        key={setting.key}
                        icon="settings-outline"
                        title={setting.label ?? setting.key}
                        subtitle={String(
                          typeof setting.value === "string"
                            ? setting.value
                            : JSON.stringify(setting.value),
                        )}
                        value={setting.key}
                        onPress={() => openSetting(setting)}
                        last={index === items.length - 1}
                      />
                    ))}
                  </Panel>
                </View>
              ))
            )}

            <View>
              <SectionHeader
                title="Integrations"
                subtitle={`${integrations.length} providers`}
              />
              <Panel padded={false}>
                {integrations.length === 0 ? (
                  <View style={{ padding: spacing.md }}>
                    <Text style={styles.hint}>No integrations reported.</Text>
                  </View>
                ) : (
                  integrations.map((integration, index) => (
                    <ListRow
                      key={integration.id}
                      icon="git-network-outline"
                      title={integration.name}
                      subtitle={integration.provider ?? "Provider"}
                      badge={
                        integration.enabled === false
                          ? "Disabled"
                          : humanise(integration.status ?? "ACTIVE")
                      }
                      last={index === integrations.length - 1}
                    />
                  ))
                )}
              </Panel>
            </View>

            <View>
              <SectionHeader
                title="Secrets"
                subtitle="Names only — values are never returned to clients"
              />
              <Panel padded={false}>
                {secrets.length === 0 ? (
                  <View style={{ padding: spacing.md }}>
                    <Text style={styles.hint}>No managed secrets.</Text>
                  </View>
                ) : (
                  secrets.map((secret, index) => (
                    <ListRow
                      key={secret.secretKey}
                      icon="key-outline"
                      title={secret.label ?? secret.secretKey}
                      subtitle="••••••••••••"
                      badge={secret.active === false ? "Inactive" : "Active"}
                      last={index === secrets.length - 1}
                    />
                  ))
                )}
              </Panel>
            </View>
          </>
        )}
      </ScrollView>

      <BottomSheet
        visible={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing?.label ?? editing?.key ?? "Setting"}
      >
        <View
          style={{
            padding: spacing.lg,
            gap: spacing.md,
            paddingBottom: spacing.xxl,
          }}
        >
          <Text style={styles.hint}>
            {editing?.description ??
              "Editing this value changes live platform behaviour."}
          </Text>
          <TextArea
            label="Value"
            value={draft}
            onChangeText={setDraft}
            minHeight={110}
            autoCapitalize="sentences"
          />
          <Text style={styles.hint}>
            JSON, numbers and booleans are sent typed; any other text is sent as
            a string.
          </Text>
          <Button
            title="Save setting"
            onPress={saveSetting}
            loading={busy}
            disabled={!isSuperAdmin}
            fullWidth
          />
        </View>
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  statGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    justifyContent: "space-between",
  },
  hint: { ...typography.small, color: colors.text.muted, lineHeight: 16 },
  opRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 3,
  },
  opValue: {
    ...typography.body,
    color: colors.text.primary,
    fontWeight: "700",
  },
  userRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    ...shadows.card,
  },
  userAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primary[100],
    alignItems: "center",
    justifyContent: "center",
  },
  userInitials: {
    ...typography.caption,
    fontWeight: "800",
    color: colors.primary[800],
  },
  userName: {
    ...typography.body,
    fontWeight: "700",
    color: colors.text.primary,
  },
  amount: { ...typography.subtitle, color: colors.primary[800], marginTop: 4 },
  flagRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
  },
  headAction: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    backgroundColor: "rgba(255,255,255,0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
});
