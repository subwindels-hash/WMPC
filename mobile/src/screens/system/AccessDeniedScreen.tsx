import React from "react";
import { StyleSheet, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { AppHeader, Screen } from "../../components/ui/Layout";
import { Button } from "../../components/ui/Button";
import { useAppDispatch, useAppSelector } from "../../store";
import { logout } from "../../store/authSlice";
import { roleLabel } from "../../services/auth.service";
import { colors, spacing, typography } from "../../theme/tokens";
import type { RootStackParamList } from "../../navigation/types";

type Props = NativeStackScreenProps<RootStackParamList, "AccessDenied">;

/**
 * Shown when navigation reaches a workspace the signed-in role cannot use.
 * The backend independently rejects the underlying calls, so this is a UX
 * guard — never the security boundary.
 */
export function AccessDeniedScreen({ navigation }: Props) {
  const dispatch = useAppDispatch();
  const user = useAppSelector((s) => s.auth.user);

  return (
    <Screen>
      <AppHeader
        title="Access restricted"
        onBack={() => navigation.navigate("Tabs")}
      />
      <View style={styles.wrap}>
        <View style={styles.icon}>
          <Ionicons
            name="lock-closed-outline"
            size={30}
            color={colors.danger[600]}
          />
        </View>
        <Text style={styles.title}>
          This workspace isn’t available for your role
        </Text>
        <Text style={styles.body}>
          {user
            ? `You are signed in as ${roleLabel(user.roleName)}. Vendor, delivery and admin workspaces are limited to the matching WMPC role, and the backend re-checks every request.`
            : "Sign in with a vendor, delivery or admin account to open this workspace."}
        </Text>
        <View style={styles.actions}>
          <Button
            title="Back to marketplace"
            onPress={() => navigation.navigate("Tabs")}
            fullWidth
          />
          {user ? (
            <Button
              title="Sign in with another account"
              variant="secondary"
              onPress={async () => {
                await dispatch(logout());
                navigation.navigate("Auth");
              }}
              fullWidth
            />
          ) : (
            <Button
              title="Sign in"
              variant="secondary"
              onPress={() => navigation.navigate("Auth")}
              fullWidth
            />
          )}
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  wrap: {
    padding: spacing.xxl,
    gap: spacing.md,
    alignItems: "center",
    marginTop: spacing.xxl,
  },
  icon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.danger[50],
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    ...typography.title,
    color: colors.text.primary,
    textAlign: "center",
  },
  body: {
    ...typography.body,
    color: colors.text.muted,
    textAlign: "center",
    lineHeight: 21,
  },
  actions: { alignSelf: "stretch", gap: spacing.sm, marginTop: spacing.lg },
});
