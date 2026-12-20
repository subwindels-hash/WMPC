import React, { useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import {
  AppHeader,
  Screen,
  Badge,
  InlineSpinner,
} from "../../components/ui/Layout";
import { Button } from "../../components/ui/Button";
import { Input, TextArea, OptionChips } from "../../components/ui/Input";
import { BottomSheet } from "../../components/ui/Sheet";
import { EmptyState, ErrorState } from "../../components/ui/EmptyState";
import { ListSkeleton } from "../../components/ui/Loading";
import { useAsync } from "../../hooks/useAsync";
import { useToast } from "../../components/feedback/Toast";
import { apiErrorMessage } from "../../api/client";
import {
  createSupportTicket,
  getMySupportTickets,
} from "../../services/account.service";
import { useAppSelector } from "../../store";
import { formatDate } from "../../theme/format";
import {
  colors,
  radius,
  shadows,
  spacing,
  typography,
} from "../../theme/tokens";
import type { RootStackParamList } from "../../navigation/types";
import type { SupportTicket } from "../../types";

type Props = NativeStackScreenProps<RootStackParamList, "SupportTickets">;

const CATEGORIES = [
  { value: "ORDER", label: "Order issue" },
  { value: "PAYMENT", label: "Payment" },
  { value: "DELIVERY", label: "Delivery" },
  { value: "ACCOUNT", label: "Account" },
  { value: "OTHER", label: "Other" },
];

export function SupportTicketsScreen({ navigation }: Props) {
  const toast = useToast();
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const [open, setOpen] = useState(false);
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("ORDER");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<number | null>(null);
  const { data, loading, error, reload, refreshing, refresh } = useAsync(
    getMySupportTickets,
    [],
    {
      skip: !isAuthenticated,
    },
  );

  if (!isAuthenticated) {
    return (
      <Screen edges={false}>
        <AppHeader title="Support" onBack={() => navigation.goBack()} />
        <EmptyState
          icon="help-buoy-outline"
          title="Sign in for support"
          message="Create and track support tickets against your WMPC account."
          actionLabel="Sign in"
          onAction={() => navigation.navigate("Auth")}
        />
      </Screen>
    );
  }

  async function submit() {
    setFormError(null);
    if (subject.trim().length < 5) return setFormError("Add a short subject");
    if (description.trim().length < 20)
      return setFormError("Describe the issue in at least 20 characters");
    setBusy(true);
    try {
      await createSupportTicket({
        subject: subject.trim(),
        description: description.trim(),
        category,
      });
      toast.success("Support ticket created");
      setOpen(false);
      setSubject("");
      setDescription("");
      reload();
    } catch (err) {
      setFormError(apiErrorMessage(err, "Could not create the ticket"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen edges={false}>
      <AppHeader
        title="Support"
        subtitle="Tickets and WMPC help"
        onBack={() => navigation.goBack()}
      />
      <View style={{ padding: spacing.lg, gap: spacing.sm }}>
        <Button
          title="New support ticket"
          onPress={() => setOpen(true)}
          icon="add"
        />
        <Button
          title="Chat with support"
          variant="secondary"
          onPress={() => navigation.navigate("Messages")}
          icon="chatbubble-ellipses-outline"
        />
      </View>
      {loading ? (
        <ListSkeleton rows={6} />
      ) : error ? (
        <ErrorState
          title="Tickets could not load"
          message={error}
          onRetry={reload}
        />
      ) : (
        <FlatList
          data={data ?? []}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={{
            paddingHorizontal: spacing.lg,
            paddingBottom: 60,
            gap: spacing.sm,
          }}
          refreshing={refreshing}
          onRefresh={refresh}
          renderItem={({ item }) => (
            <TicketRow
              ticket={item}
              expanded={expanded === item.id}
              onToggle={() =>
                setExpanded(expanded === item.id ? null : item.id)
              }
            />
          )}
          ListEmptyComponent={
            <EmptyState
              icon="chatbox-ellipses-outline"
              title="No support tickets"
              message="Open a ticket for order, payment, delivery or account problems. WMPC support replies in the app."
              actionLabel="Open a ticket"
              onAction={() => setOpen(true)}
            />
          }
          ListFooterComponent={loading ? <InlineSpinner /> : undefined}
        />
      )}

      <BottomSheet
        visible={open}
        onClose={() => setOpen(false)}
        title="New support ticket"
      >
        <View
          style={{
            padding: spacing.lg,
            gap: spacing.md,
            paddingBottom: spacing.xxl,
          }}
        >
          <Input
            label="Subject"
            value={subject}
            onChangeText={setSubject}
            placeholder="Short summary of the issue"
            maxLength={150}
          />
          <OptionChips
            label="Category"
            value={category}
            onChange={setCategory}
            options={CATEGORIES}
          />
          <TextArea
            label="Describe the issue"
            value={description}
            onChangeText={setDescription}
            placeholder="Order number, what happened, and what you need"
            minHeight={120}
            maxLength={2000}
          />
          {formError ? <Text style={styles.error}>{formError}</Text> : undefined}
          <Button
            title="Create ticket"
            onPress={submit}
            loading={busy}
            fullWidth
          />
        </View>
      </BottomSheet>
    </Screen>
  );
}

function TicketRow({
  ticket,
  expanded,
  onToggle,
}: {
  ticket: SupportTicket;
  expanded: boolean;
  onToggle: () => void;
}) {
  const tone = ["RESOLVED", "CLOSED"].includes(ticket.status.toUpperCase())
    ? "success"
    : ticket.status.toUpperCase() === "ESCALATED"
      ? "danger"
      : "warning";
  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="button"
      accessibilityState={{ expanded }}
      accessibilityLabel={`Ticket ${ticket.subject}, ${ticket.status}`}
      style={styles.card}
    >
      <View
        style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}
      >
        <Text style={styles.subject} numberOfLines={2}>
          {ticket.subject}
        </Text>
        <Badge label={ticket.status} tone={tone} />
      </View>
      <Text style={styles.meta}>
        #{ticket.id} · {formatDate(ticket.created_at)}
        {ticket.category ? ` · ${ticket.category}` : ""}
      </Text>
      <Text style={styles.description} numberOfLines={expanded ? undefined : 2}>
        {ticket.description}
      </Text>
      {expanded && ticket.replies?.length ? (
        <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>
          {ticket.replies.map((reply) => (
            <View key={reply.id} style={styles.reply}>
              <Text style={styles.replyAuthor}>
                {reply.author ?? "WMPC support"}
              </Text>
              <Text style={styles.replyBody}>{reply.message}</Text>
              <Text style={styles.replyMeta}>
                {formatDate(reply.created_at)}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      <View style={styles.expandRow}>
        <Ionicons
          name={expanded ? "chevron-up" : "chevron-down"}
          size={15}
          color={colors.text.muted}
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: 4,
    ...shadows.card,
  },
  subject: {
    ...typography.body,
    fontWeight: "700",
    color: colors.text.primary,
    flex: 1,
  },
  meta: { ...typography.small, color: colors.text.muted },
  description: {
    ...typography.caption,
    color: colors.text.secondary,
    lineHeight: 18,
  },
  reply: {
    backgroundColor: colors.silver[50],
    borderRadius: radius.md,
    padding: spacing.sm,
    gap: 2,
  },
  replyAuthor: {
    ...typography.small,
    fontWeight: "800",
    color: colors.primary[800],
  },
  replyBody: { ...typography.caption, color: colors.text.secondary },
  replyMeta: { ...typography.small, color: colors.text.faint },
  expandRow: { alignItems: "center", marginTop: 2 },
  error: {
    ...typography.caption,
    color: colors.danger[700],
    backgroundColor: colors.danger[50],
    padding: spacing.sm,
    borderRadius: radius.sm,
  },
});
