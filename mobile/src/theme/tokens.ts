/**
 * WMPC Mobile design tokens.
 *
 * Mirrors `frontend/tailwind.config.ts`, `frontend/tokens/design-tokens.json`
 * and the metallic-silver treatment in `frontend/src/app/globals.css`, so a
 * screen built for mobile reads as the *same* product as the web storefront.
 *
 * Rules encoded here (same rules the web app follows):
 *  • Brand orange (#e67817) is the identity + primary action colour.
 *  • `silver` is the surface treatment for heroes and large banners.
 *  • The marketplace shell uses the dark navy chrome (#232F3E / #131A22)
 *    for category navigation, the bottom bar and the menu sheet.
 *  • Prices/actions inside the marketplace workspace use the market action
 *    orange (#c54300) — see `marketplace.module.css` on web.
 */

export const colors = {
  primary: {
    50: "#fff7ee",
    100: "#ffedd9",
    200: "#ffd9b0",
    300: "#ffbe80",
    400: "#fb9c4a",
    500: "#e67817",
    600: "#b8570e",
    700: "#9a470b",
    800: "#7d3a09",
    900: "#5f2d08",
    950: "#2f1505",
  },
  /** Gold used for highlights, badges and the vendor-subscription panel. */
  accent: {
    50: "#fffbea",
    100: "#fff3c4",
    200: "#fce588",
    300: "#fadb5f",
    400: "#f7c948",
    500: "#f0b429",
    600: "#de911d",
    700: "#cb6e17",
    800: "#b44d12",
    900: "#8d2b0b",
  },
  /** Metallic neutral palette — heroes, section bands, skeletons. */
  silver: {
    50: "#F8FAFC",
    100: "#F1F5F9",
    200: "#E5E7EB",
    300: "#D1D5DB",
    400: "#C0C0C0",
    500: "#A8B0BA",
    600: "#6B7280",
    700: "#4B5563",
    800: "#374151",
    900: "#1F2937",
  },
  /** Dark marketplace chrome (web MarketplaceHeader / MobileMarketplaceNav). */
  chrome: {
    950: "#131A22",
    900: "#232F3E",
    800: "#37475A",
    700: "#485769",
    600: "#5A6B7D",
    border: "#3a4553",
    text: "#DDDDDD",
    muted: "#CCCCCC",
  },
  /** Marketplace workspace action colour (marketplace.module.css). */
  market: {
    action: "#c54300",
    hover: "#a53600",
    accent: "#ff5000",
    soft: "#e5e7eb",
  },
  danger: {
    50: "#fef2f2",
    100: "#fee2e2",
    200: "#fecaca",
    300: "#fca5a5",
    500: "#ef4444",
    600: "#dc2626",
    700: "#b91c1c",
    800: "#991b1b",
  },
  success: {
    50: "#ecfdf5",
    100: "#d1fae5",
    200: "#a7f3d0",
    500: "#10b981",
    600: "#059669",
    700: "#047857",
    800: "#065f46",
  },
  warning: {
    50: "#fffbeb",
    100: "#fef3c7",
    200: "#fde68a",
    500: "#f59e0b",
    600: "#d97706",
    700: "#b45309",
    800: "#92400e",
  },
  info: {
    50: "#f0f9ff",
    100: "#e0f2fe",
    200: "#bae6fd",
    500: "#0ea5e9",
    600: "#0284c7",
    700: "#0369a1",
  },
  live: "#ef4444",
  background: "#f7f7fb",
  surface: "#ffffff",
  surfaceMuted: "#f8fafc",
  border: "#e5e7eb",
  borderStrong: "#d1d5db",
  text: {
    primary: "#0f172a",
    secondary: "#475569",
    muted: "#64748b",
    faint: "#94a3b8",
    inverse: "#ffffff",
  },
} as const;

/** Metallic silver gradient stops (web `.wmpc-metallic-silver`). */
export const metallicSilver = [
  "#d4d9df",
  "#e5e7eb",
  "#f8fafc",
  "#dce1e6",
  "#c0c0c0",
  "#9ca3af",
] as const;

/** Gold subscription panel gradient (web VendorSubscriptions). */
export const goldGradient = [
  "#8c6908",
  "#b8860b",
  "#d4af37",
  "#f7e084",
  "#d4af37",
  "#b8860b",
  "#7a5a06",
] as const;

/** Chrome top-bar gradient used behind the wordmark/header on web. */
export const chromeGradient = ["#232F3E", "#131A22"] as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const radius = {
  xs: 4,
  sm: 6,
  md: 8,
  lg: 10,
  xl: 12,
  xxl: 16,
  full: 999,
} as const;

export const typography = {
  display: {
    fontSize: 26,
    lineHeight: 32,
    fontWeight: "800" as const,
    letterSpacing: -0.6,
  },
  hero: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: "800" as const,
    letterSpacing: -0.4,
  },
  title: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: "800" as const,
    letterSpacing: -0.2,
  },
  subtitle: { fontSize: 15, lineHeight: 21, fontWeight: "700" as const },
  body: { fontSize: 14, lineHeight: 20, fontWeight: "400" as const },
  bodyStrong: { fontSize: 14, lineHeight: 20, fontWeight: "600" as const },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: "400" as const },
  small: { fontSize: 11, lineHeight: 15, fontWeight: "500" as const },
  micro: {
    fontSize: 10,
    lineHeight: 13,
    fontWeight: "700" as const,
    letterSpacing: 0.3,
  },
  label: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: "700" as const,
    letterSpacing: 0.8,
  },
} as const;

export const shadows = {
  card: {
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  raised: {
    shadowColor: "#0f172a",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 14,
    elevation: 6,
  },
  bar: {
    shadowColor: "#131A22",
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 12,
  },
} as const;

/** Minimum touch target (Apple HIG 44pt / Material 48dp). */
export const TOUCH_TARGET = 44;

/** Brand constants shared with web frontend/src/lib/constants.ts */
export const APP_NAME = "WINDELS";
export const APP_FULL_NAME = "WINDELS MarketPlace Community";
export const APP_SHORT = "WMPC";
export const BRAND_TAGLINE = "Shop. Sell. Succeed.";
export const SUPPORT_EMAIL = "support@windels.com";
