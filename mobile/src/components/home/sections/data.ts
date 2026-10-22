import type { ImageSourcePropType } from "react-native";
import type { Ionicons } from "@expo/vector-icons";

/**
 * Static catalogue content shared by the marketplace home sections.
 *
 * These lists mirror the web marketplace homepage one-for-one — the same
 * service tiles, professional-service groups, promo cards, trust badges and
 * category-showcase artwork — so the app shows everything the storefront
 * shows, in the same design language.
 */

/* -------------------------------------------------------------- services */

export type ServiceTile = {
  /** Backend `NIGERIAN_SERVICE_TYPES` value the quote screen opens with. */
  type: string;
  label: string;
  icon: string;
  /** Accessible name when the visible label is abbreviated. */
  name?: string;
};

/** Same 23 quick services the web "Other services" rail renders. */
export const OTHER_SERVICES: ServiceTile[] = [
  { type: "FLIGHT", label: "Flights", icon: "✈️" },
  { type: "AIRTIME", label: "Airtime", icon: "📱" },
  { type: "DATA", label: "Data", icon: "📶" },
  { type: "ELECTRICITY", label: "Electricity", icon: "⚡" },
  { type: "CABLE_TV", label: "Cable TV", icon: "📺" },
  { type: "WATER", label: "Water", icon: "💧" },
  { type: "GAS", label: "Gas", icon: "🔥" },
  { type: "INTERNET", label: "Internet", icon: "🌐" },
  { type: "EDUCATION", label: "School fees", icon: "🎓" },
  { type: "SMM", label: "Social media", icon: "📣", name: "Social media marketing" },
  { type: "BULK_SMS", label: "Bulk SMS", icon: "💬" },
  { type: "NIN_BVN", label: "NIN / BVN", icon: "🪪" },
  { type: "CAC", label: "CAC", icon: "🏢" },
  { type: "TRADEMARK", label: "Trademark", icon: "™️" },
  { type: "VTU", label: "VTU top-up", icon: "📲" },
  { type: "VIRTUAL_NUMBER", label: "Virtual number", icon: "☎️" },
  { type: "VOIP", label: "VoIP calls", icon: "🎧" },
  { type: "SMS", label: "SMS", icon: "✉️" },
  { type: "WHATSAPP", label: "WhatsApp", icon: "🟢" },
  { type: "EMAIL", label: "Email", icon: "📧" },
  { type: "OTP", label: "OTP", icon: "🔐" },
  { type: "ESIM", label: "eSIM", icon: "🌍" },
  { type: "USAGE_MONITORING", label: "Usage", icon: "📊" },
];

/* ------------------------------------------------- professional services */

export type ProfessionalGroup = {
  title: string;
  items: { label: string; icon: string; query: string }[];
};

/** Four groups of searchable professional services (web ProfessionalServices). */
export const PROFESSIONAL_SERVICE_GROUPS: ProfessionalGroup[] = [
  {
    title: "Repairs",
    items: [
      { label: "AC repair", icon: "❄️", query: "AC repairer" },
      { label: "Phone repair", icon: "📱", query: "phone repairer" },
      { label: "Laptop repair", icon: "💻", query: "laptop repair" },
      { label: "Generator repair", icon: "🔌", query: "generator repair" },
      { label: "Fridge repair", icon: "🧊", query: "fridge repair" },
      { label: "Washing machine repair", icon: "🧺", query: "washing machine repair" },
    ],
  },
  {
    title: "Home services",
    items: [
      { label: "Electrician", icon: "💡", query: "electrician" },
      { label: "Plumbing", icon: "🚰", query: "plumber" },
      { label: "Home cleaning", icon: "🧹", query: "home cleaning" },
      { label: "Painting", icon: "🖌️", query: "painter" },
      { label: "Carpentry", icon: "🪚", query: "carpenter" },
      { label: "Moving & delivery", icon: "🚚", query: "movers" },
    ],
  },
  {
    title: "Tech & digital",
    items: [
      { label: "Web design", icon: "🖥️", query: "web designer" },
      { label: "Graphic design", icon: "🎨", query: "graphic designer" },
      { label: "IT support", icon: "🛠️", query: "IT support" },
      { label: "CCTV installation", icon: "📷", query: "CCTV installation" },
      { label: "Social media management", icon: "📣", query: "social media manager" },
      { label: "Photography", icon: "📸", query: "photographer" },
    ],
  },
  {
    title: "Business & legal",
    items: [
      { label: "CAC company registration", icon: "🏢", query: "CAC registration" },
      { label: "Trademark registration", icon: "™️", query: "trademark registration" },
      { label: "Bookkeeping & tax", icon: "🧾", query: "bookkeeping tax" },
      { label: "Legal advice", icon: "⚖️", query: "lawyer" },
    ],
  },
];

/* ----------------------------------------------------------------- promos */

export type PromoCard = {
  eyebrow: string;
  title: string;
  text: string;
  cta: string;
  ctaUrl: string;
  gradient: [string, string];
  accent: string;
  art: string;
  authOnly?: boolean;
};

/** Web `PromotionalCards` — LIVE / DIGITAL / RECURRING / FINTECH. */
export const PROMO_CARDS: PromoCard[] = [
  {
    eyebrow: "LIVE",
    title: "Go Live. Grow Faster.",
    text: "Vendors, start your live show and reach more customers.",
    cta: "Go Live Now",
    ctaUrl: "/live",
    gradient: ["#F1F5F9", "#C0C0C0"],
    accent: "#e11d48",
    art: "🎥",
  },
  {
    eyebrow: "DIGITAL",
    title: "Sell Digital Products",
    text: "Courses, Ebooks, Audios & more. Earn while you sleep.",
    cta: "Start Selling",
    ctaUrl: "/sell",
    gradient: ["#eff6ff", "#E5E7EB"],
    accent: "#9a470b",
    art: "🎧",
  },
  {
    eyebrow: "RECURRING",
    title: "Earn with Subscriptions",
    text: "Offer plans your customers will love and pay for.",
    cta: "Learn More",
    ctaUrl: "/subscriptions",
    gradient: ["#F1F5F9", "#C0C0C0"],
    accent: "#9a470b",
    art: "🗓️",
  },
  {
    eyebrow: "FINTECH",
    title: "Customer Wallet",
    text: "Pay, save and shop more. Your money, your control.",
    cta: "View Wallet",
    ctaUrl: "/wallet",
    gradient: ["#E5E7EB", "#A8B0BA"],
    accent: "#d97706",
    art: "👛",
    authOnly: true,
  },
];

/* -------------------------------------------------------- category cards */

export type ShowcaseTile = {
  title: string;
  image: ImageSourcePropType;
  /** Search phrase the tile opens. */
  query: string;
};

export type ShowcaseGroup = {
  heading: string;
  /** Search phrase the card arrow opens. */
  query: string;
  tiles: ShowcaseTile[];
};

/**
 * The four showcase cards web renders from `DEFAULT_SHOWCASE_GROUPS`, using the
 * same artwork (bundled locally so the app works offline).
 */
export const SHOWCASE_GROUPS: ShowcaseGroup[] = [
  {
    heading: "Fashion & Apparel",
    query: "fashion",
    tiles: [
      {
        title: "Women's Wear",
        image: require("../../../../assets/home/showcase/ankara-print-dress.jpg"),
        query: "ankara dress",
      },
      {
        title: "Men's Tailoring",
        image: require("../../../../assets/home/showcase/mens-christmas-suit.jpg"),
        query: "mens suit",
      },
      {
        title: "Leather Bags",
        image: require("../../../../assets/home/showcase/premium-leather-bag.jpg"),
        query: "leather bag",
      },
      {
        title: "All Fashion",
        image: require("../../../../assets/home/showcase/aso-oke-clutch.png"),
        query: "fashion",
      },
    ],
  },
  {
    heading: "Home Harmony",
    query: "home",
    tiles: [
      {
        title: "Kitchen & Dining",
        image: require("../../../../assets/home/showcase/velvet-table-runner.jpg"),
        query: "table runner",
      },
      {
        title: "Home Comfort",
        image: require("../../../../assets/home/showcase/premium-home-cleaning.jpg"),
        query: "home cleaning",
      },
      {
        title: "Decorate in Style",
        image: require("../../../../assets/home/showcase/handmade-wreath.jpg"),
        query: "home decor",
      },
      {
        title: "Light It Right",
        image: require("../../../../assets/home/showcase/warm-white-fairy-lights.jpg"),
        query: "lighting",
      },
    ],
  },
  {
    heading: "Tech & Electronics",
    query: "electronics",
    tiles: [
      {
        title: "Smartphones",
        image: require("../../../../assets/home/showcase/samsung-galaxy-s24-ultra.jpg"),
        query: "smartphones",
      },
      {
        title: "Laptops & PCs",
        image: require("../../../../assets/home/showcase/macbook-air-m2.jpg"),
        query: "laptops",
      },
      {
        title: "Pro Audio",
        image: require("../../../../assets/home/showcase/sony-wh-1000xm5.jpg"),
        query: "headphones",
      },
      {
        title: "Smart Watches",
        image: require("../../../../assets/home/showcase/mens-smart-watch.png"),
        query: "smart watch",
      },
    ],
  },
  {
    heading: "Food & Agro Supply",
    query: "food",
    tiles: [
      {
        title: "Fresh Produce",
        image: require("../../../../assets/home/showcase/fresh-vegetable-basket.png"),
        query: "vegetables",
      },
      {
        title: "Spices & Pantry",
        image: require("../../../../assets/home/showcase/suya-spice-box.jpg"),
        query: "suya spice",
      },
      {
        title: "Livestock & Poultry",
        image: require("../../../../assets/home/showcase/broiler-day-old-chicks.jpg"),
        query: "livestock",
      },
      {
        title: "Wholesale Deals",
        image: require("../../../../assets/home/showcase/jollof-party-pack.jpg"),
        query: "wholesale deals",
      },
    ],
  },
];

/* ------------------------------------------------------------------ trust */

export type TrustItem = {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  text: string;
  /** In-app destination handled by the link router. */
  path: string;
};

/** Six guarantees from the web `TrustServiceBar`. */
export const TRUST_ITEMS: TrustItem[] = [
  { icon: "car-outline", title: "Fast Delivery", text: "Worldwide", path: "/delivery" },
  { icon: "shield-checkmark-outline", title: "Secure Payments", text: "100% Protected", path: "/security" },
  { icon: "wallet-outline", title: "Flexible Payments", text: "Cards & Bank Transfer", path: "/help" },
  { icon: "return-down-back-outline", title: "Easy Returns", text: "7-Day Return", path: "/returns" },
  { icon: "headset-outline", title: "Vendor Support", text: "We're Here to Help", path: "/customer-care" },
  { icon: "ribbon-outline", title: "Quality Guarantee", text: "Best Products Only", path: "/trust-reputation" },
];

/* ----------------------------------------------------------- hero banners */

export const HERO_ADS = [
  {
    eyebrow: "Sponsored",
    heading: "Your brand here",
    cta: "Advertise",
    href: "/products",
    image: require("../../../../assets/home/hero/commerce-hero-deals.jpg") as ImageSourcePropType,
    gradient: ["rgba(192,192,192,0.95)", "rgba(168,176,186,0.55)", "rgba(168,176,186,0.05)"] as const,
    dark: false,
  },
  {
    eyebrow: "Sponsored",
    heading: "Reach more buyers",
    cta: "Learn more",
    href: "/products",
    image: require("../../../../assets/home/hero/commerce-hero-fashion.jpg") as ImageSourcePropType,
    gradient: ["rgba(2,6,23,0.92)", "rgba(15,23,42,0.6)", "rgba(15,23,42,0.05)"] as const,
    dark: true,
  },
];

/** Fallback hero artwork (web `DEFAULT_SLIDES` images). */
export const HERO_IMAGES: ImageSourcePropType[] = [
  require("../../../../assets/home/hero/marketplace-hero-purple.jpg"),
  require("../../../../assets/home/hero/marketplace-hero-new.jpg"),
  require("../../../../assets/home/hero/marketplace-hero-live.jpg"),
];

/** Emoji map used by the web "Popular Categories" circles. */
export const CATEGORY_EMOJI: Record<string, string> = {
  electronics: "📱",
  fashion: "👕",
  "home-kitchen": "🏠",
  beauty: "💄",
  sports: "⚽",
  books: "📚",
  automotive: "🚙",
  "baby-kids": "🧸",
  phones: "📱",
  computers: "💻",
  food: "🍲",
  digital: "🎧",
  services: "🛠️",
  groceries: "🧺",
  health: "🩺",
  agriculture: "🌾",
  animals: "🐐",
  livestock: "🐐",
  jewelry: "💎",
  gaming: "🎮",
};
