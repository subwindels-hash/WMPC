import { Ionicons } from "@expo/vector-icons";

export type BadgeTone =
  "neutral" | "primary" | "success" | "warning" | "danger" | "info" | "dark";

export const ORDER_FLOW = [
  "PENDING",
  "PAID",
  "PROCESSING",
  "SHIPPED",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "COMPLETED",
] as const;

export const TERMINAL_STATUSES = ["CANCELLED", "REFUNDED"] as const;

export const SHIPMENT_FLOW = [
  "CREATED",
  "ASSIGNED",
  "PICKED_UP",
  "IN_TRANSIT",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
] as const;

export function orderStatusMeta(status?: string | null): {
  label: string;
  tone: BadgeTone;
  icon: keyof typeof Ionicons.glyphMap;
  description: string;
} {
  switch ((status ?? "").toUpperCase()) {
    case "PENDING":
      return {
        label: "Pending payment",
        tone: "warning",
        icon: "time-outline",
        description: "Waiting for payment confirmation",
      };
    case "PAID":
      return {
        label: "Paid",
        tone: "success",
        icon: "checkmark-circle-outline",
        description: "Payment confirmed — vendor notified",
      };
    case "PROCESSING":
      return {
        label: "Processing",
        tone: "info",
        icon: "construct-outline",
        description: "Vendor is preparing your order",
      };
    case "SHIPPED":
      return {
        label: "Shipped",
        tone: "info",
        icon: "cube-outline",
        description: "Package handed to the courier",
      };
    case "OUT_FOR_DELIVERY":
      return {
        label: "Out for delivery",
        tone: "primary",
        icon: "bicycle-outline",
        description: "A driver is on the way",
      };
    case "DELIVERED":
      return {
        label: "Delivered",
        tone: "success",
        icon: "home-outline",
        description: "Delivered — please confirm everything is correct",
      };
    case "COMPLETED":
      return {
        label: "Completed",
        tone: "success",
        icon: "ribbon-outline",
        description: "Order closed successfully",
      };
    case "CANCELLED":
      return {
        label: "Cancelled",
        tone: "danger",
        icon: "close-circle-outline",
        description: "This order was cancelled",
      };
    case "REFUNDED":
      return {
        label: "Refunded",
        tone: "neutral",
        icon: "return-down-back-outline",
        description: "Refund processed by WMPC",
      };
    default:
      return {
        label: status ? status.replace(/_/g, " ") : "Unknown",
        tone: "neutral",
        icon: "ellipse-outline",
        description: "",
      };
  }
}

export function shipmentStatusMeta(status?: string | null): {
  label: string;
  tone: BadgeTone;
  icon: keyof typeof Ionicons.glyphMap;
} {
  switch ((status ?? "").toUpperCase()) {
    case "CREATED":
      return {
        label: "Label created",
        tone: "neutral",
        icon: "document-text-outline",
      };
    case "ASSIGNED":
      return { label: "Driver assigned", tone: "info", icon: "person-outline" };
    case "PICKED_UP":
      return { label: "Picked up", tone: "info", icon: "cube-outline" };
    case "IN_TRANSIT":
      return {
        label: "In transit",
        tone: "primary",
        icon: "trail-sign-outline",
      };
    case "OUT_FOR_DELIVERY":
      return {
        label: "Out for delivery",
        tone: "warning",
        icon: "bicycle-outline",
      };
    case "DELIVERED":
      return {
        label: "Delivered",
        tone: "success",
        icon: "checkmark-done-outline",
      };
    case "FAILED":
      return {
        label: "Delivery failed",
        tone: "danger",
        icon: "alert-circle-outline",
      };
    case "CANCELLED":
      return {
        label: "Cancelled",
        tone: "danger",
        icon: "close-circle-outline",
      };
    default:
      return {
        label: status ?? "Unknown",
        tone: "neutral",
        icon: "ellipse-outline",
      };
  }
}

/** 0-based index of a status in the fulfilment flow (-1 for terminal states). */
export function orderProgress(status?: string | null): number {
  const index = ORDER_FLOW.indexOf(
    (status ?? "").toUpperCase() as (typeof ORDER_FLOW)[number],
  );
  return index;
}

export function isTerminal(status?: string | null): boolean {
  return TERMINAL_STATUSES.includes(
    (status ?? "").toUpperCase() as (typeof TERMINAL_STATUSES)[number],
  );
}
