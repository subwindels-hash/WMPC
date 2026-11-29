import React, { useState } from "react";
import { ScrollView, StyleSheet, Text, View, Pressable } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import {
  AppHeader,
  Badge,
  Panel,
  Screen,
  SectionHeader,
} from "../../components/ui/Layout";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { EmptyState } from "../../components/ui/EmptyState";
import { ListSkeleton } from "../../components/ui/Loading";
import { useAsync } from "../../hooks/useAsync";
import { useToast } from "../../components/feedback/Toast";
import { apiErrorMessage } from "../../api/client";
import { useAppSelector } from "../../store";
import { formatDate, formatMoney } from "../../theme/format";
import { colors, radius, spacing, typography } from "../../theme/tokens";
import type { RootStackParamList } from "../../navigation/types";
import {
  createForumPost,
  createForumTopic,
  enrollInCourse,
  getCourseChapters,
  getCourseEnrollment,
  getForumCategories,
  getForumPosts,
  getForumTopicDetail,
  getForumTopics,
  getMyFlightBookings,
  getMyInstallmentPlans,
  payInstallmentSchedule,
  payoffInstallmentPlan,
  searchFlights,
  updateCourseProgress,
  type FlightOffer,
} from "../../services/parity.service";

type CourseProps = NativeStackScreenProps<RootStackParamList, "CoursePlayer">;
type FlightProps = NativeStackScreenProps<RootStackParamList, "Flights">;
type InstallmentProps = NativeStackScreenProps<RootStackParamList, "Installments">;
type ForumProps = NativeStackScreenProps<RootStackParamList, "Forum">;
type ForumTopicProps = NativeStackScreenProps<RootStackParamList, "ForumTopic">;

// ============================================================================
// 1. Course Player Screen (/courses/:id)
// ============================================================================

export function CoursePlayerScreen({ navigation, route }: CourseProps) {
  const { id, title } = route.params;
  const toast = useToast();
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const [busyLesson, setBusyLesson] = useState<number | null>(null);
  const [enrolling, setEnrolling] = useState(false);

  const chapters = useAsync(() => getCourseChapters(id), [id]);
  const enrollment = useAsync(() => getCourseEnrollment(id), [id], {
    skip: !isAuthenticated,
  });

  async function handleEnroll() {
    if (!isAuthenticated) {
      navigation.navigate("Auth");
      return;
    }
    setEnrolling(true);
    try {
      await enrollInCourse(id);
      toast.show("Enrolled in course!", "success");
      enrollment.reload();
    } catch (err) {
      toast.show(apiErrorMessage(err), "error");
    } finally {
      setEnrolling(false);
    }
  }

  async function markLessonComplete(lessonId: number) {
    if (!isAuthenticated) {
      navigation.navigate("Auth");
      return;
    }
    setBusyLesson(lessonId);
    try {
      await updateCourseProgress(id, lessonId, true);
      toast.show("Lesson marked complete", "success");
      enrollment.reload();
    } catch (err) {
      toast.show(apiErrorMessage(err), "error");
    } finally {
      setBusyLesson(null);
    }
  }

  const completedIds = new Set(enrollment.data?.completed_lessons ?? []);

  return (
    <Screen edges={false}>
      <AppHeader
        title={title || `Course #${id}`}
        subtitle={
          enrollment.data?.progress_pct != null
            ? `${Math.round(Number(enrollment.data.progress_pct))}% completed`
            : "Curriculum & lessons"
        }
        onBack={() => navigation.goBack()}
      />
      <ScrollView contentContainerStyle={styles.scroll}>
        {!enrollment.data && (
          <Panel>
            <Text style={styles.heading}>Start Learning</Text>
            <Text style={styles.subtext}>
              Track lesson completion and access course materials across Web and Mobile.
            </Text>
            <View style={{ marginTop: spacing.sm }}>
              <Button
                title={enrolling ? "Enrolling…" : "Enroll / Sync Progress"}
                onPress={handleEnroll}
                loading={enrolling}
              />
            </View>
          </Panel>
        )}

        {chapters.loading ? (
          <ListSkeleton rows={3} />
        ) : !chapters.data?.length ? (
          <EmptyState
            icon="school-outline"
            title="Curriculum coming soon"
            message="The instructor has not published chapters for this course yet."
            actionLabel="View product page"
            onAction={() => navigation.navigate("Product", { id })}
          />
        ) : (
          chapters.data.map((chapter, idx) => (
            <Panel key={chapter.id}>
              <Text style={styles.heading}>
                Chapter {idx + 1}: {chapter.title}
              </Text>
              <View style={{ marginTop: spacing.sm, gap: spacing.xs }}>
                {(chapter.lessons ?? []).map((lesson) => {
                  const done = completedIds.has(lesson.id);
                  return (
                    <View key={lesson.id} style={styles.lessonRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.lessonTitle}>
                          {done ? "✓ " : "○ "}
                          {lesson.title}
                        </Text>
                        {lesson.duration_minutes ? (
                          <Text style={styles.metaText}>
                            {lesson.duration_minutes} min
                          </Text>
                        ) : null}
                      </View>
                      <Button
                        title={done ? "Done" : "Complete"}
                        size="sm"
                        variant={done ? "secondary" : "primary"}
                        loading={busyLesson === lesson.id}
                        onPress={() => markLessonComplete(lesson.id)}
                      />
                    </View>
                  );
                })}
              </View>
            </Panel>
          ))
        )}
      </ScrollView>
    </Screen>
  );
}

// ============================================================================
// 2. Flight Search & Bookings Screen (/flights)
// ============================================================================

export function FlightsScreen({ navigation }: FlightProps) {
  const toast = useToast();
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const [origin, setOrigin] = useState("LOS");
  const [destination, setDestination] = useState("ABV");
  const [departureDate, setDepartureDate] = useState(
    new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10),
  );
  const [searching, setSearching] = useState(false);
  const [offers, setOffers] = useState<FlightOffer[]>([]);
  const [searchedOnce, setSearchedOnce] = useState(false);

  const bookings = useAsync(getMyFlightBookings, [], { skip: !isAuthenticated });

  async function handleSearch() {
    if (origin.trim().length < 3 || destination.trim().length < 3) {
      toast.show("Enter 3-letter IATA airport codes (e.g. LOS, ABV)", "error");
      return;
    }
    setSearching(true);
    setSearchedOnce(true);
    try {
      const results = await searchFlights({
        origin: origin.trim().toUpperCase(),
        destination: destination.trim().toUpperCase(),
        departureDate: departureDate.trim(),
        adults: 1,
        cabin: "ECONOMY",
      });
      setOffers(results);
    } catch (err) {
      setOffers([]);
      toast.show(apiErrorMessage(err), "error");
    } finally {
      setSearching(false);
    }
  }

  return (
    <Screen edges={false}>
      <AppHeader
        title="Flights & Travel"
        subtitle="Search live airline routes & manage bookings"
        onBack={() => navigation.goBack()}
      />
      <ScrollView contentContainerStyle={styles.scroll}>
        <Panel>
          <SectionHeader title="Search Flights" />
          <View style={{ gap: spacing.sm, marginTop: spacing.xs }}>
            <Input
              label="Origin (IATA)"
              value={origin}
              onChangeText={setOrigin}
              autoCapitalize="characters"
              placeholder="LOS"
            />
            <Input
              label="Destination (IATA)"
              value={destination}
              onChangeText={setDestination}
              autoCapitalize="characters"
              placeholder="ABV"
            />
            <Input
              label="Departure Date (YYYY-MM-DD)"
              value={departureDate}
              onChangeText={setDepartureDate}
              placeholder="2026-12-15"
            />
            <Button
              title={searching ? "Searching airlines…" : "Search Flights"}
              onPress={handleSearch}
              loading={searching}
            />
          </View>
        </Panel>

        {searchedOnce && (
          <Panel>
            <SectionHeader title={`Available Offers (${offers.length})`} />
            {offers.length === 0 ? (
              <Text style={styles.subtext}>
                No live supplier offers returned for {origin.toUpperCase()} →{" "}
                {destination.toUpperCase()} on {departureDate}.
              </Text>
            ) : (
              offers.map((offer, i) => (
                <View key={String(offer.id ?? offer.offerId ?? i)} style={styles.cardItem}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lessonTitle}>
                      {offer.airlineName || offer.airlineCode || "Airline"} ·{" "}
                      {offer.origin} → {offer.destination}
                    </Text>
                    <Text style={styles.metaText}>
                      {offer.flightNumber ? `${offer.flightNumber} · ` : ""}
                      {offer.cabin || "ECONOMY"}
                    </Text>
                  </View>
                  <Text style={styles.priceText}>
                    {formatMoney(offer.price, offer.currency || "NGN")}
                  </Text>
                </View>
              ))
            )}
          </Panel>
        )}

        {isAuthenticated && (
          <Panel>
            <SectionHeader title="My Flight Bookings" />
            {bookings.loading ? (
              <ListSkeleton rows={2} />
            ) : !bookings.data?.length ? (
              <Text style={styles.subtext}>You have no flight reservations yet.</Text>
            ) : (
              bookings.data.map((b) => (
                <View key={b.id} style={styles.cardItem}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lessonTitle}>
                      {b.booking_ref || `Booking #${b.id}`}
                    </Text>
                    <Text style={styles.metaText}>
                      {b.origin && b.destination ? `${b.origin} → ${b.destination} · ` : ""}
                      {b.status}
                    </Text>
                  </View>
                  {b.total_amount != null && (
                    <Text style={styles.priceText}>
                      {formatMoney(Number(b.total_amount), b.currency || "NGN")}
                    </Text>
                  )}
                </View>
              ))
            )}
          </Panel>
        )}
      </ScrollView>
    </Screen>
  );
}

// ============================================================================
// 3. Installments / Pay-Over-Time Screen (/installments)
// ============================================================================

export function InstallmentsScreen({ navigation }: InstallmentProps) {
  const toast = useToast();
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const plans = useAsync(getMyInstallmentPlans, [], { skip: !isAuthenticated });

  if (!isAuthenticated) {
    return (
      <Screen edges={false}>
        <AppHeader title="Installment Plans" onBack={() => navigation.goBack()} />
        <EmptyState
          icon="calendar-outline"
          title="Sign in to view installment plans"
          message="Track scheduled payments and pay off active installment purchases."
          actionLabel="Sign in"
          onAction={() => navigation.navigate("Auth")}
        />
      </Screen>
    );
  }

  async function handlePaySchedule(scheduleId: number) {
    setBusyKey(`sched-${scheduleId}`);
    try {
      await payInstallmentSchedule(scheduleId);
      toast.show("Installment payment processed!", "success");
      plans.reload();
    } catch (err) {
      toast.show(apiErrorMessage(err), "error");
    } finally {
      setBusyKey(null);
    }
  }

  async function handlePayoff(planId: number) {
    setBusyKey(`plan-${planId}`);
    try {
      await payoffInstallmentPlan(planId);
      toast.show("Plan paid off in full!", "success");
      plans.reload();
    } catch (err) {
      toast.show(apiErrorMessage(err), "error");
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <Screen edges={false}>
      <AppHeader
        title="Installment Plans"
        subtitle="Flexible milestone & pay-over-time orders"
        onBack={() => navigation.goBack()}
      />
      <ScrollView contentContainerStyle={styles.scroll}>
        {plans.loading ? (
          <ListSkeleton rows={3} />
        ) : !plans.data?.length ? (
          <EmptyState
            icon="card-outline"
            title="No installment plans yet"
            message="Eligible marketplace products with installment options will appear here after checkout."
            actionLabel="Browse products"
            onAction={() => navigation.navigate("ProductList", { title: "Shop products" })}
          />
        ) : (
          plans.data.map((plan) => {
            const currency = plan.currency || "NGN";
            return (
              <Panel key={plan.id}>
                <View style={styles.rowBetween}>
                  <Text style={styles.heading}>
                    {plan.product?.name || `Plan #${plan.id}`}
                  </Text>
                  <Badge label={plan.status} tone={plan.status === "COMPLETED" ? "success" : "info"} />
                </View>
                <Text style={styles.subtext}>
                  Total: {formatMoney(Number(plan.total_amount), currency)}
                  {plan.paid_amount != null
                    ? ` · Paid: ${formatMoney(Number(plan.paid_amount), currency)}`
                    : ""}
                </Text>

                <View style={{ marginTop: spacing.sm, gap: spacing.xs }}>
                  {(plan.schedules ?? []).map((sched) => (
                    <View key={sched.id} style={styles.lessonRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.lessonTitle}>
                          {formatMoney(Number(sched.amount), currency)} · {sched.status}
                        </Text>
                        <Text style={styles.metaText}>
                          Due {formatDate(sched.due_date)}
                        </Text>
                      </View>
                      {sched.status !== "PAID" && (
                        <Button
                          title="Pay"
                          size="sm"
                          loading={busyKey === `sched-${sched.id}`}
                          onPress={() => handlePaySchedule(sched.id)}
                        />
                      )}
                    </View>
                  ))}
                </View>

                {plan.status === "ACTIVE" && (
                  <View style={{ marginTop: spacing.sm }}>
                    <Button
                      title="Pay Remaining Balance"
                      variant="secondary"
                      loading={busyKey === `plan-${plan.id}`}
                      onPress={() => handlePayoff(plan.id)}
                    />
                  </View>
                )}
              </Panel>
            );
          })
        )}
      </ScrollView>
    </Screen>
  );
}

// ============================================================================
// 4. Community Forum & Topic Discussion Screens (/forum & /forum/:topicId)
// ============================================================================

export function ForumScreen({ navigation }: ForumProps) {
  const toast = useToast();
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const [selectedCategory, setSelectedCategory] = useState<number | undefined>(undefined);
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const categories = useAsync(getForumCategories, []);
  const topics = useAsync(() => getForumTopics(selectedCategory), [selectedCategory]);

  async function handleCreateTopic() {
    const catId = selectedCategory ?? categories.data?.[0]?.id;
    if (!catId) {
      toast.show("Select a forum category first", "error");
      return;
    }
    if (title.trim().length < 4 || body.trim().length < 5) {
      toast.show("Enter a topic title and message", "error");
      return;
    }
    setSubmitting(true);
    try {
      const created = await createForumTopic({
        categoryId: catId,
        title: title.trim(),
        body: body.trim(),
      });
      setTitle("");
      setBody("");
      setCreating(false);
      toast.show("Topic posted!", "success");
      topics.reload();
      if (created?.id) {
        navigation.navigate("ForumTopic", { topicId: created.id, title: created.title });
      }
    } catch (err) {
      toast.show(apiErrorMessage(err), "error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Screen edges={false}>
      <AppHeader
        title="WMPC Community Forum"
        subtitle="Buyer tips, vendor discussions & announcements"
        onBack={() => navigation.goBack()}
      />
      <ScrollView contentContainerStyle={styles.scroll}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          <Pressable
            onPress={() => setSelectedCategory(undefined)}
            style={[styles.chip, selectedCategory === undefined && styles.chipActive]}
          >
            <Text style={[styles.chipText, selectedCategory === undefined && styles.chipTextActive]}>
              All Topics
            </Text>
          </Pressable>
          {(categories.data ?? []).map((cat) => (
            <Pressable
              key={cat.id}
              onPress={() => setSelectedCategory(cat.id)}
              style={[styles.chip, selectedCategory === cat.id && styles.chipActive]}
            >
              <Text style={[styles.chipText, selectedCategory === cat.id && styles.chipTextActive]}>
                {cat.name}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        {isAuthenticated ? (
          creating ? (
            <Panel>
              <SectionHeader title="Start a Discussion" />
              <View style={{ gap: spacing.sm, marginTop: spacing.xs }}>
                <Input
                  label="Topic Title"
                  value={title}
                  onChangeText={setTitle}
                  placeholder="What would you like to discuss?"
                />
                <Input
                  label="Details"
                  value={body}
                  onChangeText={setBody}
                  multiline
                  placeholder="Share context with the WMPC community…"
                />
                <View style={{ flexDirection: "row", gap: spacing.sm }}>
                  <Button title="Publish" onPress={handleCreateTopic} loading={submitting} />
                  <Button title="Cancel" variant="secondary" onPress={() => setCreating(false)} />
                </View>
              </View>
            </Panel>
          ) : (
            <Button title="+ New Community Topic" onPress={() => setCreating(true)} />
          )
        ) : null}

        {topics.loading ? (
          <ListSkeleton rows={4} />
        ) : !topics.data?.length ? (
          <EmptyState
            icon="chatbubbles-outline"
            title="No discussions yet"
            message="Start the first conversation in this community channel."
          />
        ) : (
          topics.data.map((topic) => (
            <Pressable
              key={topic.id}
              onPress={() =>
                navigation.navigate("ForumTopic", {
                  topicId: topic.id,
                  title: topic.title,
                })
              }
            >
              <Panel>
                <Text style={styles.heading}>{topic.title}</Text>
                {topic.body ? (
                  <Text style={styles.subtext} numberOfLines={2}>
                    {topic.body}
                  </Text>
                ) : null}
                <Text style={[styles.metaText, { marginTop: 6 }]}>
                  {topic.author?.first_name || "Member"} · {formatDate(topic.created_at)}
                </Text>
              </Panel>
            </Pressable>
          ))
        )}
      </ScrollView>
    </Screen>
  );
}

export function ForumTopicScreen({ navigation, route }: ForumTopicProps) {
  const { topicId, title } = route.params;
  const toast = useToast();
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);
  const [reply, setReply] = useState("");
  const [posting, setPosting] = useState(false);

  const topic = useAsync(() => getForumTopicDetail(topicId), [topicId]);
  const posts = useAsync(() => getForumPosts(topicId), [topicId]);

  async function handleReply() {
    if (reply.trim().length < 2) return;
    setPosting(true);
    try {
      await createForumPost(topicId, reply.trim());
      setReply("");
      toast.show("Reply posted", "success");
      posts.reload();
    } catch (err) {
      toast.show(apiErrorMessage(err), "error");
    } finally {
      setPosting(false);
    }
  }

  return (
    <Screen edges={false}>
      <AppHeader
        title={topic.data?.title || title || "Discussion"}
        onBack={() => navigation.goBack()}
      />
      <ScrollView contentContainerStyle={styles.scroll}>
        {topic.data && (
          <Panel>
            <Text style={styles.heading}>{topic.data.title}</Text>
            {topic.data.body ? <Text style={styles.subtext}>{topic.data.body}</Text> : null}
            <Text style={[styles.metaText, { marginTop: 6 }]}>
              Posted {formatDate(topic.data.created_at)}
            </Text>
          </Panel>
        )}

        <SectionHeader title={`Replies (${posts.data?.length ?? 0})`} />
        {posts.loading ? (
          <ListSkeleton rows={2} />
        ) : (
          (posts.data ?? []).map((post) => (
            <Panel key={post.id}>
              <Text style={styles.subtext}>{post.body}</Text>
              <Text style={[styles.metaText, { marginTop: 4 }]}>
                {post.author?.first_name || "Community Member"} · {formatDate(post.created_at)}
              </Text>
            </Panel>
          ))
        )}

        {isAuthenticated ? (
          <Panel>
            <Input
              label="Write a reply"
              value={reply}
              onChangeText={setReply}
              multiline
              placeholder="Add to the discussion…"
            />
            <View style={{ marginTop: spacing.sm }}>
              <Button title="Post Reply" onPress={handleReply} loading={posting} />
            </View>
          </Panel>
        ) : (
          <Button title="Sign in to reply" onPress={() => navigation.navigate("Auth")} />
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: {
    padding: spacing.lg,
    gap: spacing.md,
    paddingBottom: spacing.xxl,
  },
  heading: {
    ...typography.subtitle,
    color: colors.text.primary,
  },
  subtext: {
    ...typography.body,
    color: colors.text.secondary,
    marginTop: 4,
  },
  metaText: {
    ...typography.caption,
    color: colors.text.muted,
  },
  lessonRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    paddingVertical: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  lessonTitle: {
    ...typography.body,
    fontWeight: "600",
    color: colors.text.primary,
  },
  priceText: {
    ...typography.subtitle,
    color: colors.primary[700],
  },
  cardItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipActive: {
    borderColor: colors.primary[600],
    backgroundColor: colors.primary[50],
  },
  chipText: {
    ...typography.caption,
    color: colors.text.secondary,
  },
  chipTextActive: {
    color: colors.primary[700],
    fontWeight: "700",
  },
});
