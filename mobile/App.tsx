import React from "react";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { Provider } from "react-redux";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { store } from "./src/store";
import { RootNavigator } from "./src/navigation/RootNavigator";
import { RealtimeBridge } from "./src/components/RealtimeBridge";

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
        <SafeAreaProvider>
          <StatusBar style="dark" />
          <RealtimeBridge />
          <RootNavigator />
        </SafeAreaProvider>
      </Provider>
    </GestureHandlerRootView>
  );
}
