import type { Ionicons } from "@expo/vector-icons";
import type { FooterCopyKey } from "./footerCopy.generated";

/**
 * The app's section menu — every destination the marketplace navigation offers.
 *
 * This table used to live in the mobile footer as `FOOTER_GROUPS`. The footer no
 * longer renders a link list (product decision: it closes on the brand mark
 * after the locale row), so the table moved here and is consumed by the
 * bottom-bar Menu sheet (`components/nav/MenuSheet.tsx`).
 *
 * It stays the single source of truth: no second navigation table is allowed,
 * and every `path` still resolves through `navigation/linkRouter.ts` —
 * `__tests__/menuSheet.test.tsx` fails if a row ever points at a path the
 * router cannot resolve.
 *
 * Copy keys come from the shared web catalogue (`footerCopy.generated.ts`), so
 * every label is translated in all 12 storefront languages.
 */

export type MenuLink = {
  key: FooterCopyKey;
  path: string;
  /** Hidden from guests — tapping when signed out opens sign-in instead. */
  auth?: boolean;
  /** Only rendered for these roles (role gates mirror the web sidebar). */
  roles?: ("VENDOR" | "CUSTOMER" | "ADMIN")[];
};

export type MenuGroup = {
  key: FooterCopyKey;
  icon: keyof typeof Ionicons.glyphMap;
  links: MenuLink[];
};

export const MENU_GROUPS: MenuGroup[] = [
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
      { key: "Food vendors", path: "/food-vendors" },
      { key: "Events & tickets", path: "/events" },
      { key: "Live auctions", path: "/auctions" },
      { key: "Buy a Gift Card", path: "/gift-cards" },
      // Regulated vertical: the row is a doorway to the web experience, which
      // owns prescription intake and the pharmacist review. The app never
      // renders a medicine catalogue of its own.
      { key: "Pharmacy & healthcare", path: "/pharmacy" },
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
      { key: "Healthcare services", path: "/pharmacy/services" },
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

