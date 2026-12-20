import { Platform } from "react-native";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import Constants from "expo-constants";
import api from "../api/client";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

export async function registerExpoPushNotifications(): Promise<{
  registered: boolean;
  token?: string;
  reason?: string;
}> {
  if (!Device.isDevice) {
    return {
      registered: false,
      reason: "Physical iOS/Android device required for native push tokens",
    };
  }

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", {
      name: "WMPC Alerts",
      importance: AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
    });
  }

  const existing = await Notifications.getPermissionsAsync();
  let finalStatus = existing.status;
  if (existing.status !== "granted") {
    const requested = await Notifications.requestPermissionsAsync();
    finalStatus = requested.status;
  }

  if (finalStatus !== "granted") {
    return { registered: false, reason: "Push permission not granted" };
  }

  const projectId =
    Constants?.expoConfig?.extra?.eas?.projectId ??
    Constants?.easConfig?.projectId;
  const tokenResponse = await Notifications.getExpoPushTokenAsync(
    projectId ? { projectId } : undefined,
  );
  const token = tokenResponse.data;
  if (!token) {
    return { registered: false, reason: "Expo push token unavailable" };
  }

  const platform = Platform.OS === "ios" ? "EXPO_IOS" : "EXPO_ANDROID";
  await api.post("/notifications/push/subscribe", {
    platform,
    expoPushToken: token,
    deviceLabel: `${Device.modelName || Platform.OS} (${Platform.OS})`,
  });

  return { registered: true, token };
}
