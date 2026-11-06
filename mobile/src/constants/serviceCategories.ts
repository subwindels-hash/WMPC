/**
 * WMPC service categories.
 *
 * Every service link on the storefront ("AC repair", "CAC registration",
 * "Post your service", …) resolves to one of these categories, and every
 * service listing belongs to exactly one of them. The taxonomy is shared by the
 * category page, the posting form and the home page rails, so a provider always
 * posts into the category that fits the service they render.
 *
 * Listings themselves are real catalogue items (`product_type = "SERVICE"`),
 * tagged with the category slug, so they reuse the existing catalog, search,
 * vendor and checkout contracts rather than introducing a second marketplace.
 */

export type ServiceExample = {
  label: string;
  icon: string;
  /** Search terms that identify this trade inside the catalogue. */
  keywords: string[];
};

export type ServiceCategoryDef = {
  slug: string;
  name: string;
  icon: string;
  blurb: string;
  examples: ServiceExample[];
  /** Lower-case terms used to match a posted listing to this category. */
  keywords: string[];
  /** Category slug in `GET /products/categories` used when posting. */
  catalogSlug: string;
};

export const SERVICE_CATEGORIES: ServiceCategoryDef[] = [
  {
    slug: "repairs",
    name: "Repairs & maintenance",
    icon: "❄️",
    blurb:
      "Appliance and device repairers — AC, phones, laptops, generators, fridges and washing machines.",
    keywords: ["repair", "repairer", "technician", "servicing", "maintenance"],
    catalogSlug: "services-repairs",
    examples: [
      { label: "AC repair", icon: "❄️", keywords: ["ac", "air conditioner", "aircon", "cooling"] },
      { label: "Phone repair", icon: "📱", keywords: ["phone", "screen", "iphone", "android"] },
      { label: "Laptop repair", icon: "💻", keywords: ["laptop", "computer", "macbook"] },
      { label: "Generator repair", icon: "🔌", keywords: ["generator", "gen", "inverter"] },
      { label: "Fridge repair", icon: "🧊", keywords: ["fridge", "freezer", "refrigerator"] },
      { label: "Washing machine repair", icon: "🧺", keywords: ["washing machine", "washer"] },
    ],
  },
  {
    slug: "home-services",
    name: "Home & property",
    icon: "🏠",
    blurb:
      "Electricians, plumbers, cleaners, painters, carpenters and movers for homes and offices.",
    keywords: ["home", "house", "property", "plumbing", "electrical", "cleaning", "moving"],
    catalogSlug: "services-home",
    examples: [
      { label: "Electrician", icon: "💡", keywords: ["electrician", "wiring", "electric"] },
      { label: "Plumbing", icon: "🚰", keywords: ["plumber", "plumbing", "pipe", "leak"] },
      { label: "Home cleaning", icon: "🧹", keywords: ["cleaning", "cleaner", "deep clean", "janitorial"] },
      { label: "Painting", icon: "🖌️", keywords: ["painter", "painting", "screeding"] },
      { label: "Carpentry", icon: "🪚", keywords: ["carpenter", "carpentry", "furniture", "wardrobe"] },
      { label: "Moving & delivery", icon: "🚚", keywords: ["movers", "moving", "relocation", "packers"] },
    ],
  },
  {
    slug: "tech-digital",
    name: "Tech & digital",
    icon: "🖥️",
    blurb:
      "Web and app developers, designers, IT support, CCTV installers, social media and photography.",
    keywords: ["digital", "tech", "software", "design", "it support", "cctv", "photography"],
    catalogSlug: "services-tech",
    examples: [
      { label: "Web design", icon: "🖥️", keywords: ["web", "website", "webflow", "wordpress"] },
      { label: "Graphic design", icon: "🎨", keywords: ["graphic", "designer", "branding", "logo"] },
      { label: "IT support", icon: "🛠️", keywords: ["it support", "network", "sysadmin"] },
      { label: "CCTV installation", icon: "📷", keywords: ["cctv", "camera", "security install"] },
      { label: "Social media management", icon: "📣", keywords: ["social media", "community manager", "content"] },
      { label: "Photography", icon: "📸", keywords: ["photographer", "photography", "videographer"] },
    ],
  },
  {
    slug: "business-legal",
    name: "Business & legal",
    icon: "🏢",
    blurb:
      "Company registration, trademark, bookkeeping, tax filing, compliance and legal advisory.",
    keywords: ["business", "legal", "registration", "cac", "trademark", "tax", "bookkeeping"],
    catalogSlug: "services-business",
    examples: [
      { label: "CAC company registration", icon: "🏢", keywords: ["cac", "company registration", "business name"] },
      { label: "Trademark registration", icon: "™️", keywords: ["trademark", "ip", "copyright"] },
      { label: "Bookkeeping & tax", icon: "🧾", keywords: ["bookkeeping", "accounting", "tax", "audit"] },
      { label: "Legal advice", icon: "⚖️", keywords: ["lawyer", "legal", "solicitor", "contract"] },
    ],
  },
  {
    slug: "beauty-wellness",
    name: "Beauty & wellness",
    icon: "💅",
    blurb: "Hair, barbering, makeup, nails, spa and massage — mobile or in-salon.",
    keywords: ["beauty", "hair", "barber", "makeup", "nails", "spa", "massage", "wellness"],
    catalogSlug: "services-beauty",
    examples: [
      { label: "Hair styling", icon: "💇", keywords: ["hair", "stylist", "braids", "wig"] },
      { label: "Barbering", icon: "💈", keywords: ["barber", "haircut", "beard"] },
      { label: "Makeup artist", icon: "💄", keywords: ["makeup", "mua", "bridal"] },
      { label: "Spa & massage", icon: "💆", keywords: ["spa", "massage", "wellness"] },
    ],
  },
  {
    slug: "events-catering",
    name: "Events & catering",
    icon: "🎉",
    blurb: "Caterers, decorators, planners, DJs, MCs and small-chops vendors for any occasion.",
    keywords: ["event", "catering", "caterer", "decor", "planner", "dj", "mc", "party"],
    catalogSlug: "services-events",
    examples: [
      { label: "Catering", icon: "🍲", keywords: ["caterer", "catering", "small chops", "food for event"] },
      { label: "Event planning", icon: "📋", keywords: ["event planner", "planner", "coordinator"] },
      { label: "Decoration", icon: "🎀", keywords: ["decorator", "decoration", "styling"] },
      { label: "DJ & MC", icon: "🎧", keywords: ["dj", "mc", "hypeman", "sound"] },
    ],
  },
  {
    slug: "education",
    name: "Education & tutoring",
    icon: "📚",
    blurb: "Home tutors, exam coaching, language classes and coding bootcamps.",
    keywords: ["education", "tutor", "tutoring", "lesson", "coaching", "training", "school"],
    catalogSlug: "services-education",
    examples: [
      { label: "Home tutoring", icon: "📚", keywords: ["tutor", "tutoring", "lesson", "home lesson"] },
      { label: "Exam coaching", icon: "📝", keywords: ["jamb", "waec", "exam", "coaching"] },
      { label: "Coding classes", icon: "⌨️", keywords: ["coding", "programming", "bootcamp"] },
    ],
  },
  {
    slug: "health-care",
    name: "Health & caregiving",
    icon: "🩺",
    blurb: "Home nurses, caregivers, physiotherapists and certified fitness coaches.",
    keywords: ["health", "nurse", "caregiver", "care", "physiotherapy", "fitness", "therapy"],
    catalogSlug: "services-health",
    examples: [
      { label: "Home nursing", icon: "🩺", keywords: ["nurse", "nursing", "home care"] },
      { label: "Caregiving", icon: "🧑‍🦽", keywords: ["caregiver", "elderly care", "care"] },
      { label: "Physiotherapy", icon: "🦵", keywords: ["physio", "physiotherapy", "rehab"] },
      { label: "Fitness coaching", icon: "🏋️", keywords: ["fitness", "personal trainer", "gym coach"] },
    ],
  },
  {
    slug: "logistics",
    name: "Logistics & haulage",
    icon: "🚛",
    blurb: "Dispatch riders, interstate haulage, clearing agents and warehousing support.",
    keywords: ["logistics", "dispatch", "haulage", "delivery", "clearing", "warehouse", "transport"],
    catalogSlug: "services-logistics",
    examples: [
      { label: "Dispatch rider", icon: "🏍️", keywords: ["dispatch", "rider", "bike delivery"] },
      { label: "Haulage", icon: "🚛", keywords: ["haulage", "truck", "interstate"] },
      { label: "Clearing agent", icon: "📦", keywords: ["clearing agent", "customs", "freight"] },
    ],
  },
  {
    slug: "construction",
    name: "Building & construction",
    icon: "🏗️",
    blurb: "Bricklayers, tilers, POP installers, welders, surveyors and building contractors.",
    keywords: ["construction", "building", "bricklayer", "tiler", "pop", "welding", "surveyor"],
    catalogSlug: "services-construction",
    examples: [
      { label: "Bricklaying & masonry", icon: "🧱", keywords: ["bricklayer", "mason", "blockwork"] },
      { label: "Tiling", icon: "🧿", keywords: ["tiler", "tiling", "tiles"] },
      { label: "POP & ceiling", icon: "🏗️", keywords: ["pop", "ceiling", "plaster"] },
      { label: "Welding & metalwork", icon: "🔧", keywords: ["welder", "welding", "metalwork", "gate"] },
    ],
  },
  {
    slug: "private-security-hire",
    name: "Private Security Hire",
    icon: "🛡️",
    blurb:
      "Licensed, WMPC-verified security companies and professionals — guards, event security, patrols and close protection. Bookings are by quotation with escrow-protected payment.",
    keywords: ["security guard", "bodyguard", "close protection", "event security", "patrol", "bouncer", "gateman"],
    catalogSlug: "services-private-security",
    examples: [
      { label: "Event security", icon: "🎤", keywords: ["event security", "bouncer", "door security", "wedding security"] },
      { label: "Personal protection", icon: "🧍", keywords: ["bodyguard", "personal protection", "close protection"] },
      { label: "Residential security", icon: "🏠", keywords: ["residential security", "home guard", "estate security", "gateman"] },
      { label: "Commercial security", icon: "🏢", keywords: ["commercial security", "office security", "site security", "warehouse security"] },
      { label: "Security patrol", icon: "🚓", keywords: ["patrol", "security patrol", "mobile patrol"] },
    ],
  },
];

/** Category used when a listing cannot be matched to anything more specific. */
export const OTHER_SERVICES_CATEGORY: ServiceCategoryDef = {
  slug: "other-services",
  name: "Other services",
  icon: "🛠️",
  blurb: "Service listings that do not fit the main categories yet.",
  keywords: ["service", "other"],
  catalogSlug: "services-other",
  examples: [],
};

export function getServiceCategory(slug?: string | null): ServiceCategoryDef | null {
  if (!slug) return null;
  const wanted = slug.trim().toLowerCase();
  if (wanted === OTHER_SERVICES_CATEGORY.slug) return OTHER_SERVICES_CATEGORY;
  return SERVICE_CATEGORIES.find((category) => category.slug === wanted) ?? null;
}

/** Human label for a service category slug (falls back to the slug itself). */
export function serviceCategoryName(slug?: string | null): string {
  return getServiceCategory(slug)?.name ?? "Services";
}

/**
 * Resolves the category that fits a free-text service label
 * ("AC repair" → repairs, "CAC registration" → business & legal).
 */
export function categoryForServiceLabel(label: string): ServiceCategoryDef | null {
  const needle = label.trim().toLowerCase();
  if (!needle) return null;

  for (const category of SERVICE_CATEGORIES) {
    for (const example of category.examples) {
      if (example.label.toLowerCase() === needle) return category;
    }
  }

  let best: { category: ServiceCategoryDef; score: number } | null = null;
  for (const category of SERVICE_CATEGORIES) {
    for (const example of category.examples) {
      for (const keyword of [example.label, ...example.keywords]) {
        const term = keyword.toLowerCase();
        if (!needle.includes(term) && !term.includes(needle)) continue;
        const score = term.length + example.label.length;
        if (!best || score > best.score) best = { category, score };
      }
    }
    for (const keyword of category.keywords) {
      if (needle.includes(keyword)) {
        const score = keyword.length;
        if (!best || score > best.score) best = { category, score };
      }
    }
  }
  return best?.category ?? null;
}

/**
 * The category a posted listing belongs to: explicit category tag first, then a
 * textual match against the listing name/description/tags.
 */
export function categoryForListing(listing: {
  name?: string | null;
  description?: string | null;
  tags?: string[] | null;
}): ServiceCategoryDef {
  const tags = (listing.tags ?? []).map((tag) => String(tag).toLowerCase());
  for (const category of SERVICE_CATEGORIES) {
    if (tags.includes(category.slug)) return category;
  }
  const haystack = [listing.name ?? "", listing.description ?? "", ...tags]
    .join(" ")
    .toLowerCase();
  for (const category of SERVICE_CATEGORIES) {
    if (haystack.includes(category.slug.replace(/-/g, " "))) return category;
    if (category.keywords.some((keyword) => haystack.includes(keyword))) return category;
  }
  return OTHER_SERVICES_CATEGORY;
}

/** Market-specific value-added services that keep their existing purchase screen. */
const PROVIDER_ONLY_TILE_TYPES = new Set([
  "NIN",
  "BVN",
  "NIN_BVN",
  "CAC",
  "TRADEMARK",
  "CERTIFICATE_OF_INCORPORATION",
]);

/**
 * Home "Other services" tiles that are *provider* services (identity, business,
 * certification) open a service category instead of the VTU purchase screen.
 * Airtime, data, bills, eSIM and messaging stay on the purchase screen.
 */
export function serviceCategoryForTile(type: string, label: string): ServiceCategoryDef | null {
  const normalised = (type ?? "").toUpperCase();
  if (!PROVIDER_ONLY_TILE_TYPES.has(normalised)) return null;
  return categoryForServiceLabel(label) ?? getServiceCategory("business-legal");
}
