import React, { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { ScrollViewInstance } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { AppHeader, Panel, Screen, SectionHeader } from "../../components/ui/Layout";
import { ScreenFooter } from "../../components/footer/ScreenFooter";
import { InlineSpinner } from "../../components/ui/Layout";
import { ErrorState } from "../../components/ui/EmptyState";
import { useToast } from "../../components/feedback/Toast";
import { apiErrorMessage, getData, isNetworkError, postData } from "../../api/client";
import { colors, radius, spacing, typography } from "../../theme/tokens";
import type { RootStackParamList } from "../../navigation/types";

/**
 * Service listing detail + booking (mobile parity with the web page).
 *
 * GET  /professional-services/listings/:id
 * GET  /professional-services/listings/:id/availability
 * POST /professional-services/listings/:id/book
 *
 * The slot list and the confirmation come from the server; the app never
 * pretends a booking exists before the API returns one.
 */

type Props = NativeStackScreenProps<RootStackParamList, "ServiceListing">;

interface Listing {
  id: number;
  name: string;
  headline: string;
  description: string | null;
  price: number;
  currency: string;
  pricingUnit: string;
  deliveryMode: string;
  durationMinutes: number;
  location: { city?: string | null; state?: string | null; country?: string | null };
  rating: number;
  ratingCount: number;
  skills: string[];
  credentials: Array<{ title: string; issuer?: string | null; year?: number | null; verified?: boolean }>;
  portfolio: Array<{ title?: string; description?: string | null; url?: string | null }>;
  nextAvailable: string | null;
  provider: {
    userId: number;
    businessName: string | null;
    displayName: string;
    headline: string | null;
    isVerified: boolean;
    responseTimeHours: number;
    completedJobs: number;
  };
}

interface Slot {
  start: string;
  end: string;
  available: boolean;
  reason?: string;
}

interface Calendar {
  timezone: string;
  days: Array<{ date: string; slots: Slot[] }>;
}

export function ServiceListingScreen({ navigation, route }: Props) {
  const toast = useToast();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const id = route.params.id;
  const [listing, setListing] = useState<Listing | null>(null);
  const [calendar, setCalendar] = useState<Calendar | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [booking, setBooking] = useState<{ id: number; status: string; slotStart: string; timezone: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [detail, availability] = await Promise.all([
        getData<Listing>(`/professional-services/listings/${id}`),
        getData<Calendar>(`/professional-services/listings/${id}/availability`, {
          params: { days: 14 },
        }).catch(() => null),
      ]);
      setListing(detail);
      setCalendar(availability);
    } catch (err) {
      setError(
        isNetworkError(err)
          ? "You appear to be offline. Reconnect and retry."
          : apiErrorMessage(err, "We could not load this service right now."),
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function book() {
    if (!selected || submitting) return;
    setSubmitting(true);
    try {
      const created = await postData<{ id: number; status: string; slotStart: string; timezone: string }>(
        `/professional-services/listings/${id}/book`,
        { slotStart: selected },
      );
      setBooking(created);
      setSelected(null);
      toast.success("Booking confirmed");
      void load(); // re-read availability from the server
    } catch (err) {
      toast.error(apiErrorMessage(err, "That slot could not be booked. Try another time."));
    } finally {
      setSubmitting(false);
    }
  }

  const openDays = calendar?.days.filter((day) => day.slots.some((slot) => slot.available)) ?? [];

  return (
    <Screen edges={false}>
      <AppHeader
        title={listing?.headline ?? "Service"}
        onBack={navigation.canGoBack() ? () => navigation.goBack() : undefined}
      />
      {loading ? (
        <View style={{ padding: spacing.xxl }}>
          <InlineSpinner label="Loading service…" />
        </View>
      ) : error || !listing ? (
        <ErrorState title="Service unavailable" message={error ?? "This listing is not available."} onRetry={load} />
      ) : (
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl, gap: spacing.md }}
        >
          <View>
            <Text style={styles.title}>{listing.headline || listing.name}</Text>
            <Text style={styles.subtitle}>{listing.name}</Text>
            <Text style={styles.meta}>
              {`${listing.currency === "NGN" ? "₦" : `${listing.currency} `}${Number(listing.price).toLocaleString()} / ${listing.pricingUnit.toLowerCase()}`}
              {` · ${listing.durationMinutes} min · ${listing.deliveryMode.toLowerCase()}`}
              {`${listing.rating > 0 ? ` · ★ ${listing.rating.toFixed(1)} (${listing.ratingCount})` : ""}`}
            </Text>
            {listing.nextAvailable ? (
              <Text style={styles.available}>
                Next available {new Date(listing.nextAvailable).toLocaleString()}
              </Text>
            ) : null}
          </View>

          {listing.description ? <Text style={styles.body}>{listing.description}</Text> : null}

          <Panel>
            <Pressable
              onPress={() => navigation.navigate("VendorStore", { id: listing.provider.userId, name: listing.provider.businessName ?? listing.provider.displayName })}
              accessibilityRole="button"
              style={styles.providerRow}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.providerName}>
                  {listing.provider.businessName ?? listing.provider.displayName}
                </Text>
                {listing.provider.headline ? (
                  <Text style={styles.subtitle}>{listing.provider.headline}</Text>
                ) : null}
                <Text style={styles.meta}>
                  {listing.provider.isVerified ? "✓ Verified provider · " : ""}
                  {`Responds in ~${listing.provider.responseTimeHours}h`}
                  {listing.provider.completedJobs ? ` · ${listing.provider.completedJobs} completed jobs` : ""}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={colors.text.faint} />
            </Pressable>
          </Panel>

          {listing.credentials.length > 0 ? (
            <View>
              <SectionHeader title="Credentials" />
              {listing.credentials.map((credential, index) => (
                <Text key={`${credential.title}-${index}`} style={styles.body}>
                  {`${credential.title}${credential.issuer ? ` · ${credential.issuer}` : ""}${credential.year ? ` (${credential.year})` : ""}${credential.verified ? " ✓ Verified" : " (unverified)"}`}
                </Text>
              ))}
            </View>
          ) : null}

          {listing.portfolio.length > 0 ? (
            <View>
              <SectionHeader title="Portfolio" />
              {listing.portfolio.map((item, index) => (
                <Text key={`${item.title ?? "work"}-${index}`} style={styles.body}>
                  {`${item.title ?? "Work sample"}${item.description ? ` — ${item.description}` : ""}`}
                </Text>
              ))}
            </View>
          ) : null}

          <Panel>
            <SectionHeader title="Book a slot" subtitle={calendar?.timezone ?? "Provider timezone"} />
            {booking ? (
              <View style={styles.confirmed}>
                <Text style={styles.confirmedTitle}>Booking confirmed (#{booking.id})</Text>
                <Text style={styles.body}>
                  {new Date(booking.slotStart).toLocaleString()} · {booking.timezone}
                </Text>
                <Text style={styles.body}>Status: {booking.status}</Text>
                <Pressable onPress={() => navigation.navigate("Orders")} accessibilityRole="button">
                  <Text style={styles.link}>View my bookings →</Text>
                </Pressable>
              </View>
            ) : null}

            {openDays.length === 0 ? (
              <Text style={styles.body}>No open slots in the next two weeks. Check back later.</Text>
            ) : (
              openDays.map((day) => (
                <View key={day.date} style={{ marginTop: spacing.sm }}>
                  <Text style={styles.dayLabel}>
                    {new Date(`${day.date}T12:00:00Z`).toDateString()}
                  </Text>
                  <View style={styles.slotWrap}>
                    {day.slots
                      .filter((slot) => slot.available)
                      .map((slot) => (
                        <Pressable
                          key={slot.start}
                          onPress={() => setSelected(slot.start)}
                          accessibilityRole="button"
                          accessibilityState={{ selected: selected === slot.start }}
                          style={[styles.slot, selected === slot.start && styles.slotActive]}
                        >
                          <Text style={[styles.slotText, selected === slot.start && styles.slotTextActive]}>
                            {new Date(slot.start).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                          </Text>
                        </Pressable>
                      ))}
                  </View>
                </View>
              ))
            )}

            {openDays.length > 0 ? (
              <Pressable
                onPress={book}
                disabled={!selected || submitting}
                accessibilityRole="button"
                style={[styles.book, (!selected || submitting) && { opacity: 0.5 }]}
              >
                <Text style={styles.bookText}>
                  {submitting
                    ? "Booking…"
                    : selected
                      ? `Confirm booking for ${new Date(selected).toLocaleString()}`
                      : "Choose a time"}
                </Text>
              </Pressable>
            ) : null}
          </Panel>

          <ScreenFooter
            navigation={navigation}
            onBackToTop={() => scrollRef.current?.scrollTo({ y: 0, animated: true })}
            style={{ marginHorizontal: -spacing.lg, marginTop: spacing.sm }}
          />
        </ScrollView>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { ...typography.title, color: colors.text.primary },
  subtitle: { ...typography.small, color: colors.text.secondary },
  meta: { ...typography.caption, color: colors.text.muted, marginTop: 4 },
  available: { ...typography.caption, color: colors.primary[700], fontWeight: "700", marginTop: 4 },
  body: { ...typography.small, color: colors.text.secondary, lineHeight: 20 },
  providerRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  providerName: { ...typography.body, color: colors.text.primary, fontWeight: "700" },
  dayLabel: { ...typography.caption, color: colors.text.muted, fontWeight: "700", textTransform: "uppercase" },
  slotWrap: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 4 },
  slot: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
  },
  slotActive: { backgroundColor: colors.primary[600], borderColor: colors.primary[600] },
  slotText: { ...typography.caption, color: colors.text.secondary, fontWeight: "600" },
  slotTextActive: { color: "#fff" },
  book: {
    marginTop: spacing.md,
    backgroundColor: colors.primary[600],
    borderRadius: radius.md,
    paddingVertical: 12,
    alignItems: "center",
  },
  bookText: { ...typography.body, color: "#fff", fontWeight: "700" },
  confirmed: {
    borderWidth: 1,
    borderColor: "#a7f3d0",
    backgroundColor: "#ecfdf5",
    borderRadius: radius.md,
    padding: spacing.sm,
    gap: 4,
    marginBottom: spacing.sm,
  },
  confirmedTitle: { ...typography.small, color: "#065f46", fontWeight: "700" },
  link: { ...typography.caption, color: colors.primary[700], fontWeight: "700", textDecorationLine: "underline" },
});
