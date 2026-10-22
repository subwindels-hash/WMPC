import { useCallback } from "react";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useAppSelector } from "../store";
import { useToast } from "../components/feedback/Toast";
import type { RootStackParamList } from "../navigation/types";

/**
 * Guards an authenticated action. Never silently swallows the tap: sends the
 * shopper to the sign-in screen and explains why. Permissions themselves are
 * always re-checked by the backend; this only improves the mobile flow.
 */
export function useAuthGuard() {
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const toast = useToast();
  const isAuthenticated = useAppSelector((s) => s.auth.isAuthenticated);

  return useCallback(
    (reason?: string) => {
      if (isAuthenticated) return true;
      toast.info(reason ? `Sign in to ${reason}` : "Sign in to continue");
      navigation.navigate("Auth");
      return false;
    },
    [isAuthenticated, navigation, toast],
  );
}

/** Role gate for workspace entry — mirrors the web sidebar's role checks. */
export function canAccessWorkspace(
  role: string | undefined,
  workspace: "vendor" | "delivery" | "admin",
): boolean {
  if (!role) return false;
  if (workspace === "vendor") return role === "VENDOR";
  if (workspace === "delivery") return role === "DELIVERY";
  return role === "ADMIN" || role === "SUPER_ADMIN" || role === "CONTROL_ADMIN";
}
