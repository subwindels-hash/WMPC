import { Image } from "expo-image";
import React, { useMemo, useState } from "react";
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
import {
  AppHeader,
  Screen,
  Badge,
  Panel,
  ListRow,
  SectionHeader,
} from "../../components/ui/Layout";
import { Button } from "../../components/ui/Button";

import { EmptyState, ErrorState } from "../../components/ui/EmptyState";
import { ListSkeleton } from "../../components/ui/Loading";
import { useAsync } from "../../hooks/useAsync";
import { useAuthGuard } from "../../hooks/useAuthGuard";
import { useToast } from "../../components/feedback/Toast";
import { apiErrorMessage } from "../../api/client";
import {
  getEvent,
  getMyTickets,
  listEvents,
  purchaseTickets,
} from "../../services/content.service";
import { useAppSelector } from "../../store";
import { formatMoney, formatDate, truncate } from "../../theme/format";
import {
  colors,
  radius,
  shadows,
  spacing,
  typography,
} from "../../theme/tokens";
import type { RootStackParamList } from "../../navigation/types";
import type { EventSummary, TicketPurchase } from "../../types";

type ListProps = NativeStackScreenProps<RootStackParamList, "Events">;
type DetailProps = NativeStackScreenProps<RootStackParamList, "EventDetail">;

export function EventsScreen({ navigation }: ListProps) {
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const currency = useAppSelector((s) => s.prefs.currency);
  const [tab, setTab] = useState<"upcoming" | "tickets">("upcoming");
  const events = useAsync(() => listEvents(1, 30), []);
  const tickets = useAsync(getMyTickets, [], { skip: !isAuthenticated });

  return (
    <Screen edges={false}>
      <AppHeader title="Events & tickets" onBack={() => navigation.goBack()} />
      <View style={styles.tabs}>
        {(["upcoming", "tickets"] as const).map((item) => (
          <Pressable
            key={item}
            onPress={() => setTab(item)}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === item }}
            style={[styles.tab, tab === item && styles.tabActive]}
          >
            <Text
              style={[styles.tabLabel, tab === item && styles.tabLabelActive]}
            >
              {item === "upcoming" ? "Upcoming events" : "My tickets"}
            </Text>
          </Pressable>
        ))}
      </View>

      {tab === "upcoming" ? (
        events.loading ? (
          <ListSkeleton rows={5} />
        ) : events.error ? (
          <ErrorState message={events.error} onRetry={events.reload} />
        ) : (
          <FlatList
            data={events.data ?? []}
            keyExtractor={(item) => String(item.id)}
            contentContainerStyle={{
              padding: spacing.lg,
              gap: spacing.md,
              paddingBottom: 60,
            }}
            refreshing={events.refreshing}
            onRefresh={events.refresh}
            renderItem={({ item }) => (
              <EventCard
                event={item}
                currency={currency}
                onPress={() =>
                  navigation.navigate("EventDetail", { id: item.id })
                }
              />
            )}
            ListEmptyComponent={
              <EmptyState
                icon="ticket-outline"
                title="No upcoming events"
                message="Vendor-hosted events, workshops and concerts appear here once published."
              />
            }
          />
        )
      ) : !isAuthenticated ? (
        <EmptyState
          icon="ticket-outline"
          title="Sign in to see your tickets"
          message="Ticket codes and purchases are tied to your WMPC account."
          actionLabel="Sign in"
          onAction={() => navigation.navigate("Auth")}
        />
      ) : tickets.loading ? (
        <ListSkeleton rows={4} />
      ) : (
        <FlatList
          data={tickets.data ?? []}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={{
            padding: spacing.lg,
            gap: spacing.sm,
            paddingBottom: 60,
          }}
          renderItem={({ item }) => <TicketRow ticket={item} />}
          ListEmptyComponent={
            <EmptyState
              icon="ticket-outline"
              title="No tickets yet"
              message="Buy a ticket to a WMPC event and your entry code will appear here."
              actionLabel="Browse events"
              onAction={() => setTab("upcoming")}
            />
          }
        />
      )}
    </Screen>
  );
}

function EventCard({
  event,
  currency,
  onPress,
}: {
  event: EventSummary;
  currency: string;
  onPress: () => void;
}) {
  const image = event.cover_image_url ?? event.banner_url;
  const from = Math.min(
    ...(event.ticket_types ?? [])
      .map((ticket) => Number(ticket.price))
      .filter((value) => Number.isFinite(value)),
    Infinity,
  );
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${event.title}, ${formatDate(event.start_at)}`}
      style={styles.card}
    >
      <View style={styles.cover}>
        {image ? (
          <Image
            source={{ uri: image }}
            style={{ width: "100%", height: "100%" }}
            contentFit="cover"
          />
        ) : (
          <Ionicons
            name="calendar-outline"
            size={26}
            color={colors.primary[300]}
          />
        )}
        <View style={styles.datePill}>
          <Text style={styles.datePillText}>
            {new Date(event.start_at).toLocaleDateString(undefined, {
              day: "2-digit",
              month: "short",
            })}
          </Text>
        </View>
      </View>
      <View style={{ padding: spacing.md, gap: 3 }}>
        <Text style={styles.title} numberOfLines={2}>
          {event.title}
        </Text>
        <Text style={styles.meta} numberOfLines={1}>
          {event.is_virtual
            ? "Online event"
            : (event.venue ?? event.location ?? "Venue to be announced")}
        </Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Text style={styles.meta}>{formatDate(event.start_at)}</Text>
          {Number.isFinite(from) ? (
            <Badge
              label={`from ${formatMoney(from, currency)}`}
              tone="primary"
            />
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

function TicketRow({ ticket }: { ticket: TicketPurchase }) {
  return (
    <Panel padded={false}>
      <View style={styles.ticketHead}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title} numberOfLines={2}>
            {ticket.event?.title ?? `Event #${ticket.event_id ?? ""}`}
          </Text>
          <Text style={styles.meta}>
            {ticket.event
              ? formatDate(ticket.event.start_at)
              : formatDate(ticket.purchased_at)}
          </Text>
        </View>
        <Badge
          label={ticket.status ?? "Active"}
          tone={ticket.status === "USED" ? "neutral" : "success"}
        />
      </View>
      <View style={styles.ticketCode}>
        <Ionicons
          name="qr-code-outline"
          size={20}
          color={colors.primary[700]}
        />
        <Text style={styles.code}>{ticket.ticket_code ?? "Code pending"}</Text>
      </View>
    </Panel>
  );
}

export function EventDetailScreen({ navigation, route }: DetailProps) {
  const { id } = route.params;
  const toast = useToast();
  const guard = useAuthGuard();
  const currency = useAppSelector((s) => s.prefs.currency);
  const [quantities, setQuantities] = useState<Record<number, number>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const {
    data,
    loading,
    error: loadError,
    reload,
  } = useAsync(() => getEvent(id), [id]);

  const total = useMemo(
    () =>
      (data?.ticket_types ?? []).reduce(
        (sum, ticket) =>
          sum + (quantities[ticket.id] ?? 0) * Number(ticket.price),
        0,
      ),
    [data?.ticket_types, quantities],
  );

  async function buy() {
    if (!guard("buy event tickets")) return;
    const items = Object.entries(quantities)
      .filter(([, quantity]) => quantity > 0)
      .map(([ticketTypeId, quantity]) => ({
        ticketTypeId: Number(ticketTypeId),
        quantity,
      }));
    if (!items.length) {
      setError("Choose at least one ticket");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await purchaseTickets(id, items, "WALLET");
      toast.success(
        "Tickets purchased — find the codes under Events → My tickets",
      );
      navigation.navigate("Events");
    } catch (err) {
      setError(apiErrorMessage(err, "Could not complete the ticket purchase"));
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <Screen edges={false}>
        <AppHeader title="Event" onBack={() => navigation.goBack()} />
        <ListSkeleton rows={6} />
      </Screen>
    );
  }
  if (loadError || !data) {
    return (
      <Screen edges={false}>
        <AppHeader title="Event" onBack={() => navigation.goBack()} />
        <ErrorState message={loadError ?? "Event not found"} onRetry={reload} />
      </Screen>
    );
  }

  return (
    <Screen edges={false}>
      <AppHeader
        title={data.title}
        subtitle={formatDate(data.start_at)}
        onBack={() => navigation.goBack()}
      />
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
        {(data.cover_image_url ?? data.banner_url) ? (
          <Image
            source={{
              uri: (data.cover_image_url ?? data.banner_url) as string,
            }}
            style={styles.hero}
            contentFit="cover"
          />
        ) : null}
        <View style={{ padding: spacing.lg, gap: spacing.lg }}>
          <Panel>
            <SectionHeader title="Event details" />
            <View style={{ gap: spacing.sm }}>
              <ListRow
                icon="calendar-outline"
                title="Starts"
                subtitle={new Date(data.start_at).toLocaleString(undefined, {
                  dateStyle: "full",
                  timeStyle: "short",
                })}
                chevron={false}
              />
              {data.end_at ? (
                <ListRow
                  icon="time-outline"
                  title="Ends"
                  subtitle={new Date(data.end_at).toLocaleString(undefined, {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                  chevron={false}
                />
              ) : null}
              <ListRow
                icon="location-outline"
                title={data.is_virtual ? "Online event" : "Venue"}
                subtitle={data.venue ?? data.location ?? "To be announced"}
                chevron={false}
                last
              />
            </View>
            {data.description ? (
              <Text style={styles.description}>
                {truncate(data.description, 900)}
              </Text>
            ) : null}
          </Panel>

          <Panel>
            <SectionHeader
              title="Tickets"
              subtitle="Paid from your WMPC wallet"
            />
            {(data.ticket_types ?? []).length === 0 ? (
              <Text style={styles.meta}>
                No ticket types are published for this event yet.
              </Text>
            ) : (
              <View style={{ gap: spacing.sm }}>
                {(data.ticket_types ?? []).map((ticket) => {
                  const quantity = quantities[ticket.id] ?? 0;
                  const soldOut =
                    ticket.quantity_available !== undefined &&
                    ticket.quantity_available <= 0;
                  return (
                    <View key={ticket.id} style={styles.ticketType}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.ticketName}>{ticket.name}</Text>
                        <Text style={styles.meta}>
                          {formatMoney(ticket.price, currency)}
                          {ticket.quantity_available !== undefined
                            ? ` · ${ticket.quantity_available} left`
                            : ""}
                        </Text>
                      </View>
                      <View style={styles.stepper}>
                        <Pressable
                          onPress={() =>
                            setQuantities({
                              ...quantities,
                              [ticket.id]: Math.max(0, quantity - 1),
                            })
                          }
                          accessibilityRole="button"
                          accessibilityLabel={`Fewer ${ticket.name} tickets`}
                          style={styles.step}
                        >
                          <Ionicons
                            name="remove"
                            size={15}
                            color={colors.text.primary}
                          />
                        </Pressable>
                        <Text style={styles.qty}>{quantity}</Text>
                        <Pressable
                          onPress={() =>
                            setQuantities({
                              ...quantities,
                              [ticket.id]: quantity + 1,
                            })
                          }
                          disabled={soldOut}
                          accessibilityRole="button"
                          accessibilityLabel={`More ${ticket.name} tickets`}
                          style={[styles.step, soldOut && { opacity: 0.4 }]}
                        >
                          <Ionicons
                            name="add"
                            size={15}
                            color={colors.text.primary}
                          />
                        </Pressable>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
            {error ? <Text style={styles.error}>{error}</Text> : null}
          </Panel>
          <Panel padded={false}>
            <ListRow
              icon="shield-checkmark-outline"
              title="Entry via ticket code"
              subtitle="Show the code under Events → My tickets"
              chevron={false}
              last
            />
          </Panel>
        </View>
      </ScrollView>
      <View style={styles.footer}>
        <View>
          <Text style={styles.meta}>Total</Text>
          <Text style={styles.footerTotal}>{formatMoney(total, currency)}</Text>
        </View>
        <Button
          title="Buy tickets"
          onPress={buy}
          loading={busy}
          style={{ flex: 1, marginLeft: spacing.lg }}
          size="lg"
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  tabs: {
    flexDirection: "row",
    gap: spacing.lg,
    paddingHorizontal: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  tab: {
    paddingVertical: spacing.sm,
    borderBottomWidth: 2,
    borderBottomColor: "transparent",
  },
  tabActive: { borderBottomColor: colors.primary[600] },
  tabLabel: { ...typography.body, color: colors.text.muted, fontWeight: "600" },
  tabLabelActive: { color: colors.text.primary, fontWeight: "800" },
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    overflow: "hidden",
    ...shadows.card,
  },
  cover: {
    height: 140,
    backgroundColor: colors.silver[50],
    alignItems: "center",
    justifyContent: "center",
  },
  datePill: {
    position: "absolute",
    top: spacing.sm,
    left: spacing.sm,
    backgroundColor: "#ffffff",
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  datePillText: {
    ...typography.small,
    fontWeight: "800",
    color: colors.primary[800],
  },
  title: { ...typography.subtitle, color: colors.text.primary },
  meta: { ...typography.small, color: colors.text.muted },
  ticketHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.md,
  },
  ticketCode: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.silver[50],
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  code: {
    ...typography.body,
    fontWeight: "800",
    letterSpacing: 1.5,
    color: colors.text.primary,
  },
  hero: { width: "100%", height: 200, backgroundColor: colors.silver[50] },
  description: {
    ...typography.caption,
    color: colors.text.secondary,
    lineHeight: 19,
    marginTop: spacing.sm,
  },
  ticketType: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  ticketName: {
    ...typography.body,
    fontWeight: "700",
    color: colors.text.primary,
  },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
  },
  step: {
    width: 32,
    height: 30,
    alignItems: "center",
    justifyContent: "center",
  },
  qty: {
    ...typography.caption,
    fontWeight: "800",
    color: colors.text.primary,
    minWidth: 22,
    textAlign: "center",
  },
  error: {
    ...typography.caption,
    color: colors.danger[700],
    backgroundColor: colors.danger[50],
    padding: spacing.sm,
    borderRadius: radius.sm,
    marginTop: spacing.sm,
  },
  footer: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row",
    alignItems: "center",
    padding: spacing.lg,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  footerTotal: { ...typography.title, color: colors.text.primary },
});
