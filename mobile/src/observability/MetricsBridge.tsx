import { useEffect } from "react";
import { AppState, DeviceEventEmitter } from "react-native";
import {
  flushMetrics,
  installGlobalErrorHandler,
  recordMemoryWarning,
} from "./metrics";

/**
 * App-root wiring for on-device metrics.
 *
 * - Installs the redacting global JS error handler once.
 * - Flushes buffered events when the app backgrounds (and only then does
 *   network work, so foreground interactions never pay for telemetry).
 * - Records OS memory-pressure warnings, the low-end device signal the
 *   performance requirements call out.
 *
 * Renders nothing. With no EXPO_PUBLIC_METRICS_URL configured, flush is a
 * no-op and the data stays on device.
 */
export function MetricsBridge() {
  useEffect(() => {
    installGlobalErrorHandler();

    const appStateSubscription = AppState.addEventListener(
      "change",
      (state) => {
        if (state === "background" || state === "inactive") {
          void flushMetrics();
        }
      },
    );
    const memorySubscription = DeviceEventEmitter.addListener(
      "memoryWarning",
      () => recordMemoryWarning(),
    );

    return () => {
      appStateSubscription.remove();
      memorySubscription.remove();
    };
  }, []);

  return null;
}
