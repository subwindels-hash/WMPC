import React, { useCallback, useMemo } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { BottomSheet } from "../ui/Sheet";
import { BrandLockup } from "../brand/BrandLockup";
import { MENU_GROUPS, type MenuLink } from "../../lib/menuGroups";
import { useAppSelector } from "../../store";
import { useCopy } from "../../lib/i18n";
import { openPath } from "../../navigation/linkRouter";
import { colors, radius, spacing, typography } from "../../theme/tokens";

/**
 * Menu sheet opened from the bottom bar's hamburger.
 *
 * There is no second navigation table here: the rows come from the footer's
 * shared `MENU_GROUPS` table (`lib/menuGroups.ts`), which used to be the footer
 * link list, so there is still exactly one place that decides where a
 * destination lives — and every path goes through the one `openPath` router
 * whose coverage `menuSheet.test.tsx` enforces.
 *
 * Role gating and guest handling mirror the old footer list: role-only rows (the
 * vendor dashboard) are filtered out, and an account row tapped while signed out
 * opens sign-in instead of an empty screen.
 *
 * The WINDELS lockup sits at the top of the sheet — it used to close the mobile
 * footer, and this is where it lives now.
 */
export function MenuSheet({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const navigation = useNavigation<Parameters<typeof openPath>[0]>();
  const { t } = useCopy();
  const role = useAppSelector((state) => state.auth.user?.roleName);
  const isAuthenticated = useAppSelector((state) => state.auth.isAuthenticated);

  const groups = useMemo(
    () =>
      MENU_GROUPS.map((group) => ({
        ...group,
        links: group.links.filter(
          (link) =>
            !link.roles ||
            (role ? link.roles.includes(role as never) : false),
        ),
      })).filter((group) => group.links.length > 0),
    [role],
  );

  // The lockup lives here now (it was the footer's closing mark), so this is
  // the app's only tappable wordmark outside the auth/info screens: it closes
  // the sheet and takes the shopper to the storefront root.
  const goHome = useCallback(() => {
    onClose();
    openPath(navigation, "/");
  }, [navigation, onClose]);

  const open = useCallback(
    (link: MenuLink) => {
      onClose();
      if (link.auth && !isAuthenticated) {
        openPath(navigation, "/login");
        return;
      }
      openPath(navigation, link.path);
    },
    [isAuthenticated, navigation, onClose],
  );

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={t("Menu")}
      maxHeight="86%"
    >
      <View style={styles.brandStrip}>
        <BrandLockup height={26} style={styles.brandLockup} onPress={goHome} />
      </View>

      <ScrollView
        // The sheet body is a plain View, so the list owns its own scroll area:
        // long groups can never push the sheet past the viewport.
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {groups.map((group) => (
          <View key={group.key} style={styles.group}>
            <View style={styles.groupHead}>
              <Ionicons
                name={group.icon}
                size={14}
                color={colors.primary[600]}
              />
              <Text style={styles.groupTitle} accessibilityRole="header">
                {t(group.key)}
              </Text>
            </View>
            {group.links.map((link) => (
              <Pressable
                key={`${group.key}-${link.path}-${link.key}`}
                onPress={() => open(link)}
                accessibilityRole="button"
                accessibilityLabel={t(link.key)}
                style={({ pressed }) => [
                  styles.row,
                  pressed && styles.rowPressed,
                ]}
              >
                <Text style={styles.rowText} numberOfLines={1}>
                  {t(link.key)}
                </Text>
                <Ionicons
                  name="chevron-forward"
                  size={15}
                  color={colors.text.faint}
                />
              </Pressable>
            ))}
          </View>
        ))}
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  // Fixed header: the lockup never scrolls away with the rows.
  brandStrip: {
    alignItems: "center",
    paddingTop: spacing.xs,
    paddingBottom: spacing.sm,
  },
  // `BrandLockup` defaults to start-alignment; the sheet header centres it.
  brandLockup: { alignSelf: "center" },
  scroll: { maxHeight: 460 },
  content: { paddingBottom: spacing.md },
  group: { paddingTop: spacing.sm },
  groupHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xs,
  },
  groupTitle: {
    ...typography.label,
    color: colors.text.secondary,
  },
  row: {
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    marginHorizontal: spacing.md,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
  },
  rowPressed: { backgroundColor: colors.silver[100] },
  rowText: {
    ...typography.body,
    color: colors.text.primary,
    flexShrink: 1,
  },
});
