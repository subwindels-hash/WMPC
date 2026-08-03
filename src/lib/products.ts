export type CategoryId =
  | "electronics"
  | "fashion"
  | "home-living"
  | "beauty-wellness"
  | "sports-outdoors";

export type Product = {
  slug: string;
  name: string;
  tagline: string;
  description: string;
  highlights: string[];
  price: number;
  compareAtPrice?: number;
  category: CategoryId;
  vendor: string;
  vendorCity: string;
  rating: number;
  reviewCount: number;
  stock: number;
  badge?: "Best Seller" | "New";
  image: string;
  featured?: boolean;
};

export type Category = {
  id: CategoryId;
  label: string;
  blurb: string;
  image: string;
  tint: string;
};

export const categories: Category[] = [
  {
    id: "electronics",
    label: "Electronics",
    blurb: "Audio, wearables & desk setups",
    image: "/images/products/keyboard.jpg",
    tint: "bg-amber-200/60",
  },
  {
    id: "fashion",
    label: "Fashion",
    blurb: "Apparel, bags & accessories",
    image: "/images/products/tote.jpg",
    tint: "bg-rose-200/50",
  },
  {
    id: "home-living",
    label: "Home & Living",
    blurb: "Objects for everyday rituals",
    image: "/images/products/coffee-set.jpg",
    tint: "bg-emerald-200/50",
  },
  {
    id: "beauty-wellness",
    label: "Beauty & Wellness",
    blurb: "Clean self-care essentials",
    image: "/images/products/serum.jpg",
    tint: "bg-violet-200/50",
  },
  {
    id: "sports-outdoors",
    label: "Sports & Outdoors",
    blurb: "Gear for getting outside",
    image: "/images/products/yoga-mat.jpg",
    tint: "bg-sky-200/50",
  },
];

export const categoryLabel = (id: CategoryId): string =>
  categories.find((c) => c.id === id)?.label ?? id;

export const products: Product[] = [
  {
    slug: "aurora-wireless-headphones",
    name: "Aurora Wireless Headphones",
    tagline: "Studio-tuned sound with 40 hours of battery",
    description:
      "Hand-tuned 40mm drivers deliver a warm, detailed soundstage that makes every playlist feel live. Memory-foam ear cushions and a lightweight frame keep them comfortable through back-to-back meetings, flights, and late-night listening sessions.",
    highlights: [
      "40-hour battery with 10-minute quick charge",
      "Hybrid active noise cancellation",
      "Memory-foam cushions & foldable frame",
      "Multipoint Bluetooth 5.3",
    ],
    price: 189,
    compareAtPrice: 249,
    category: "electronics",
    vendor: "Northwind Audio",
    vendorCity: "Portland, OR",
    rating: 4.8,
    reviewCount: 1243,
    stock: 24,
    badge: "Best Seller",
    image: "/images/products/headphones.jpg",
    featured: true,
  },
  {
    slug: "pulse-smartwatch-s2",
    name: "Pulse Smartwatch S2",
    tagline: "Health tracking that fits your wrist and your life",
    description:
      "Track heart rate, sleep, and 40+ workout modes with clinical-grade sensors packed into a slim charcoal case. The always-on display is readable in full sun, and the battery runs up to 10 days between charges.",
    highlights: [
      "10-day battery life",
      "Always-on AMOLED display",
      "Water resistant to 50m",
      "Sleep, HR & SpO2 tracking",
    ],
    price: 159,
    category: "electronics",
    vendor: "Vertex Labs",
    vendorCity: "Austin, TX",
    rating: 4.6,
    reviewCount: 862,
    stock: 40,
    badge: "New",
    image: "/images/products/smartwatch.jpg",
    featured: true,
  },
  {
    slug: "retro-keys-mechanical-keyboard",
    name: "Retro Keys Mechanical Keyboard",
    tagline: "Creamy tactile switches in a retro shell",
    description:
      "A compact 75% layout with hot-swappable tactile switches and PBT keycaps in a warm retro palette. Lubed stabilizers and a silicone dampener make every keystroke sound like a satisfied click.",
    highlights: [
      "Hot-swappable tactile switches",
      "75% layout with knob & OLED badge",
      "Doubleshot PBT keycaps",
      "Tri-mode: USB-C, BT 5.1, 2.4GHz",
    ],
    price: 129,
    compareAtPrice: 159,
    category: "electronics",
    vendor: "Keycap Co.",
    vendorCity: "Brooklyn, NY",
    rating: 4.9,
    reviewCount: 517,
    stock: 18,
    image: "/images/products/keyboard.jpg",
  },
  {
    slug: "sole-canvas-sneakers",
    name: "Sole Canvas Sneakers",
    tagline: "Everyday sneakers with a gum sole that grips",
    description:
      "Cut from heavyweight organic canvas with a vulcanized gum rubber sole, these sneakers break in like old friends. Minimal stitching and a clean silhouette go with everything from denim to dresses.",
    highlights: [
      "Heavyweight organic canvas upper",
      "Vulcanized gum rubber outsole",
      "Cushioned insole, removable",
      "True to size fit",
    ],
    price: 84,
    category: "fashion",
    vendor: "Marrow Footwear",
    vendorCity: "Lisbon, PT",
    rating: 4.7,
    reviewCount: 2094,
    stock: 55,
    badge: "Best Seller",
    image: "/images/products/sneakers.jpg",
    featured: true,
  },
  {
    slug: "harbor-leather-tote",
    name: "Harbor Leather Tote",
    tagline: "Full-grain leather that only gets better with age",
    description:
      "Cut from a single hide of vegetable-tanned leather and hand-finished in a small Lisbon workshop. Fits a 16\" laptop, with an interior zip pocket, magnetic closure, and brass hardware that develops a warm patina.",
    highlights: [
      "Vegetable-tanned full-grain leather",
      "Fits 16\" laptops",
      "Interior zip pocket & magnetic closure",
      "Handmade, brass hardware",
    ],
    price: 148,
    compareAtPrice: 185,
    category: "fashion",
    vendor: "Aurelia Studio",
    vendorCity: "Lisbon, PT",
    rating: 4.8,
    reviewCount: 731,
    stock: 12,
    image: "/images/products/tote.jpg",
    featured: true,
  },
  {
    slug: "ember-pour-over-set",
    name: "Ember Pour-Over Set",
    tagline: "A slow-morning ritual, kiln-fired by hand",
    description:
      "A speckled stoneware dripper and matching carafe, thrown and glazed by hand in small batches. The set pours a bright, even cup and looks at home on any counter. Dishwasher safe, microwave safe.",
    highlights: [
      "Hand-thrown speckled stoneware",
      "Dripper + 600ml carafe",
      "Dishwasher & microwave safe",
      "Includes 40 unbleached filters",
    ],
    price: 72,
    category: "home-living",
    vendor: "Kiln & Clay",
    vendorCity: "Asheville, NC",
    rating: 4.9,
    reviewCount: 388,
    stock: 21,
    image: "/images/products/coffee-set.jpg",
  },
  {
    slug: "three-wick-amber-candles",
    name: "Three-Wick Amber Candles",
    tagline: "Coconut-wax candles with warm, woody notes",
    description:
      "Three reusable amber jars with a slow-burning coconut-soy wax blend. Notes of cedar, amber, and a whisper of vanilla — poured in small batches and finished with a natural wooden lid.",
    highlights: [
      "3 × 8oz candles, ~45h burn each",
      "Coconut-soy wax, cotton wicks",
      "Notes of cedar, amber & vanilla",
      "Reusable amber glass jars",
    ],
    price: 46,
    compareAtPrice: 58,
    category: "home-living",
    vendor: "Sage & Stone",
    vendorCity: "Burlington, VT",
    rating: 4.7,
    reviewCount: 1526,
    stock: 64,
    badge: "Best Seller",
    image: "/images/products/candles.jpg",
  },
  {
    slug: "botanic-glow-serum-set",
    name: "Botanic Glow Serum Set",
    tagline: "Three-step glow, powered by plants",
    description:
      "A starter ritual of vitamin-C serum, hyaluronic booster, and a rich night cream. Formulated with cold-pressed botanicals, fragrance-free, and never tested on animals. Dermatologist-reviewed.",
    highlights: [
      "Vitamin C, HA & squalane complex",
      "Fragrance-free, vegan",
      "Dermatologist reviewed",
      "3-step set, ~8 week supply",
    ],
    price: 64,
    category: "beauty-wellness",
    vendor: "Fern Apothecary",
    vendorCity: "Boulder, CO",
    rating: 4.6,
    reviewCount: 943,
    stock: 30,
    badge: "New",
    image: "/images/products/serum.jpg",
    featured: true,
  },
  {
    slug: "terra-yoga-mat",
    name: "Terra Yoga Mat",
    tagline: "Grip that holds, cushion that gives",
    description:
      "A 5mm natural-rubber mat with a moisture-wicking top layer that grips better as you sweat. Closed-cell surface is easy to wipe clean, and the sage tone looks calm in any studio or living room.",
    highlights: [
      "5mm natural rubber base",
      "Moisture-wicking grippy top",
      "Closed-cell, easy to clean",
      "Includes carry strap",
    ],
    price: 58,
    compareAtPrice: 72,
    category: "sports-outdoors",
    vendor: "Kobo Supply",
    vendorCity: "Denver, CO",
    rating: 4.8,
    reviewCount: 1105,
    stock: 37,
    image: "/images/products/yoga-mat.jpg",
  },
];

export function getProduct(slug: string): Product | undefined {
  return products.find((p) => p.slug === slug);
}

export function getFeatured(): Product[] {
  return products.filter((p) => p.featured);
}

export function getBestSellers(limit = 4): Product[] {
  return [...products]
    .sort((a, b) => b.reviewCount - a.reviewCount)
    .slice(0, limit);
}

export function getRelated(product: Product, limit = 4): Product[] {
  const sameCategory = products.filter(
    (p) => p.category === product.category && p.slug !== product.slug
  );
  const others = products.filter(
    (p) => p.category !== product.category && p.slug !== product.slug
  );
  return [...sameCategory, ...others].slice(0, limit);
}

export type SortKey = "featured" | "price-asc" | "price-desc" | "rating";

export function filterProducts(
  q?: string | null,
  category?: string | null,
  sort: SortKey = "featured"
): Product[] {
  const query = q?.trim().toLowerCase() ?? "";
  let list = products.filter((p) => {
    const matchesQuery =
      !query ||
      p.name.toLowerCase().includes(query) ||
      p.tagline.toLowerCase().includes(query) ||
      p.vendor.toLowerCase().includes(query) ||
      p.description.toLowerCase().includes(query);
    const matchesCategory =
      !category ||
      category === "all" ||
      p.category === (category as CategoryId);
    return matchesQuery && matchesCategory;
  });

  switch (sort) {
    case "price-asc":
      list = [...list].sort((a, b) => a.price - b.price);
      break;
    case "price-desc":
      list = [...list].sort((a, b) => b.price - a.price);
      break;
    case "rating":
      list = [...list].sort((a, b) => b.rating - a.rating);
      break;
    default:
      list = [...list].sort((a, b) => b.reviewCount - a.reviewCount);
  }
  return list;
}
