import React, { useMemo, useState } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BrandLockup } from "../brand/BrandLockup";
import { BottomSheet } from "../ui/Sheet";
import { useAppDispatch, useAppSelector } from "../../store";
import { setCurrency, setLocale } from "../../store/prefsSlice";
import { useCopy, SUPPORTED_LANGUAGES } from "../../lib/i18n";
import type { FooterCopyKey } from "../../lib/footerCopy.generated";
import { DISPLAY_CURRENCIES, findCurrency } from "../../theme/format";
import { colors, radius, spacing, typography } from "../../theme/tokens";

/**
 * WMPC mobile footer.
 *
 * Structure follows the familiar Amazon mobile footer — one full-width
 * "Back to top" strip, stacked link groups, a language/currency band, legal
 * links and the brand/copyright block — while keeping WMPC's own identity:
 * the official lockup, the marketplace chrome palette (#37475A / #232F3E /
 * #131A22), branded payment marks and the "Proudly Powered by WIL.®" credit.
 *
 * Every destination below is a real mobile route (see
 * `navigation/linkRouter.ts`); `__tests__/mobileFooter.test.tsx` fails if a row
 * ever points at a path the router cannot resolve.
 *
 * Copy comes from `lib/i18n` (the shared web translation catalogue), the
 * language/currency controls write the existing `prefs` slice, and account
 * rows respect the signed-in state and role.
 */

export type FooterLink = {
  key: FooterCopyKey;
  path: string;
  /** Hidden from guests — tapping when signed out opens sign-in instead. */
  auth?: boolean;
  /** Only rendered for these roles (role gates mirror the web sidebar). */
  roles?: ("VENDOR" | "CUSTOMER" | "ADMIN")[];
};

export type FooterGroup = {
  key: FooterCopyKey;
  icon: keyof typeof Ionicons.glyphMap;
  links: FooterLink[];
};

export const FOOTER_GROUPS: FooterGroup[] = [
  {
    key: "Let Us Help You",
    icon: "help-buoy-outline",
    links: [
      { key: "My Account", path: "/profile", auth: true },
      { key: "My orders", path: "/orders", auth: true },
      { key: "Wishlist", path: "/wishlist", auth: true },
      { key: "Shopping cart", path: "/cart" },
      { key: "Track order", path: "/track-order" },
      { key: "Messages", path: "/messages", auth: true },
      { key: "My wallet", path: "/wallet", auth: true },
      { key: "Appointments & bookings", path: "/bookings", auth: true },
      { key: "Help Center", path: "/help" },
      { key: "FAQs", path: "/faq" },
      { key: "Customer care", path: "/customer-care" },
      { key: "Returns & refunds", path: "/returns" },
    ],
  },
  {
    key: "Shop",
    icon: "bag-handle-outline",
    links: [
      { key: "All Categories", path: "/categories" },
      { key: "Shop all products", path: "/products" },
      { key: "Deals", path: "/deals" },
      { key: "Live shopping", path: "/live" },
      { key: "Food vendors", path: "/food" },
      { key: "Events & tickets", path: "/events" },
      { key: "Live auctions", path: "/auctions" },
      { key: "Buy a Gift Card", path: "/gift-cards" },
    ],
  },
  {
    key: "Services & Experiences",
    icon: "construct-outline",
    links: [
      { key: "Professional services", path: "/service-categories" },
      { key: "Vendor Stores", path: "/vendors" },
      { key: "All services", path: "/services" },
      { key: "Register as a service provider", path: "/services/post" },
    ],
  },
  {
    key: "Make Money with Us",
    icon: "storefront-outline",
    links: [
      { key: "Sell on WMPC", path: "/sell" },
      { key: "Become a Seller", path: "/vendor/register" },
      { key: "Dashboard", path: "/vendor", roles: ["VENDOR"] },
      { key: "Plans & pricing", path: "/plans" },
      { key: "Subscriptions", path: "/subscriptions" },
      { key: "Affiliate programme", path: "/affiliate" },
    ],
  },
  {
    key: "Get to Know Us",
    icon: "business-outline",
    links: [
      { key: "About WMPC", path: "/about" },
      { key: "Contact us", path: "/contact" },
      { key: "Blog & stories", path: "/blog" },
      { key: "Trust & safety", path: "/trust-reputation" },
      { key: "Security", path: "/security" },
    ],
  },
];

export const FOOTER_LEGAL_LINKS: { key: FooterCopyKey; path: string }[] = [
  { key: "Terms of service", path: "/terms" },
  { key: "Privacy policy", path: "/privacy" },
  { key: "Payment information", path: "/payment-information" },
  { key: "Shipping & delivery", path: "/shipping" },
  { key: "Returns & refunds", path: "/returns" },
  { key: "Marketplace policies", path: "/policies" },
  { key: "Accessibility", path: "/accessibility" },
];

const PAYMENT_MARKS = ["VISA", "Mastercard", "Verve", "Paystack", "Flutterwave"];

export interface MobileFooterProps {
  /** Existing WMPC path router (screens pass `openPath`). */
  onOpen: (path: string) => void;
  /** Scrolls the hosting screen to the top. Falls back to the homepage. */
  onBackToTop?: () => void;
  style?: object;
  /**
   * Sit flush against a bar rendered directly below the footer — the icon-only
   * bottom tab bar. The bar already owns the device safe-area inset, and the
   * hosting screen drops its own bottom padding, so the dark legal band ends
   * exactly where the bar starts instead of leaving a white gap above it.
   *
   * Leave false on stack screens (product, checkout, …) whose content ends at
   * the device edge: there the footer still needs the safe-area padding.
   */
  flush?: boolean;
}

/**
 * Space the footer leaves *below* its last band.
 *
 * On a tab screen the icon bar underneath already covers the device inset, so a
 * flush footer contributes nothing and its dark band meets the bar exactly. On a
 * stack screen the content ends at the device edge, so the inset must be kept.
 */
export function footerBottomSpace(flush: boolean, inset: number): number {
  return flush ? 0 : inset;
}

export function MobileFooter({
  onOpen,
  onBackToTop,
  style,
  flush = false,
}: MobileFooterProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const dispatch = useAppDispatch();
  const { language, rtl, t } = useCopy();
  const currency = useAppSelector((state) => state.prefs.currency);
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);
  const role = useAppSelector((state) => state.auth.user?.roleName);
  const locationLabel = useAppSelector((state) => state.location.location.label);
  const [sheet, setSheet] = useState<"language" | "currency" | null>(null);

  const wide = width >= 720;
  const currencyOption = findCurrency(currency);
  const align = rtl ? ("right" as const) : ("left" as const);

  const groups = useMemo(
    () =>
      FOOTER_GROUPS.map((group) => ({
        ...group,
        // Role-gated rows (vendor dashboard) only render for that role; the
        // backend still re-checks every permission.
        links: group.links.filter(
          (link) => !link.roles || (role ? link.roles.includes(role as never) : false),
        ),
      })).filter((group) => group.links.length > 0),
    [role],
  );

  /** Account rows send guests to sign-in instead of an empty screen. */
  const open = (link: FooterLink) => {
    if (link.auth && !isAuthenticated) {
      onOpen("/login");
      return;
    }
    onOpen(link.path);
  };

  const row = (label: string, onPress: () => void, accessibilityLabel?: string) => (
    <Pressable
      key={label}
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={accessibilityLabel ?? label}
      style={({ pressed }) => [
        styles.link,
        rtl && styles.rowReverse,
        pressed && styles.pressed,
      ]}
    >
      <Text style={[styles.linkText, { textAlign: align }]} numberOfLines={2}>
        {label}
      </Text>
    </Pressable>
  );

  return (
    <View style={[styles.root, style]} accessibilityLabel="WMPC footer">
      {/* A · Back to top */}
      <Pressable
        onPress={() => (onBackToTop ? onBackToTop() : onOpen("/"))}
        accessibilityRole="button"
        accessibilityLabel={t("Back to top")}
        accessibilityHint="Scrolls this page back to the top"
        style={({ pressed }) => [styles.backToTop, pressed && styles.pressed]}
      >
        <Ionicons name="chevron-up" size={16} color="#ffffff" />
        <Text style={styles.backToTopText}>{t("Back to top")}</Text>
      </Pressable>

      {/* B · Sign-in band (only while signed out, like the reference) */}
      {!isAuthenticated ? (
        <View style={styles.signInBand}>
          <Pressable
            onPress={() => onOpen("/login")}
            accessibilityRole="button"
            accessibilityLabel={t("Sign in")}
            style={({ pressed }) => [styles.signInButton, pressed && styles.pressed]}
          >
            <Text style={styles.signInButtonText}>{t("Sign in")}</Text>
          </Pressable>
          <Pressable
            onPress={() => onOpen("/register")}
            accessibilityRole="link"
            accessibilityLabel={t("Create account")}
            hitSlop={6}
            style={({ pressed }) => pressed && styles.pressed}
          >
            <Text style={[styles.newCustomerText, { textAlign: "center" }]}>
              {t("Create account")}
            </Text>
          </Pressable>
        </View>
      ) : null}

      {/* C · Link groups — stacked on phones, side by side on tablets */}
      <View style={[styles.groupsBand, wide && styles.groupsBandWide]}>
        {groups.map((group) => (
          <View
            key={group.key}
            style={[styles.group, wide && styles.groupWide]}
          >
            <View style={[styles.groupHead, rtl && styles.rowReverse]}>
              <Ionicons name={group.icon} size={13} color="#ffffff" />
              <Text
                style={[styles.groupTitle, { textAlign: align }]}
                accessibilityRole="header"
              >
                {t(group.key)}
              </Text>
            </View>
            {group.links.map((link) => row(t(link.key), () => open(link)))}
          </View>
        ))}
      </View>

      {/* D · Language, currency and delivery country */}
      <View style={styles.localeBand}>
        <Text style={[styles.localeTitle, { textAlign: align }]} accessibilityRole="header">
          {t("Language and currency")}
        </Text>
        <Pressable
          onPress={() => setSheet("language")}
          accessibilityRole="button"
          accessibilityLabel={`${t("Language")}: ${language.label}. Change language`}
          style={({ pressed }) => [
            styles.localeRow,
            rtl && styles.rowReverse,
            pressed && styles.pressed,
          ]}
        >
          <Ionicons name="globe-outline" size={14} color={colors.chrome.muted} />
          <Text style={[styles.localeLabel, { textAlign: align }]}>{t("Language")}</Text>
          <Text style={styles.localeValue}>
            {language.code.toUpperCase()} · {language.label}
          </Text>
          <Ionicons name="chevron-down" size={14} color={colors.chrome.muted} />
        </Pressable>
        <Pressable
          onPress={() => setSheet("currency")}
          accessibilityRole="button"
          accessibilityLabel={`${t("Currency")}: ${currencyOption.code}. Change currency`}
          style={({ pressed }) => [
            styles.localeRow,
            rtl && styles.rowReverse,
            pressed && styles.pressed,
          ]}
        >
          <Ionicons name="cash-outline" size={14} color={colors.chrome.muted} />
          <Text style={[styles.localeLabel, { textAlign: align }]}>{t("Currency")}</Text>
          <Text style={styles.localeValue}>
            {currencyOption.symbol} {currencyOption.code}
          </Text>
          <Ionicons name="chevron-down" size={14} color={colors.chrome.muted} />
        </Pressable>
        <Pressable
          onPress={() => onOpen("/location")}
          accessibilityRole="link"
          accessibilityLabel={`${t("Deliver to")} ${locationLabel}`}
          style={({ pressed }) => [
            styles.localeRow,
            rtl && styles.rowReverse,
            pressed && styles.pressed,
          ]}
        >
          <Ionicons name="location-outline" size={14} color={colors.chrome.muted} />
          <Text style={[styles.localeLabel, { textAlign: align }]}>{t("Deliver to")}</Text>
          <Text style={styles.localeValue} numberOfLines={1}>
            {locationLabel}
          </Text>
          <Ionicons name="chevron-forward" size={14} color={colors.chrome.muted} />
        </Pressable>
      </View>

      {/* E · Trust + payment marks */}
      <View style={styles.trustBand}>
        <View style={[styles.trustHead, rtl && styles.rowReverse]}>
          <Ionicons name="shield-checkmark" size={14} color={colors.success[500]} />
          <Text style={styles.trustTitle}>{t("Secure Payments")}</Text>
          <Text style={styles.trustDot}>·</Text>
          <Text style={styles.trustSub}>{t("100% Protected")}</Text>
        </View>
        <View style={styles.payRow}>
          {PAYMENT_MARKS.map((label) => (
            <View key={label} style={styles.payPill}>
              <Text style={styles.payText}>{label}</Text>
            </View>
          ))}
        </View>
        <View style={[styles.badges, rtl && styles.rowReverse]}>
          <View style={styles.badge}>
            <Ionicons
              name="checkmark-done-circle-outline"
              size={11}
              color={colors.chrome.muted}
            />
            <Text style={styles.badgeText}>{t("Verified vendors")}</Text>
          </View>
          <View style={styles.badge}>
            <Ionicons name="bicycle-outline" size={11} color={colors.chrome.muted} />
            <Text style={styles.badgeText}>{t("Fast delivery")}</Text>
          </View>
          <View style={styles.badge}>
            <Ionicons name="refresh-circle-outline" size={11} color={colors.chrome.muted} />
            <Text style={styles.badgeText}>{t("Easy returns")}</Text>
          </View>
        </View>
      </View>

      {/* F · Legal */}
      <View style={styles.legalBand}>
        <View style={[styles.legalRow, rtl && styles.rowReverse]}>
          {FOOTER_LEGAL_LINKS.map((item) => (
            <Pressable
              key={item.path}
              onPress={() => onOpen(item.path)}
              accessibilityRole="link"
              accessibilityLabel={t(item.key)}
              hitSlop={6}
              style={({ pressed }) => pressed && styles.pressed}
            >
              <Text style={styles.legalLink}>{t(item.key)}</Text>
            </Pressable>
          ))}
        </View>

        {/* G · Branding + copyright */}
        <View style={styles.brandRow}>
          <BrandLockup height={30} onPress={() => onOpen("/")} />
        </View>
        <Text style={styles.brandName}>WINDELS Marketplace Community</Text>
        <Text style={styles.powered}>
          {t("Proudly Powered by")}{" "}
          <Text style={styles.poweredStrong}>WIL.®</Text>
        </Text>
        <Text style={styles.copyright}>© {new Date().getFullYear()} WINDELS GROUP</Text>
        <Text style={styles.legalName}>WINDELS GROUP & COMPANY</Text>
        {footerBottomSpace(flush, insets.bottom) > 0 ? (
          <View style={{ height: footerBottomSpace(flush, insets.bottom) }} />
        ) : null}
      </View>

      {/* Language picker — writes the existing display preference */}
      <BottomSheet
        visible={sheet === "language"}
        onClose={() => setSheet(null)}
        title={t("Language")}
      >
        <View style={styles.sheetBody}>
          {SUPPORTED_LANGUAGES.map((option) => {
            const selected = option.code === language.code;
            return (
              <Pressable
                key={option.code}
                onPress={() => {
                  dispatch(setLocale(option.tag));
                  setSheet(null);
                }}
                accessibilityRole="radio"
                accessibilityLabel={option.label}
                accessibilityState={{ selected }}
                style={({ pressed }) => [
                  styles.sheetRow,
                  selected && styles.sheetRowSelected,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.sheetCode}>{option.code.toUpperCase()}</Text>
                <Text style={styles.sheetLabel}>{option.label}</Text>
                {selected ? (
                  <Ionicons name="checkmark" size={16} color={colors.primary[600]} />
                ) : null}
              </Pressable>
            );
          })}
        </View>
      </BottomSheet>

      {/* Currency picker — the same preference the account screen edits */}
      <BottomSheet
        visible={sheet === "currency"}
        onClose={() => setSheet(null)}
        title={t("Currency")}
      >
        <View style={styles.sheetBody}>
          {DISPLAY_CURRENCIES.map((option) => {
            const selected = option.code === currencyOption.code;
            return (
              <Pressable
                key={option.code}
                onPress={() => {
                  dispatch(setCurrency(option.code));
                  setSheet(null);
                }}
                accessibilityRole="radio"
                accessibilityLabel={`${option.name} (${option.code})`}
                accessibilityState={{ selected }}
                style={({ pressed }) => [
                  styles.sheetRow,
                  selected && styles.sheetRowSelected,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.sheetCode}>{option.symbol}</Text>
                <View style={styles.sheetColumn}>
                  <Text style={styles.sheetLabel}>{option.name}</Text>
                  <Text style={styles.sheetHint}>
                    {option.code}
                    {option.code === "NGN"
                      ? " · base currency"
                      : ` · 1 NGN ≈ ${(1 / option.rateFromNgn).toFixed(2)} ${option.code}`}
                  </Text>
                </View>
                {selected ? (
                  <Ionicons name="checkmark" size={16} color={colors.primary[600]} />
                ) : null}
              </Pressable>
            );
          })}
        </View>
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    width: "100%",
    backgroundColor: colors.chrome[900],
    overflow: "hidden",
  },
  rowReverse: { flexDirection: "row-reverse" },
  pressed: { opacity: 0.72 },

  /* A · Back to top */
  backToTop: {
    minHeight: 48,
    backgroundColor: colors.chrome[800],
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 14,
    paddingHorizontal: spacing.lg,
  },
  backToTopText: {
    ...typography.bodyStrong,
    fontSize: 13,
    fontWeight: "700",
    color: "#ffffff",
    letterSpacing: 0.2,
  },

  /* B · Sign-in */
  signInBand: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
    gap: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.chrome.border,
  },
  signInButton: {
    minHeight: 46,
    borderRadius: radius.md,
    backgroundColor: colors.primary[500],
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
  },
  signInButtonText: {
    ...typography.bodyStrong,
    fontWeight: "800",
    color: "#ffffff",
  },
  newCustomerText: {
    ...typography.caption,
    color: colors.chrome.text,
    paddingVertical: 6,
  },

  /* C · Groups */
  groupsBand: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xs,
  },
  groupsBandWide: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: spacing.xl,
  },
  group: {
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.chrome.border,
  },
  groupWide: { width: "46%", minWidth: 260 },
  groupHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingTop: spacing.xs,
    paddingBottom: spacing.sm,
  },
  groupTitle: {
    ...typography.subtitle,
    fontSize: 15,
    fontWeight: "800",
    color: "#ffffff",
    flexShrink: 1,
  },
  link: {
    minHeight: 44,
    justifyContent: "center",
    paddingVertical: spacing.sm,
  },
  linkText: {
    ...typography.body,
    fontSize: 14,
    color: colors.chrome.text,
    flexShrink: 1,
  },

  /* D · Locale */
  localeBand: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.chrome.border,
  },
  localeTitle: {
    ...typography.label,
    fontSize: 11,
    color: colors.chrome.muted,
    textTransform: "uppercase",
    marginBottom: spacing.xs,
  },
  localeRow: {
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  localeLabel: {
    ...typography.body,
    fontSize: 14,
    color: colors.chrome.text,
  },
  localeValue: {
    ...typography.bodyStrong,
    fontSize: 14,
    fontWeight: "700",
    color: "#ffffff",
    marginLeft: "auto",
    flexShrink: 1,
  },

  /* E · Trust */
  trustBand: {
    backgroundColor: colors.chrome[950],
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
    gap: spacing.md,
  },
  trustHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  trustTitle: {
    ...typography.bodyStrong,
    fontSize: 13,
    fontWeight: "800",
    color: "#ffffff",
  },
  trustDot: { color: colors.chrome.muted, fontSize: 12 },
  trustSub: { ...typography.caption, color: colors.chrome.text, flexShrink: 1 },
  payRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  payPill: {
    borderWidth: 1,
    borderColor: colors.chrome.border,
    borderRadius: radius.xs,
    paddingHorizontal: 8,
    paddingVertical: 4,
    backgroundColor: "rgba(255,255,255,0.06)",
  },
  payText: {
    ...typography.micro,
    fontSize: 9,
    fontWeight: "700",
    color: colors.chrome.text,
    letterSpacing: 0.4,
  },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
  badge: { flexDirection: "row", alignItems: "center", gap: 4 },
  badgeText: {
    ...typography.micro,
    fontSize: 10,
    color: colors.chrome.muted,
    letterSpacing: 0,
  },

  /* F/G · Legal + branding */
  legalBand: {
    backgroundColor: colors.chrome[950],
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.chrome.border,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    // Bottom padding lives on the band itself, so the band's background (not a
    // transparent spacer) is what reaches the bar below when `flush` is set.
    paddingBottom: spacing.lg,
  },
  legalRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: spacing.lg,
    rowGap: spacing.sm,
  },
  legalLink: {
    ...typography.caption,
    fontSize: 12,
    color: colors.chrome.text,
    paddingVertical: 6,
  },
  brandRow: { marginTop: spacing.lg },
  brandName: {
    ...typography.caption,
    fontSize: 12,
    color: colors.chrome.text,
    marginTop: spacing.sm,
  },
  powered: {
    ...typography.caption,
    fontSize: 12,
    color: colors.chrome.text,
    marginTop: spacing.md,
  },
  poweredStrong: { fontWeight: "800", color: "#ffffff" },
  copyright: {
    ...typography.caption,
    fontSize: 12,
    color: colors.chrome.text,
    marginTop: 2,
  },
  legalName: {
    ...typography.micro,
    fontSize: 10,
    color: colors.chrome.muted,
    marginTop: 2,
    letterSpacing: 0.4,
  },

  /* Sheets */
  sheetBody: { paddingBottom: spacing.md },
  sheetRow: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  sheetRowSelected: { backgroundColor: colors.primary[50] },
  sheetCode: {
    ...typography.micro,
    fontSize: 11,
    minWidth: 42,
    color: colors.text.muted,
  },
  sheetColumn: { flex: 1, minWidth: 0 },
  sheetLabel: {
    ...typography.bodyStrong,
    color: colors.text.primary,
    flexShrink: 1,
  },
  sheetHint: { ...typography.small, color: colors.text.muted, marginTop: 1 },
});

export default MobileFooter;
