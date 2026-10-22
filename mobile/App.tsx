import React from "react";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { Provider } from "react-redux";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { store } from "./src/store";
import { RootNavigator } from "./src/navigation/RootNavigator";
import { RealtimeSync } from "./src/realtime/RealtimeSync";

/**
 * WMPC Official Mobile Application
 *
 * First-class client of the existing WINDELS MarketPlace Community backend.
 * Same auth, catalog, cart, checkout, wallet, orders, AI care, livestreams,
 * and feature flags as Web / Telegram / WhatsApp — never a second marketplace.
 */
export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <Provider store={store}>
        <RealtimeSync />
        <SafeAreaProvider>
          <StatusBar style="dark" />
          <RootNavigator />
        </SafeAreaProvider>
      </Provider>
    </GestureHandlerRootView>
  );
}
