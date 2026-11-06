import { Image } from "expo-image";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { EventSummary, HomeVendor } from "../../../types";
import { colors, radius, spacing, typography } from "../../../theme/tokens";
import { formatMoney } from "../../../theme/format";
import { useAppSelector } from "../../../store";
import { saveRfqDraft, loadRfqDrafts } from "../../../api/storage";
import { createRfq, followVendor, unfollowVendor } from "../../../services/engagement.service";
import { apiErrorMessage } from "../../../api/client";
import { CardHeader, EmptyNote, HomeCard, RatingStars, Rail } from "./primitives";
import { PROFESSIONAL_SERVICE_GROUPS, TRUST_ITEMS } from "./data";

/* ------------------------------------------------------- collapsible card */

function CollapsibleCard({
  title,
  defaultOpen = false,
  children,
  subtitle,
}: {
  title: string;
  subtitle?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <HomeCard>
      <Pressable
        onPress={() => setOpen((value) => !value)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={title}
        style={styles.collapsibleHead}
      >
        <View style={{ flex: 1 }}>
          <Text style={styles.collapsibleTitle}>{title}</Text>
          {subtitle && !open ? (
            <Text style={styles.collapsibleSubtitle} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        <Ionicons
          name={open ? "chevron-up" : "chevron-down"}
          size={15}
          color={colors.primary[700]}
        />
      </Pressable>
      {open ? <View style={{ marginTop: spacing.md }}>{children}</View> : null}
    </HomeCard>
  );
}

/* --------------------------------------------------------------- RFQ form */

const RFQ_BENEFITS = [
  "Matched to eligible published suppliers",
  "Request pricing, quantities and lead times",
  "Compare quotes and contact suppliers in Messages",
  "No obligation — request as many quotes as you like",
];

function RfqField({
  label,
  value,
  onChangeText,
  placeholder,
  required,
  multiline,
  keyboardType,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  multiline?: boolean;
  keyboardType?: "default" | "numeric" | "numbers-and-punctuation";
}) {
  return (
    <View style={{ gap: 5 }}>
      <Text style={styles.fieldLabel}>
        {label.toUpperCase()}
        {required ? " *" : ""}
      </Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.text.faint}
        keyboardType={keyboardType ?? "default"}
        multiline={multiline}
        accessibilityLabel={label}
        style={[styles.input, multiline && { minHeight: 64, textAlignVertical: "top" }]}
      />
    </View>
  );
}

/** `RFQ · Request for Quotation` — same fields, rules and messages as web. */
export function RfqRequestCard({
  onOpenMessages,
  onSignIn,
}: {
  onOpenMessages: () => void;
  onSignIn: () => void;
}) {
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const [productName, setProductName] = useState("");
  const [description, setDescription] = useState("");
  const [quantity, setQuantity] = useState("");
  const [targetPrice, setTargetPrice] = useState("");
  const [location, setLocation] = useState("");
  const [specs, setSpecs] = useState("");
  const [deadline, setDeadline] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<null | "posted" | "draft">(null);
  const [error, setError] = useState("");

  async function submit() {
    if (!productName.trim() || busy) return;
    setBusy(true);
    setError("");
    setDone(null);
    const payload = {
      productName: productName.trim(),
      description: description.trim(),
      quantity: quantity.trim(),
      targetPrice: targetPrice.trim(),
      location: location.trim(),
      specs: specs.trim(),
      deadline,
    };
    try {
      if (isAuthenticated) {
        await createRfq(payload);
        setDone("posted");
      } else {
        // Device-only guest draft: never posted, never auto-submitted.
        await saveRfqDraft({
          id: `rfq-${Date.now()}`,
          ...payload,
          createdAt: new Date().toISOString(),
        });
        const drafts = await loadRfqDrafts();
        setDone(drafts.length ? "draft" : null);
        if (!drafts.length) throw new Error("draft not stored");
      }
      setProductName("");
      setDescription("");
      setQuantity("");
      setTargetPrice("");
      setSpecs("");
      setDeadline("");
    } catch (cause) {
      setError(apiErrorMessage(cause, "Something went wrong. Please try again."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <CollapsibleCard
      title="RFQ · Request for Quotation"
      subtitle="Need something custom? Post a sourcing request."
    >
      <Text style={styles.rfqKicker}>RFQ · REQUEST FOR QUOTATION</Text>
      <Text style={styles.rfqHeading}>Need Something Custom?</Text>
      <Text style={styles.rfqBody}>
        Post your sourcing request — product, quantity, target price and
        deadline. Eligible WMPC vendors can review published requests and submit
        quotes.
      </Text>
      <View style={{ gap: 5, marginTop: spacing.sm }}>
        {RFQ_BENEFITS.map((benefit) => (
          <View key={benefit} style={styles.rfqBenefit}>
            <Text style={styles.rfqTick}>✓</Text>
            <Text style={styles.rfqBenefitText}>{benefit}</Text>
          </View>
        ))}
      </View>

      <View style={styles.rfqForm}>
        <RfqField
          label="Product name"
          required
          value={productName}
          onChangeText={setProductName}
          placeholder="e.g. 100 school uniforms"
        />
        <RfqField
          label="Description"
          value={description}
          onChangeText={setDescription}
          placeholder="Describe the product, materials, sizes, colors…"
          multiline
        />
        <View style={styles.fieldRow}>
          <View style={{ flex: 1 }}>
            <RfqField
              label="Quantity"
              value={quantity}
              onChangeText={setQuantity}
              placeholder="e.g. 100 units"
            />
          </View>
          <View style={{ flex: 1 }}>
            <RfqField
              label="Target price"
              value={targetPrice}
              onChangeText={setTargetPrice}
              placeholder="e.g. ₦150,000 total"
            />
          </View>
        </View>
        <View style={styles.fieldRow}>
          <View style={{ flex: 1 }}>
            <RfqField
              label="Delivery location"
              value={location}
              onChangeText={setLocation}
              placeholder="City / State"
            />
          </View>
          <View style={{ flex: 1 }}>
            <RfqField
              label="Deadline"
              value={deadline}
              onChangeText={setDeadline}
              placeholder="YYYY-MM-DD"
            />
          </View>
        </View>
        <RfqField
          label="Specifications"
          value={specs}
          onChangeText={setSpecs}
          placeholder="Sizes, colors, certifications, packaging…"
        />

        <Pressable
          onPress={submit}
          disabled={busy || !productName.trim()}
          accessibilityRole="button"
          accessibilityLabel={isAuthenticated ? "Post your request" : "Save request draft"}
          accessibilityState={{ disabled: busy || !productName.trim() }}
          style={[
            styles.rfqSubmit,
            (busy || !productName.trim()) && { opacity: 0.6 },
          ]}
        >
          {busy ? (
            <ActivityIndicator color="#ffffff" size="small" />
          ) : (
            <Text style={styles.rfqSubmitText}>
              {isAuthenticated ? "Post Your Request" : "Save request draft"}
            </Text>
          )}
        </Pressable>
        <Text style={styles.rfqHint}>
          {isAuthenticated
            ? "Vendors reply in Messages."
            : "Sign in to receive quote replies in your Messages."}
        </Text>

        {done === "posted" ? (
          <View style={[styles.notice, styles.noticeSuccess]}>
            <Text style={styles.noticeSuccessText}>
              Request posted. Eligible suppliers can review it and respond.
            </Text>
            <Pressable onPress={onOpenMessages} accessibilityRole="button" hitSlop={6}>
              <Text style={styles.noticeLink}>Open Messages</Text>
            </Pressable>
          </View>
        ) : null}
        {done === "draft" ? (
          <View style={[styles.notice, styles.noticeSuccess]}>
            <Text style={styles.noticeSuccessText}>
              Draft saved on this device only. Sign in and submit a request to
              contact suppliers.
            </Text>
            <Pressable onPress={onSignIn} accessibilityRole="button" hitSlop={6}>
              <Text style={styles.noticeLink}>Sign in</Text>
            </Pressable>
          </View>
        ) : null}
        {error ? (
          <View style={[styles.notice, styles.noticeError]}>
            <Text style={styles.noticeErrorText}>{error}</Text>
          </View>
        ) : null}
      </View>
    </CollapsibleCard>
  );
}

/* --------------------------------------------------- professional services */

export function ProfessionalServicesCard({
  onOpenCategory,
  onSeeAll,
  onRegister,
}: {
  /** Opens the service category page for the trade (never a shop/search page). */
  onOpenCategory: (categorySlug: string) => void;
  onSeeAll: () => void;
  onRegister: () => void;
}) {
  const { width } = useWindowDimensions();
  const twoColumns = width >= 520;
  return (
    <CollapsibleCard
      title="Professional services"
      subtitle="Find a trusted professional for the job."
    >
      <Text style={styles.proBody}>
        Find a trusted professional for the job, from AC and phone repairs to
        design and legal work. Every trade opens its own service category.
      </Text>
      <Pressable
        onPress={onSeeAll}
        accessibilityRole="button"
        accessibilityLabel="See all service categories"
        style={styles.proSeeAll}
      >
        <Text style={styles.proSeeAllText}>All service categories →</Text>
      </Pressable>
      <View style={[styles.proGrid, { flexDirection: twoColumns ? "row" : "column" }]}>
        {PROFESSIONAL_SERVICE_GROUPS.map((group) => (
          <View key={group.title} style={styles.proColumn}>
            <Text style={styles.proGroupTitle}>{group.title.toUpperCase()}</Text>
            <View style={{ gap: 2 }}>
              {group.items.map((item) => (
                <Pressable
                  key={item.label}
                  onPress={() => onOpenCategory(item.category)}
                  accessibilityRole="button"
                  accessibilityLabel={`${item.label} — open the service category`}
                  style={styles.proItem}
                >
                  <Text style={styles.proItemIcon}>{item.icon}</Text>
                  <Text style={styles.proItemLabel} numberOfLines={1}>
                    {item.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        ))}
      </View>
      <View style={styles.proCta}>
        <Text style={styles.proCtaText}>
          Do you offer a professional service? Post it in the category that fits
          your trade — any WMPC account can publish a service.
        </Text>
        <Pressable
          onPress={onRegister}
          accessibilityRole="button"
          accessibilityLabel="Post your service"
          style={styles.proCtaButton}
        >
          <Text style={styles.proCtaButtonText}>Post your service</Text>
        </Pressable>
      </View>
    </CollapsibleCard>
  );
}

/* ------------------------------------------------------ top rated vendors */

export function TopRatedVendorsCard({
  vendors,
  onOpenVendor,
  onViewAll,
  onSignIn,
}: {
  vendors: HomeVendor[];
  onOpenVendor: (vendor: HomeVendor) => void;
  onViewAll: () => void;
  onSignIn: () => void;
}) {
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  return (
    <HomeCard>
      <CardHeader
        title="Top Rated Vendors"
        actionLabel="View All"
        onAction={onViewAll}
      />
      {vendors.length ? (
        <Rail accessibilityLabel="Top rated vendors" gap={spacing.sm}>
          {vendors.map((vendor) => (
            <VendorFollowCard
              key={vendor.id}
              vendor={vendor}
              isAuthenticated={isAuthenticated}
              onOpen={() => onOpenVendor(vendor)}
              onSignIn={onSignIn}
            />
          ))}
        </Rail>
      ) : (
        <EmptyNote text="Top vendors will appear after customer ratings are published." />
      )}
    </HomeCard>
  );
}

function VendorFollowCard({
  vendor,
  isAuthenticated,
  onOpen,
  onSignIn,
}: {
  vendor: HomeVendor;
  isAuthenticated: boolean;
  onOpen: () => void;
  onSignIn: () => void;
}) {
  const [following, setFollowing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function toggle() {
    if (!isAuthenticated) {
      onSignIn();
      return;
    }
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (following) await unfollowVendor(vendor.id);
      else await followVendor(vendor.id);
      setFollowing((value) => !value);
    } catch (cause) {
      setError(apiErrorMessage(cause, "Could not update follow"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.vendorCard}>
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={`Visit ${vendor.name}`}
        style={styles.vendorHead}
      >
        <View style={styles.vendorAvatar}>
          {vendor.logo ? (
            <Image source={{ uri: vendor.logo }} style={StyleSheet.absoluteFill} contentFit="cover" />
          ) : (
            <Text style={styles.vendorInitials}>{vendor.initials}</Text>
          )}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.vendorName} numberOfLines={1}>
            {vendor.name}
          </Text>
          <RatingStars rating={Number(vendor.rating ?? 0)} count={vendor.reviews} />
        </View>
      </Pressable>
      <Pressable
        onPress={toggle}
        disabled={busy}
        accessibilityRole="button"
        accessibilityLabel={following ? `Unfollow ${vendor.name}` : `Follow ${vendor.name}`}
        accessibilityState={{ selected: following, disabled: busy }}
        style={[styles.followButton, following && styles.followButtonActive]}
      >
        {busy ? (
          <ActivityIndicator size="small" color={following ? "#ffffff" : colors.primary[700]} />
        ) : (
          <Text
            style={[styles.followText, following && { color: "#ffffff" }]}
            numberOfLines={1}
          >
            {following ? "Following" : "Follow"}
          </Text>
        )}
      </Pressable>
      {error ? (
        <Text style={styles.followError} numberOfLines={2}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

/* ----------------------------------------------------------- trust bar */

export function TrustServiceBar({ onOpen }: { onOpen: (path: string) => void }) {
  return (
    <View style={styles.trustCard} accessibilityLabel="Marketplace guarantees">
      {TRUST_ITEMS.map((item, index) => {
        return (
          <Pressable
            key={item.title}
            onPress={() => onOpen(item.path)}
            accessibilityRole="button"
            accessibilityLabel={`${item.title}, ${item.text}`}
            style={[styles.trustItem, index % 2 === 1 && styles.trustDivider]}
          >
            <Ionicons name={item.icon} size={20} color={colors.primary[700]} />
            <View style={{ minWidth: 0, flex: 1 }}>
              <Text style={styles.trustTitle} numberOfLines={1}>
                {item.title}
              </Text>
              <Text style={styles.trustText} numberOfLines={1}>
                {item.text}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ------------------------------------------------------------- events */

function eventDate(value?: string) {
  if (!value) return "Date TBA";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date TBA";
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function UpcomingEventsSection({
  events,
  loading,
  onOpenEvent,
  onViewAll,
}: {
  events: EventSummary[];
  loading: boolean;
  onOpenEvent: (event: EventSummary) => void;
  onViewAll: () => void;
}) {
  const items = events.slice(0, 4);
  return (
    <View style={{ gap: spacing.sm }}>
      <View style={styles.eventsHead}>
        <View>
          <Text style={styles.eventsKicker}>EVENTS & TICKETS</Text>
          <Text style={styles.eventsTitle}>Upcoming events</Text>
        </View>
        <Pressable
          onPress={onViewAll}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="View all events"
        >
          <Text style={styles.eventsLink}>View all events</Text>
        </Pressable>
      </View>
      {loading ? (
        <View style={{ gap: spacing.sm }}>
          <View style={styles.eventSkeleton} />
          <View style={styles.eventSkeleton} />
        </View>
      ) : items.length === 0 ? (
        <View style={styles.eventsEmpty}>
          <Text style={styles.eventsEmptyText}>
            No upcoming events right now. Check back soon.
          </Text>
        </View>
      ) : (
        <View style={{ gap: spacing.sm }}>
          {items.map((event) => (
            <View key={event.id} style={styles.eventCard}>
              <Text style={styles.eventDate}>{eventDate(event.start_at)}</Text>
              <Text style={styles.eventTitle} numberOfLines={2}>
                {event.title}
              </Text>
              <Text style={styles.eventPlace} numberOfLines={1}>
                {event.is_virtual
                  ? "Online"
                  : [event.venue, event.location].filter(Boolean).join(", ") ||
                    "Location TBA"}
              </Text>
              <Pressable
                onPress={() => onOpenEvent(event)}
                accessibilityRole="button"
                accessibilityLabel={`Get tickets for ${event.title}`}
                style={styles.eventCta}
              >
                <Text style={styles.eventCtaText}>Get tickets</Text>
              </Pressable>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

/* ------------------------------------------------------ wallet summary */

export function WalletStrip({
  balance,
  currency,
  onPress,
}: {
  balance: number;
  currency: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Wallet balance ${formatMoney(balance, currency)}. Open wallet`}
      style={styles.wallet}
    >
      <View style={styles.walletIcon}>
        <Ionicons name="wallet-outline" size={17} color="#ffffff" />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.walletLabel}>WMPC Wallet</Text>
        <Text style={styles.walletValue}>{formatMoney(balance, currency)}</Text>
      </View>
      <Text style={styles.walletAction}>Top up</Text>
      <Ionicons name="chevron-forward" size={15} color={colors.text.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  collapsibleHead: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  collapsibleTitle: {
    ...typography.bodyStrong,
    fontWeight: "800",
    color: colors.text.primary,
  },
  collapsibleSubtitle: {
    ...typography.small,
    color: colors.text.muted,
    marginTop: 1,
  },

  rfqKicker: {
    ...typography.micro,
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 2,
    color: colors.primary[800],
  },
  rfqHeading: {
    ...typography.title,
    fontWeight: "900",
    color: colors.text.primary,
    marginTop: 4,
  },
  rfqBody: {
    ...typography.caption,
    color: colors.text.muted,
    lineHeight: 19,
    marginTop: 4,
  },
  rfqBenefit: { flexDirection: "row", alignItems: "center", gap: 6 },
  rfqTick: { color: "#059669", fontWeight: "800", fontSize: 11 },
  rfqBenefitText: {
    ...typography.small,
    fontWeight: "600",
    color: colors.text.secondary,
  },
  rfqForm: {
    marginTop: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.silver[50],
    gap: spacing.sm,
  },
  fieldRow: { flexDirection: "row", gap: spacing.sm },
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
    backgroundColor: "#ffffff",
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 10,
    ...typography.small,
    color: colors.text.primary,
  },
  rfqSubmit: {
    marginTop: spacing.sm,
    borderRadius: radius.md,
    backgroundColor: colors.primary[800],
    paddingVertical: 13,
    alignItems: "center",
  },
  rfqSubmitText: { ...typography.caption, fontWeight: "800", color: "#ffffff" },
  rfqHint: {
    ...typography.micro,
    fontSize: 9,
    color: colors.text.faint,
    textAlign: "center",
  },
  notice: { marginTop: spacing.sm, borderRadius: radius.md, padding: spacing.sm },
  noticeSuccess: { backgroundColor: "#ecfdf5" },
  noticeSuccessText: { ...typography.small, color: "#065f46", fontWeight: "600" },
  noticeError: { backgroundColor: "#fef2f2" },
  noticeErrorText: { ...typography.small, color: "#991b1b", fontWeight: "600" },
  noticeLink: {
    ...typography.small,
    color: colors.primary[700],
    fontWeight: "800",
    marginTop: 4,
  },

  proSeeAll: { alignSelf: "flex-start", paddingVertical: 4 },
  proSeeAllText: { ...typography.micro, fontSize: 10, fontWeight: "800", color: colors.primary[700], letterSpacing: 0 },
  proBody: { ...typography.caption, color: colors.text.muted, marginBottom: spacing.md },
  proGrid: { flexWrap: "wrap", gap: spacing.md },
  proColumn: { flex: 1, minWidth: 150 },
  proGroupTitle: {
    ...typography.micro,
    fontSize: 9,
    letterSpacing: 1.4,
    fontWeight: "800",
    color: colors.text.muted,
    marginBottom: 5,
  },
  proItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingVertical: 7,
    paddingHorizontal: 4,
    borderRadius: radius.sm,
  },
  proItemIcon: { fontSize: 13 },
  proItemLabel: {
    ...typography.small,
    fontWeight: "600",
    color: colors.text.secondary,
    flex: 1,
  },
  proCta: {
    marginTop: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.silver[400],
    backgroundColor: colors.silver[100],
    padding: spacing.md,
    gap: spacing.sm,
  },
  proCtaText: { ...typography.small, color: colors.text.secondary, fontWeight: "600" },
  proCtaButton: {
    backgroundColor: colors.primary[800],
    borderRadius: radius.md,
    paddingVertical: 10,
    paddingHorizontal: spacing.md,
    alignSelf: "flex-start",
  },
  proCtaButtonText: { ...typography.small, fontWeight: "800", color: "#ffffff" },

  vendorCard: {
    width: 236,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    padding: spacing.sm + 2,
    gap: spacing.sm,
  },
  vendorHead: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  vendorAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    overflow: "hidden",
    backgroundColor: colors.chrome[900],
    alignItems: "center",
    justifyContent: "center",
  },
  vendorInitials: {
    ...typography.micro,
    fontSize: 10,
    fontWeight: "900",
    color: "#ffffff",
    letterSpacing: 0.4,
  },
  vendorName: {
    ...typography.micro,
    fontSize: 11,
    fontWeight: "800",
    color: colors.text.primary,
    letterSpacing: 0,
  },
  followButton: {
    alignSelf: "flex-start",
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.primary[200],
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    minWidth: 78,
    alignItems: "center",
  },
  followButtonActive: {
    backgroundColor: colors.primary[700],
    borderColor: colors.primary[700],
  },
  followText: {
    ...typography.micro,
    fontSize: 9,
    fontWeight: "800",
    color: colors.primary[700],
  },
  followError: { ...typography.micro, fontSize: 8, color: "#b91c1c" },

  trustCard: {
    flexDirection: "row",
    flexWrap: "wrap",
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    overflow: "hidden",
  },
  trustItem: {
    width: "50%",
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.silver[200],
  },
  trustDivider: {
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderLeftColor: colors.silver[200],
  },
  trustTitle: { ...typography.micro, fontSize: 10, fontWeight: "800", color: colors.text.primary, letterSpacing: 0 },
  trustText: { ...typography.micro, fontSize: 8, color: colors.text.muted, letterSpacing: 0 },

  eventsHead: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  eventsKicker: {
    ...typography.micro,
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 1.6,
    color: colors.primary[700],
  },
  eventsTitle: { ...typography.title, fontWeight: "900", color: colors.text.primary },
  eventsLink: { ...typography.small, fontWeight: "800", color: colors.primary[700] },
  eventSkeleton: { height: 96, borderRadius: radius.xl, backgroundColor: colors.silver[200] },
  eventsEmpty: {
    borderRadius: radius.xl,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.silver[400],
    backgroundColor: colors.surface,
    padding: spacing.lg,
  },
  eventsEmptyText: { ...typography.small, color: colors.text.muted, textAlign: "center" },
  eventCard: {
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    padding: spacing.md,
    gap: 3,
  },
  eventDate: {
    ...typography.micro,
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.8,
    color: colors.text.muted,
  },
  eventTitle: { ...typography.caption, fontWeight: "800", color: colors.text.primary },
  eventPlace: { ...typography.small, color: colors.text.muted },
  eventCta: {
    alignSelf: "flex-start",
    marginTop: spacing.sm,
    backgroundColor: colors.primary[700],
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
  },
  eventCtaText: { ...typography.micro, fontSize: 9, fontWeight: "800", color: "#ffffff" },

  wallet: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
  },
  walletIcon: {
    width: 34,
    height: 34,
    borderRadius: radius.md,
    backgroundColor: colors.chrome[900],
    alignItems: "center",
    justifyContent: "center",
  },
  walletLabel: { ...typography.micro, color: colors.text.muted, fontWeight: "700" },
  walletValue: { ...typography.subtitle, color: colors.text.primary },
  walletAction: { ...typography.micro, fontSize: 9, fontWeight: "800", color: colors.primary[700] },
});
