/**
 * Fixtures for the local design preview.
 *
 * These records only exist in `tools/preview` — they are served by the preview
 * server so the mobile UI can be reviewed in a browser when the real API/DB is
 * not reachable. The app itself never contains this data: on a device it talks
 * to the WMPC backend. Shapes mirror `mobile/src/types/index.ts`.
 */

const now = Date.now();
const iso = (offsetMs) => new Date(now + offsetMs).toISOString();
const DAY = 86_400_000;

const img = (name) => `/preview-assets/products/${name}.jpg`;
const cover = (name) => `/preview-assets/covers/${name}.jpg`;
const avatar = (n) => `/preview-assets/avatars/v${n}.jpg`;

export const vendors = [
  {
    id: 9,
    first_name: "Ada",
    last_name: "Obi",
    vendor_profile: {
      business_name: "Gadget World",
      is_verified: true,
      logo_url: avatar(1),
    },
  },
  {
    id: 10,
    first_name: "Tunde",
    last_name: "Bello",
    vendor_profile: {
      business_name: "Sound City",
      is_verified: true,
      logo_url: avatar(2),
    },
  },
  {
    id: 11,
    first_name: "Zainab",
    last_name: "Yusuf",
    vendor_profile: {
      business_name: "StyleHub Lagos",
      is_verified: true,
      logo_url: avatar(3),
    },
  },
  {
    id: 12,
    first_name: "Mama",
    last_name: "Nkechi",
    vendor_profile: {
      business_name: "Mama's Kitchen",
      is_verified: true,
      logo_url: avatar(4),
    },
  },
  {
    id: 13,
    first_name: "Femi",
    last_name: "Adeyemi",
    vendor_profile: {
      business_name: "Home Comfort",
      is_verified: false,
      logo_url: avatar(2),
    },
  },
];

export const categories = [
  {
    id: 60,
    name: "Repairs & maintenance",
    slug: "services-repairs",
    icon: "construct-outline",
    is_active: true,
    children: [{ id: 601, name: "Appliance repair", slug: "appliance-repair", parent_id: 60 }],
  },
  {
    id: 61,
    name: "Home & property",
    slug: "services-home",
    icon: "home-outline",
    is_active: true,
    children: [{ id: 611, name: "Home services", slug: "home-services", parent_id: 61 }],
  },
  {
    id: 62,
    name: "Tech & digital",
    slug: "services-tech",
    icon: "laptop-outline",
    is_active: true,
    children: [{ id: 621, name: "Digital services", slug: "digital-services", parent_id: 62 }],
  },
  {
    id: 63,
    name: "Business & legal",
    slug: "services-business",
    icon: "briefcase-outline",
    is_active: true,
    children: [{ id: 631, name: "Business services", slug: "business-services", parent_id: 63 }],
  },
  {
    id: 1,
    name: "Phones & tablets",
    slug: "phones-tablets",
    icon: "phone-portrait-outline",
    is_active: true,
    children: [
      { id: 101, name: "Smartphones", slug: "smartphones", parent_id: 1 },
      { id: 102, name: "Tablets", slug: "tablets", parent_id: 1 },
    ],
  },
  {
    id: 2,
    name: "Audio",
    slug: "audio",
    icon: "headset-outline",
    is_active: true,
    children: [
      { id: 201, name: "Headphones", slug: "headphones", parent_id: 2 },
      { id: 202, name: "Speakers", slug: "speakers", parent_id: 2 },
    ],
  },
  {
    id: 3,
    name: "Fashion",
    slug: "fashion",
    icon: "shirt-outline",
    is_active: true,
    children: [
      { id: 301, name: "Sneakers", slug: "sneakers", parent_id: 3 },
      { id: 302, name: "Bags", slug: "bags", parent_id: 3 },
    ],
  },
  {
    id: 4,
    name: "Home & living",
    slug: "home-living",
    icon: "home-outline",
    is_active: true,
    children: [],
  },
  {
    id: 5,
    name: "Food & kitchen",
    slug: "food",
    icon: "fast-food-outline",
    is_active: true,
    children: [],
  },
  {
    id: 6,
    name: "Books & learning",
    slug: "books",
    icon: "book-outline",
    is_active: true,
    children: [],
  },
];

const product = (data) => ({
  currency: "NGN",
  status: "ACTIVE",
  stock: 12,
  tags: [],
  average_rating: "4.7",
  rating_count: 128,
  sales_count: 210,
  product_type: "PHYSICAL",
  images: { images: [img(data.image)] },
  created_at: iso(-20 * DAY),
  ...data,
  images: { images: [img(data.image)] },
  vendor: vendors.find((v) => v.id === data.vendor_id) ?? null,
});

export const products = [
  product({
    id: 1,
    vendor_id: 9,
    category_id: 1,
    name: "Samsung Galaxy S24 Ultra 512GB",
    slug: "samsung-galaxy-s24-ultra",
    description:
      "Titanium frame, 200MP camera and the S Pen. Sealed unit with a 12-month Samsung Nigeria warranty.",
    price: 1_250_000,
    stock: 12,
    image: "phone",
    average_rating: "4.8",
    rating_count: 214,
    sales_count: 340,
    compare_at_price: 1_520_000,
    tags: ["samsung", "5g", "flagship"],
    variant_options: {
      colors: ["Titanium grey", "Titanium violet"],
      storage: ["256 GB", "512 GB"],
    },
    has_360: true,
  }),
  product({
    id: 2,
    vendor_id: 10,
    category_id: 2,
    name: "Sony WH-1000XM5 headphones",
    slug: "sony-wh-1000xm5",
    description:
      "Industry-leading noise cancelling, 30-hour battery and multipoint pairing. Midnight black.",
    price: 385_000,
    stock: 7,
    image: "headphones",
    average_rating: "4.9",
    rating_count: 96,
    sales_count: 150,
    variant_options: { colors: ["Black", "Platinum silver"] },
  }),
  product({
    id: 3,
    vendor_id: 11,
    category_id: 3,
    name: "Nike Air Max 270 — UK 9",
    slug: "nike-air-max-270",
    description: "Everyday comfort with a 270° Air unit. Unworn, boxed.",
    price: 96_500,
    stock: 3,
    image: "sneakers",
    average_rating: "4.6",
    rating_count: 58,
    sales_count: 88,
    flash_sale: {
      price: 79_000,
      ends_at: iso(2 * DAY),
      stock_remaining: 3,
    },
  }),
  product({
    id: 4,
    vendor_id: 12,
    category_id: 5,
    name: "Jollof rice + grilled chicken",
    slug: "jollof-rice-grilled-chicken",
    description:
      "Smoky party jollof, grilled chicken, plantain and coleslaw. Ready in 25 minutes.",
    price: 7_500,
    stock: 40,
    image: "jollof",
    product_type: "DIGITAL",
    average_rating: "4.9",
    rating_count: 412,
    sales_count: 1200,
  }),
  product({
    id: 5,
    vendor_id: 9,
    category_id: 1,
    name: "MacBook Pro 14″ M3 512GB",
    slug: "macbook-pro-14-m3",
    description: "M3 chip, 18-hour battery, sealed with UK plug adapter.",
    price: 1_450_000,
    stock: 4,
    image: "laptop",
    average_rating: "4.9",
    rating_count: 41,
    sales_count: 62,
  }),
  product({
    id: 6,
    vendor_id: 11,
    category_id: 3,
    name: "Seiko 5 Sports automatic watch",
    slug: "seiko-5-sports",
    description: "Automatic movement, stainless steel bracelet, 100 m water resistance.",
    price: 220_000,
    stock: 6,
    image: "watch",
    average_rating: "4.7",
    rating_count: 33,
    sales_count: 47,
  }),
  product({
    id: 7,
    vendor_id: 11,
    category_id: 3,
    name: "Full-grain leather tote",
    slug: "leather-tote",
    description: "Hand-stitched in Aba. Fits a 14″ laptop.",
    price: 45_000,
    stock: 15,
    image: "bag",
    average_rating: "4.5",
    rating_count: 26,
    sales_count: 71,
  }),
  product({
    id: 8,
    vendor_id: 13,
    category_id: 4,
    name: "Nordic floor lamp",
    slug: "nordic-floor-lamp",
    description: "Matte black stand with a linen shade and warm LED bulb.",
    price: 38_000,
    stock: 9,
    image: "lamp",
    average_rating: "4.4",
    rating_count: 18,
    sales_count: 29,
  }),
  product({
    id: 9,
    vendor_id: 12,
    category_id: 5,
    name: "Single-origin coffee beans 500g",
    slug: "single-origin-coffee",
    description: "Roasted weekly in Abuja. Notes of cocoa and citrus.",
    price: 12_000,
    stock: 24,
    image: "coffee",
    average_rating: "4.8",
    rating_count: 64,
    sales_count: 190,
  }),
  product({
    id: 10,
    vendor_id: 13,
    category_id: 6,
    name: "Building a Nigerian business (hardback)",
    slug: "building-a-nigerian-business",
    description: "Practical playbook for founders, operators and market teams.",
    price: 8_500,
    stock: 30,
    image: "book",
    product_type: "COURSE",
    average_rating: "4.6",
    rating_count: 21,
    sales_count: 130,
  }),
  product({
    id: 11,
    vendor_id: 13,
    category_id: 4,
    name: "Fiddle-leaf fig, 1.2 m",
    slug: "fiddle-leaf-fig",
    description: "Nursery-grown, delivered potted with care instructions.",
    price: 25_000,
    stock: 5,
    image: "plant",
    average_rating: "4.3",
    rating_count: 12,
    sales_count: 19,
  }),
  product({
    id: 12,
    vendor_id: 13,
    category_id: 4,
    name: "Accent lounge chair",
    slug: "accent-lounge-chair",
    description: "Oak legs, bouclé upholstery, assembly on delivery.",
    price: 150_000,
    stock: 2,
    image: "chair",
    average_rating: "4.7",
    rating_count: 9,
    sales_count: 14,
  }),
];

/** Service listings — `product_type: "SERVICE"`, tagged with their service category. */
export const serviceListings = [
  product({
    id: 21,
    vendor_id: 13,
    category_id: 60,
    name: "AC installation & servicing (Abuja)",
    slug: "ac-installation-servicing-abuja",
    description:
      "Split and window unit installation, gas top-up and quarterly servicing. Same-day callout in Abuja.\n\nService area: Abuja (Wuse, Gwarinpa, Garki)\n\nCategory: Repairs & maintenance",
    price: 25_000,
    stock: 0,
    image: "tools",
    product_type: "SERVICE",
    tags: ["repairs", "ac", "air conditioner", "installation", "servicing"],
    average_rating: "4.9",
    rating_count: 63,
    sales_count: 148,
  }),
  product({
    id: 22,
    vendor_id: 9,
    category_id: 60,
    name: "Phone & laptop screen replacement",
    slug: "phone-laptop-screen-replacement",
    description:
      "Original-quality screens for iPhone, Samsung, Tecno and MacBook. Walk-in or pickup.\n\nService area: Lagos (Ikeja, Yaba)\n\nCategory: Repairs & maintenance",
    price: 18_500,
    stock: 0,
    image: "phone",
    product_type: "SERVICE",
    tags: ["repairs", "phone", "laptop", "screen", "repairer"],
    average_rating: "4.6",
    rating_count: 41,
    sales_count: 96,
  }),
  product({
    id: 23,
    vendor_id: 10,
    category_id: 61,
    name: "Deep home & office cleaning",
    slug: "deep-home-office-cleaning",
    description:
      "Two-person crew, industrial equipment, eco-safe chemicals. Per-room pricing available.\n\nService area: Lagos mainland & island\n\nCategory: Home & property",
    price: 45_000,
    stock: 0,
    image: "cleaning",
    product_type: "SERVICE",
    tags: ["home-services", "cleaning", "cleaner", "deep clean", "janitorial"],
    average_rating: "4.8",
    rating_count: 77,
    sales_count: 210,
  }),
  product({
    id: 24,
    vendor_id: 9,
    category_id: 62,
    name: "Website design & build (5 pages)",
    slug: "website-design-build-5-pages",
    description:
      "Responsive marketing site with CMS, SEO basics and 30 days of support.\n\nService area: Remote · Nigeria-wide\n\nCategory: Tech & digital",
    price: 320_000,
    stock: 0,
    image: "laptop",
    product_type: "SERVICE",
    tags: ["tech-digital", "web", "website", "design", "developer"],
    average_rating: "4.7",
    rating_count: 18,
    sales_count: 27,
  }),
  product({
    id: 25,
    vendor_id: 10,
    category_id: 62,
    name: "Wedding & event photography",
    slug: "wedding-event-photography",
    description:
      "Full-day coverage, two shooters, 300+ edited photos delivered in 10 days.\n\nService area: Abuja & Lagos\n\nCategory: Tech & digital",
    price: 180_000,
    stock: 0,
    image: "camera",
    product_type: "SERVICE",
    tags: ["tech-digital", "photography", "photographer", "events"],
    average_rating: "4.9",
    rating_count: 54,
    sales_count: 88,
  }),
  product({
    id: 26,
    vendor_id: 13,
    category_id: 63,
    name: "CAC company registration (7 working days)",
    slug: "cac-company-registration",
    description:
      "LTD or business-name registration with TIN, status report and stamp duty handled.\n\nService area: Remote · Nigeria-wide\n\nCategory: Business & legal",
    price: 65_000,
    stock: 0,
    image: "business",
    product_type: "SERVICE",
    tags: ["business-legal", "cac", "company registration", "compliance", "trademark"],
    average_rating: "4.5",
    rating_count: 29,
    sales_count: 64,
  }),
];

export const reviews = [
  {
    id: 1,
    product_id: 1,
    rating: 5,
    comment: "Sealed unit, delivered next day in Abuja. Matches the listing photos.",
    created_at: iso(-2 * DAY),
    user: { first_name: "Chidi", last_name: "O." },
  },
  {
    id: 2,
    product_id: 1,
    rating: 4,
    comment: "Battery is excellent. Packaging could be better.",
    created_at: iso(-8 * DAY),
    user: { first_name: "Amaka", last_name: "N." },
  },
  {
    id: 3,
    product_id: 1,
    rating: 5,
    comment: "The S Pen alone is worth it for work.",
    created_at: iso(-14 * DAY),
    user: { first_name: "Sadiq", last_name: "A." },
  },
];

const orderItem = (productId, quantity, options) => {
  const p = products.find((x) => x.id === productId);
  return {
    id: productId * 10,
    product_id: p.id,
    product_name: p.name,
    quantity,
    unit_price: p.price,
    total_price: Number(p.price) * quantity,
    options: options ?? null,
    product: { id: p.id, images: p.images, slug: p.slug },
  };
};

const order = (data) => ({
  currency: "NGN",
  payment_status: "PAID",
  payment_method: "WALLET",
  shipping_fee: 0,
  discount_amount: 0,
  shipping_address: {
    fullName: "Chidi Okonkwo",
    phone: "+234 803 000 0000",
    street: "12 Ademola Adetokunbo Crescent",
    city: "Abuja",
    state: "FCT",
    country: "Nigeria",
  },
  ...data,
  items: data.items ?? [],
  items_count: (data.items ?? []).reduce((n, i) => n + i.quantity, 0),
  total_amount: data.total_amount ?? 0,
  subtotal: data.subtotal ?? data.total_amount ?? 0,
});

export const orders = [
  order({
    id: 1,
    order_number: "WMPC-88214",
    status: "PAID",
    vendor: vendors[0],
    created_at: iso(-3 * 3600_000),
    items: [orderItem(1, 1, { color: "Titanium grey", storage: "512 GB" })],
    subtotal: 1_250_000,
    total_amount: 1_253_500,
    shipping_fee: 3_500,
  }),
  order({
    id: 2,
    order_number: "WMPC-88190",
    status: "PROCESSING",
    vendor: vendors[1],
    created_at: iso(-2 * DAY),
    items: [orderItem(2, 1), orderItem(9, 1)],
    subtotal: 397_000,
    total_amount: 397_000,
    tracking_number: "WMPC-TRK-4410",
  }),
  order({
    id: 3,
    order_number: "WMPC-88102",
    status: "DELIVERED",
    vendor: vendors[2],
    created_at: iso(-9 * DAY),
    items: [orderItem(3, 1, { size: "UK 9" })],
    subtotal: 79_000,
    total_amount: 79_000,
    tracking_number: "WMPC-TRK-3980",
  }),
  order({
    id: 4,
    order_number: "WMPC-87940",
    status: "COMPLETED",
    vendor: vendors[3],
    created_at: iso(-21 * DAY),
    items: [orderItem(4, 2)],
    subtotal: 15_000,
    total_amount: 15_500,
    shipping_fee: 500,
  }),
];

export const shipments = [
  {
    id: 1,
    tracking_number: "WMPC-TRK-4410",
    status: "OUT_FOR_DELIVERY",
    order_id: 2,
    driver_user_id: 501,
    pickup_address: "Gadget World, Wuse 2, Abuja",
    delivery_address: "12 Ademola Adetokunbo Crescent, Wuse II, Abuja",
    created_at: iso(-DAY),
    updated_at: iso(-3600_000),
    proof_of_delivery_url: null,
    order: {
      order_number: "WMPC-88190",
      total_amount: 397_000,
      shipping_address: orders[1].shipping_address,
    },
  },
  {
    id: 2,
    tracking_number: "WMPC-TRK-4390",
    status: "PICKED_UP",
    order_id: 1,
    driver_user_id: 501,
    pickup_address: "Gadget World, Wuse 2, Abuja",
    delivery_address: "9 Mississippi Street, Maitama, Abuja",
    created_at: iso(-6 * 3600_000),
    order: {
      order_number: "WMPC-88214",
      total_amount: 1_253_500,
      shipping_address: orders[0].shipping_address,
    },
  },
  {
    id: 3,
    tracking_number: "WMPC-TRK-3980",
    status: "DELIVERED",
    order_id: 3,
    driver_user_id: 501,
    pickup_address: "StyleHub Lagos, Ikeja",
    delivery_address: "Plot 22, Gwarinpa Estate, Abuja",
    created_at: iso(-9 * DAY),
    proof_of_delivery_url: img("sneakers"),
    order: {
      order_number: "WMPC-88102",
      total_amount: 79_000,
      shipping_address: orders[2].shipping_address,
    },
  },
];

export const wallet = {
  id: 1,
  user_id: 100,
  balance: 450_000,
  available_balance: 450_000,
  pending_balance: 0,
  escrow_balance: 0,
  frozen_balance: 0,
  currency: "NGN",
  is_frozen: false,
};

export const walletTransactions = [
  {
    id: 1,
    type: "CREDIT",
    amount: 250_000,
    balance_after: 450_000,
    description: "Wallet top-up · Paystack",
    reference: "PSK-778812",
    status: "SUCCESS",
    created_at: iso(-2 * DAY),
  },
  {
    id: 2,
    type: "DEBIT",
    amount: 397_000,
    balance_after: 200_000,
    description: "Order WMPC-88190",
    reference: "ORD-88190",
    status: "SUCCESS",
    created_at: iso(-2 * DAY - 3600_000),
  },
  {
    id: 3,
    type: "REFUND",
    amount: 79_000,
    balance_after: 597_000,
    description: "Refund · order WMPC-88102",
    reference: "RFD-1044",
    status: "SUCCESS",
    created_at: iso(-8 * DAY),
  },
  {
    id: 4,
    type: "CREDIT",
    amount: 120_000,
    balance_after: 518_000,
    description: "Affiliate commission payout",
    reference: "AFF-2210",
    status: "SUCCESS",
    created_at: iso(-12 * DAY),
  },
];

export const notifications = [
  {
    id: 1,
    title: "Order WMPC-88190 is on the way",
    message: "Your rider has picked up the order and is heading to Wuse II.",
    type: "ORDER",
    is_read: false,
    created_at: iso(-40 * 60_000),
    action_url: "/orders/2",
    entity_type: "order",
    entity_id: 2,
  },
  {
    id: 2,
    title: "Wallet credited",
    message: "₦250,000 top-up confirmed. Reference PSK-778812.",
    type: "WALLET",
    is_read: false,
    created_at: iso(-2 * DAY),
    action_url: "/wallet",
  },
  {
    id: 3,
    title: "Price drop on your wishlist",
    message: "Nike Air Max 270 is now ₦79,000 — down from ₦96,500.",
    type: "WISHLIST",
    is_read: true,
    created_at: iso(-3 * DAY),
    action_url: "/products/3",
  },
  {
    id: 4,
    title: "Review your delivery",
    message: "How was your experience with StyleHub Lagos?",
    type: "REVIEW",
    is_read: true,
    created_at: iso(-8 * DAY),
    action_url: "/orders/3",
  },
];

export const events = [
  {
    id: 1,
    title: "Abuja Tech Market 2026",
    description:
      "Two days of hardware, software and commerce talks with 80+ vendors.",
    start_at: iso(6 * DAY),
    end_at: iso(7 * DAY),
    venue: "International Conference Centre",
    location: "Abuja, Nigeria",
    is_virtual: false,
    banner_url: cover("blog-1"),
    status: "PUBLISHED",
    ticket_types: [
      { id: 1, name: "General", price: 15_000, quantity_available: 240 },
      { id: 2, name: "VIP", price: 45_000, quantity_available: 40 },
    ],
    vendor: vendors[0],
  },
  {
    id: 2,
    title: "Live commerce masterclass",
    description: "How to run a profitable live shopping show from your phone.",
    start_at: iso(12 * DAY),
    is_virtual: true,
    status: "PUBLISHED",
    banner_url: cover("blog-2"),
    ticket_types: [{ id: 3, name: "Online seat", price: 5_000, quantity_available: 500 }],
    vendor: vendors[1],
  },
  {
    id: 3,
    title: "Lagos food market weekend",
    description: "Taste 40 kitchens, meet the chefs and shop ingredients.",
    start_at: iso(20 * DAY),
    venue: "Victoria Island",
    location: "Lagos, Nigeria",
    status: "PUBLISHED",
    banner_url: cover("blog-3"),
    ticket_types: [{ id: 4, name: "Day pass", price: 8_000, quantity_available: 120 }],
    vendor: vendors[3],
  },
];

export const auctions = [
  {
    id: 1,
    product_id: 5,
    title: "MacBook Pro 14″ M3 — sealed",
    status: "ACTIVE",
    starting_price: 1_200_000,
    current_bid: 1_310_000,
    buy_now_price: 1_450_000,
    ends_at: iso(5 * 3600_000),
    bid_count: 14,
    product: products[4],
    vendor: vendors[0],
  },
  {
    id: 2,
    product_id: 6,
    title: "Seiko 5 Sports — new",
    status: "ACTIVE",
    starting_price: 150_000,
    current_bid: 182_000,
    ends_at: iso(2 * DAY),
    bid_count: 6,
    product: products[5],
    vendor: vendors[2],
  },
  {
    id: 3,
    product_id: 12,
    title: "Bouclé accent chair (ex-display)",
    status: "ENDED",
    starting_price: 90_000,
    current_bid: 128_000,
    ends_at: iso(-DAY),
    bid_count: 21,
    product: products[11],
    vendor: vendors[4],
  },
];

export const liveStreams = [
  {
    id: 1,
    title: "Tuesday tech deals with Ada",
    description: "Phones, laptops and accessories — flash prices for 45 minutes.",
    status: "LIVE",
    viewer_count: 248,
    thumbnail_url: cover("blog-2"),
    hls_url: null,
    playback_url: null,
    started_at: iso(-1800_000),
    vendor: vendors[0],
  },
  {
    id: 2,
    title: "Kitchen restock: jollof night",
    description: "Behind the scenes at Mama's Kitchen.",
    status: "LIVE",
    viewer_count: 91,
    thumbnail_url: cover("blog-3"),
    started_at: iso(-600_000),
    vendor: vendors[3],
  },
  {
    id: 3,
    title: "Sneaker drop preview",
    status: "SCHEDULED",
    viewer_count: 0,
    thumbnail_url: cover("blog-1"),
    started_at: null,
    vendor: vendors[2],
  },
];

export const blogPosts = [
  {
    id: 1,
    title: "How WMPC vendors sell more with live shopping",
    slug: "sell-more-with-live-shopping",
    excerpt:
      "Live shows convert 3× better than static listings. Here is the playbook our top vendors use.",
    cover_image_url: cover("blog-2"),
    published_at: iso(-4 * DAY),
    read_time_minutes: 6,
    category: { name: "Selling" },
    author: { first_name: "Ada", last_name: "Obi" },
    content:
      "<p>Live shopping works because it answers questions while intent is highest.</p><h2>Start with a repeatable format</h2><p>Pick three products, demo them, and keep the show under 45 minutes.</p><h2>Keep stock honest</h2><p>The app reads stock from the same catalogue as your storefront, so overselling is impossible.</p>",
  },
  {
    id: 2,
    title: "Delivery that customers trust",
    slug: "delivery-that-customers-trust",
    excerpt:
      "Proof of delivery, live tracking and honest ETAs cut support tickets by a third.",
    cover_image_url: cover("blog-3"),
    published_at: iso(-11 * DAY),
    read_time_minutes: 4,
    category: { name: "Operations" },
    author: { first_name: "Tunde", last_name: "Bello" },
    content:
      "<p>Customers forgive delays when they can see where an order is.</p><p>Every shipment in WMPC carries a tracking number and a delivery photo.</p>",
  },
  {
    id: 3,
    title: "Selling digital products on WMPC",
    slug: "selling-digital-products",
    excerpt:
      "Courses, templates and memberships share the same checkout and settlement engine.",
    cover_image_url: cover("blog-1"),
    published_at: iso(-18 * DAY),
    read_time_minutes: 5,
    category: { name: "Product" },
    author: { first_name: "Zainab", last_name: "Yusuf" },
    content:
      "<p>Digital products settle exactly like physical orders.</p><p>Buyers get instant access from their library.</p>",
  },
];

export const foodVendors = [
  {
    id: 12,
    business_name: "Mama's Kitchen",
    description: "Home-style Nigerian food, cooked to order.",
    logo_url: avatar(4),
    cover_image_url: cover("blog-3"),
    rating: 4.9,
    delivery_fee: 1_500,
    delivery_time_minutes: 25,
    city: "Abuja",
    state: "FCT",
    is_open: true,
  },
  {
    id: 15,
    business_name: "Suya Republic",
    description: "Charcoal-grilled suya and sides.",
    logo_url: avatar(1),
    cover_image_url: cover("blog-1"),
    rating: 4.7,
    delivery_fee: 2_000,
    delivery_time_minutes: 35,
    city: "Abuja",
    state: "FCT",
    is_open: true,
  },
  {
    id: 16,
    business_name: "Green Bowl",
    description: "Salads, smoothies and plant-based plates.",
    logo_url: avatar(3),
    cover_image_url: cover("blog-2"),
    rating: 4.5,
    delivery_fee: 1_000,
    delivery_time_minutes: 20,
    city: "Abuja",
    state: "FCT",
    is_open: false,
  },
];

export const foodMenus = {
  12: [
    {
      id: 1,
      name: "Rice & mains",
      categories: [
        {
          id: 11,
          name: "Rice & mains",
          dishes: [
            {
              id: 1,
              name: "Jollof rice + grilled chicken",
              description: "Smoky party jollof, plantain, coleslaw.",
              price: 7_500,
              image_url: img("jollof"),
              is_available: true,
            },
            {
              id: 2,
              name: "Fried rice + turkey",
              description: "Vegetable fried rice with peppered turkey.",
              price: 8_500,
              image_url: img("coffee"),
              is_available: true,
            },
          ],
        },
        {
          id: 12,
          name: "Drinks",
          dishes: [
            {
              id: 3,
              name: "Zobo (500 ml)",
              description: "Hibiscus, ginger and pineapple.",
              price: 1_500,
              image_url: img("coffee"),
              is_available: true,
            },
          ],
        },
      ],
    },
  ],
  15: [
    {
      id: 2,
      name: "Grill",
      categories: [
        {
          id: 21,
          name: "Grill",
          dishes: [
            {
              id: 4,
              name: "Beef suya wrap",
              description: "Yaji-spiced beef, onions, tomato.",
              price: 4_500,
              image_url: img("jollof"),
              is_available: true,
            },
          ],
        },
      ],
    },
  ],
  16: [],
};

export const plans = [
  {
    id: 1,
    name: "WMPC Plus · monthly",
    description: "Free delivery over ₦20,000 and early access to flash sales.",
    price: 2_500,
    currency: "NGN",
    interval: "MONTHLY",
    features: ["Free delivery", "Early access", "Priority support"],
    is_active: true,
  },
  {
    id: 2,
    name: "WMPC Plus · yearly",
    description: "Two months free compared with monthly.",
    price: 25_000,
    currency: "NGN",
    interval: "YEARLY",
    features: ["Everything in monthly", "2 months free", "Annual gift card"],
    is_active: true,
  },
  {
    id: 3,
    name: "Vendor Pro",
    description: "Lower commission and advanced analytics for growing stores.",
    price: 15_000,
    currency: "NGN",
    interval: "MONTHLY",
    features: ["Reduced commission", "Advanced analytics", "Bulk upload"],
    is_active: true,
  },
];

export const mySubscription = {
  id: 1,
  plan_id: 1,
  status: "ACTIVE",
  plan: plans[0],
  current_period_end: iso(18 * DAY),
  next_billing_at: iso(18 * DAY),
  started_at: iso(-12 * DAY),
  auto_renew: true,
};

export const library = [
  {
    id: 1,
    product_id: 10,
    title: "Building a Nigerian business (ebook)",
    product_name: "Building a Nigerian business",
    file_url: img("book"),
    download_url: "/preview-assets/products/book.jpg",
    purchased_at: iso(-18 * DAY),
    format: "PDF",
    size: "4.2 MB",
  },
  {
    id: 2,
    product_id: 11,
    title: "Live commerce starter kit",
    product_name: "Live commerce starter kit",
    file_url: img("plant"),
    purchased_at: iso(-40 * DAY),
    format: "ZIP",
    size: "18 MB",
  },
];

export const appointments = [
  {
    id: 1,
    product_id: 12,
    service_name: "Furniture assembly consult",
    vendor_name: "Home Comfort",
    scheduled_at: iso(3 * DAY),
    status: "CONFIRMED",
    location: "Home visit · Wuse II",
  },
  {
    id: 2,
    product_id: 1,
    service_name: "Phone setup session",
    vendor_name: "Gadget World",
    scheduled_at: iso(8 * DAY),
    status: "PENDING",
    location: "Gadget World, Wuse 2",
  },
];

export const affiliatePrograms = [
  {
    id: 1,
    name: "WMPC affiliate programme",
    commission_rate: 5,
    status: "ACTIVE",
    cookie_days: 30,
    description: "Earn 5% on every order you refer.",
  },
];

export const affiliateLinks = [
  {
    id: 1,
    code: "ADA-TECH-10",
    url: "https://wmpc.windels.com/r/ADA-TECH-10",
    clicks: 128,
    conversions: 14,
    earnings: 84_000,
    created_at: iso(-30 * DAY),
  },
  {
    id: 2,
    code: "ADA-FOOD",
    url: "https://wmpc.windels.com/r/ADA-FOOD",
    clicks: 41,
    conversions: 6,
    earnings: 9_200,
    created_at: iso(-12 * DAY),
  },
];

export const giftCards = [
  {
    id: 1,
    code: "WMPC-GIFT-8821",
    balance: 50_000,
    initial_balance: 50_000,
    currency: "NGN",
    status: "ACTIVE",
    expires_at: iso(180 * DAY),
    design: "celebration",
    created_at: iso(-20 * DAY),
  },
  {
    id: 2,
    code: "WMPC-GIFT-4402",
    balance: 0,
    initial_balance: 20_000,
    currency: "NGN",
    status: "REDEEMED",
    created_at: iso(-60 * DAY),
  },
];

export const wishlist = [
  {
    id: 1,
    product_id: 3,
    created_at: iso(-6 * DAY),
    price_drop: 17_500,
    product: products[2],
  },
  {
    id: 2,
    product_id: 12,
    created_at: iso(-20 * DAY),
    product: products[11],
  },
];

export const supportTickets = [
  {
    id: 1,
    subject: "Order arrived with a cracked screen",
    description: "The box was sealed but the screen has a hairline crack.",
    status: "OPEN",
    priority: "HIGH",
    category: "Order",
    created_at: iso(-DAY),
    updated_at: iso(-2 * 3600_000),
  },
  {
    id: 2,
    subject: "Wallet withdrawal pending",
    description: "Withdrawal of ₦100,000 has been pending since Friday.",
    status: "IN_PROGRESS",
    priority: "MEDIUM",
    category: "Wallet",
    created_at: iso(-5 * DAY),
  },
];

export const conversations = [
  {
    id: 1,
    type: "VENDOR",
    subject: "Gadget World",
    last_message_at: iso(-25 * 60_000),
    unread_count: 2,
    vendor: { vendor_profile: { business_name: "Gadget World" } },
    last_message: { content: "Yes, the 512GB is in stock.", created_at: iso(-25 * 60_000) },
  },
  {
    id: 2,
    type: "SUPPORT",
    subject: "WMPC support",
    last_message_at: iso(-2 * DAY),
    unread_count: 0,
    last_message: { content: "We have escalated your ticket.", created_at: iso(-2 * DAY) },
  },
];

export const messages = {
  1: [
    {
      id: 1,
      conversation_id: 1,
      sender_id: 100,
      content: "Hi, is the Galaxy S24 Ultra 512GB available?",
      created_at: iso(-40 * 60_000),
      sender: { first_name: "Chidi", last_name: "O." },
    },
    {
      id: 2,
      conversation_id: 1,
      sender_id: 9,
      content: "Yes, the 512GB is in stock. Sealed with warranty.",
      created_at: iso(-25 * 60_000),
      sender: { first_name: "Ada", last_name: "Obi" },
    },
  ],
  2: [
    {
      id: 3,
      conversation_id: 2,
      sender_id: 1,
      content: "We have escalated your ticket to the payments team.",
      created_at: iso(-2 * DAY),
      sender: { first_name: "WMPC", last_name: "Support" },
    },
  ],
};

/* ---------------- Vendor workspace ---------------- */

export const vendorDashboard = {
  revenue: 8_400_000,
  orders: 316,
  units_sold: 402,
  average_order_value: 26_582,
  conversion_rate: 3.4,
  product_views: 18_420,
  revenue_series: Array.from({ length: 12 }, (_, i) => ({
    date: iso(-(11 - i) * 2 * DAY).slice(0, 10),
    revenue: 420_000 + Math.round(Math.sin(i) * 90_000) + i * 30_000,
  })),
  top_products: [
    { id: 1, name: "Samsung Galaxy S24 Ultra", units: 42, revenue: 52_500_000 },
    { id: 5, name: "MacBook Pro 14″ M3", units: 9, revenue: 13_050_000 },
  ],
  low_stock: [
    { id: 1, name: "Samsung Galaxy S24 Ultra", stock: 4 },
    { id: 5, name: "MacBook Pro 14″ M3", stock: 2 },
  ],
};

export const vendorOrders = [
  order({
    id: 11,
    order_number: "WMPC-88220",
    status: "PAID",
    vendor: vendors[0],
    created_at: iso(-50 * 60_000),
    items: [orderItem(1, 1)],
    total_amount: 1_250_000,
    subtotal: 1_250_000,
  }),
  order({
    id: 12,
    order_number: "WMPC-88201",
    status: "PROCESSING",
    vendor: vendors[0],
    created_at: iso(-6 * 3600_000),
    items: [orderItem(5, 1)],
    total_amount: 1_450_000,
    subtotal: 1_450_000,
  }),
  order({
    id: 13,
    order_number: "WMPC-88175",
    status: "SHIPPED",
    vendor: vendors[0],
    created_at: iso(-2 * DAY),
    items: [orderItem(2, 2)],
    total_amount: 770_000,
    subtotal: 770_000,
    tracking_number: "WMPC-TRK-4410",
  }),
];

export const settlements = {
  available_balance: 1_840_000,
  pending: 420_000,
  lifetime_paid: 12_600_000,
  next_payout_date: iso(2 * DAY),
  settlements: [
    {
      id: 1,
      amount: 1_840_000,
      status: "PENDING",
      settlement_date: iso(2 * DAY),
      reference: "STL-2026-1042",
    },
    {
      id: 2,
      amount: 2_100_000,
      status: "PAID",
      settlement_date: iso(-12 * DAY),
      reference: "STL-2026-0981",
    },
  ],
  accounts: [
    {
      id: 1,
      bank_name: "GTBank",
      account_name: "Gadget World Ltd",
      account_number: "0123456789",
      currency: "NGN",
      status: "VERIFIED",
    },
  ],
};

export const coupons = [
  {
    id: 1,
    code: "WMPC10",
    type: "PERCENTAGE",
    value: 10,
    min_order_amount: 50_000,
    usage_limit: 500,
    used_count: 128,
    is_active: true,
    expires_at: iso(30 * DAY),
  },
  {
    id: 2,
    code: "FREESHIP",
    type: "FIXED",
    value: 3_500,
    usage_limit: 200,
    used_count: 41,
    is_active: true,
  },
];

export const flashSales = [
  {
    id: 1,
    product_id: 3,
    sale_price: 79_000,
    starts_at: iso(-DAY),
    ends_at: iso(2 * DAY),
    status: "ACTIVE",
    product: { id: 3, name: "Nike Air Max 270", price: 96_500, images: products[2].images },
  },
  {
    id: 2,
    product_id: 9,
    sale_price: 9_500,
    starts_at: iso(-7 * DAY),
    ends_at: iso(-2 * DAY),
    status: "ENDED",
    product: { id: 9, name: "Single-origin coffee", price: 12_000, images: products[8].images },
  },
];

export const storeSettings = [
  { id: 1, category: "STORE_NAME", value: "Gadget World" },
  { id: 2, category: "ANNOUNCEMENT", value: "Free delivery within Abuja on orders over ₦50,000." },
  { id: 3, category: "RETURN_POLICY", value: "7-day returns on unopened items." },
];

export const onboarding = {
  storeName: "Gadget World",
  storeConfigured: true,
  paymentConfigured: true,
  firstProduct: true,
  completed: false,
  status: "IN_PROGRESS",
};

export const kitchenQueue = [
  {
    id: 1,
    order_number: "WMPC-88301",
    status: "PREPARING",
    total_amount: 16_000,
    created_at: iso(-12 * 60_000),
    customer: { first_name: "Chidi", last_name: "O." },
    items: [
      { id: 1, product_name: "Jollof rice + grilled chicken", quantity: 2 },
      { id: 2, product_name: "Zobo (500 ml)", quantity: 1 },
    ],
  },
  {
    id: 2,
    order_number: "WMPC-88302",
    status: "CONFIRMED",
    total_amount: 7_500,
    created_at: iso(-4 * 60_000),
    customer: { first_name: "Amaka", last_name: "N." },
    items: [{ id: 3, product_name: "Jollof rice + grilled chicken", quantity: 1 }],
  },
];

export const commissionSummary = {
  total_sales: 8_400_000,
  commission_earned: 420_000,
  pending: 84_000,
  paid: 336_000,
  rate: 5,
};

/* ---------------- Admin workspace ---------------- */

export const adminStats = {
  // Mirrors backend `getPlatformStats()` (admin.service.ts) — camelCase.
  totalUsers: 18_420,
  totalCustomers: 17_041,
  totalVendors: 612,
  totalAdmins: 11,
  activeUsers: 17_988,
  suspendedUsers: 23,
};

export const operationsOverview = {
  // Mirrors backend GET /admin/operations-overview (admin.controller.ts).
  generatedAt: iso(-20_000),
  status: "DEGRADED",
  reasons: ["Provider paystack availability 98.4%", "1 failed search-index job"],
  database: { reachable: true, latencyMs: 18 },
  queues: {
    notifications: {
      name: "notifications",
      counts: { active: 1, waiting: 0, delayed: 0, failed: 0, completed: 2_418 },
      oldestWaitingAgeMs: 0,
    },
    settlements: {
      name: "settlements",
      counts: { active: 2, waiting: 2, delayed: 0, failed: 0, completed: 812 },
      oldestWaitingAgeMs: 24_000,
    },
    "search-index": {
      name: "search-index",
      counts: { active: 3, waiting: 7, delayed: 1, failed: 1, completed: 9_012 },
      oldestWaitingAgeMs: 61_000,
      error: "1 job exceeded retry budget",
    },
  },
  queueSummary: { failedJobs: 1, unavailable: 0 },
  alerts: {
    active: [
      {
        id: 1,
        severity: "HIGH",
        source: "payments",
        title: "Paystack latency above budget",
        description: "Hourly p95 latency 1,840 ms against a 900 ms target.",
        status: "ACTIVE",
        createdAt: iso(-40 * 60_000),
      },
    ],
    critical: 0,
    high: 1,
  },
  support: { open: 42, critical: 2 },
  providers: [
    {
      provider: "paystack",
      availability: 98.4,
      failureRate: 6.2,
      latencyMs: 1_840,
      period: "hour",
      recordedAt: iso(-30 * 60_000),
      degraded: true,
    },
    {
      provider: "termii",
      availability: 99.9,
      failureRate: 0.4,
      latencyMs: 420,
      period: "hour",
      recordedAt: iso(-30 * 60_000),
      degraded: false,
    },
  ],
};

export const adminUsers = [
  {
    id: 100,
    first_name: "Chidi",
    last_name: "Okonkwo",
    email: "chidi@example.com",
    role: { name: "CUSTOMER" },
    roleName: "CUSTOMER",
    account_status: "ACTIVE",
    accountStatus: "ACTIVE",
    created_at: iso(-120 * DAY),
  },
  {
    id: 9,
    first_name: "Ada",
    last_name: "Obi",
    email: "ada@gadgetworld.ng",
    role: { name: "VENDOR" },
    roleName: "VENDOR",
    account_status: "ACTIVE",
    accountStatus: "ACTIVE",
    created_at: iso(-400 * DAY),
  },
  {
    id: 501,
    first_name: "Musa",
    last_name: "Ibrahim",
    email: "musa@wmpc.delivery",
    role: { name: "DELIVERY" },
    roleName: "DELIVERY",
    account_status: "ACTIVE",
    accountStatus: "ACTIVE",
    created_at: iso(-200 * DAY),
  },
  {
    id: 2,
    first_name: "WMPC",
    last_name: "Admin",
    email: "admin@wmpc.demo",
    role: { name: "SUPER_ADMIN" },
    roleName: "SUPER_ADMIN",
    account_status: "ACTIVE",
    accountStatus: "ACTIVE",
    created_at: iso(-900 * DAY),
  },
  {
    id: 3,
    first_name: "Bola",
    last_name: "Ade",
    email: "bola@wmpc.demo",
    role: { name: "CONTROL_ADMIN" },
    roleName: "CONTROL_ADMIN",
    account_status: "SUSPENDED",
    accountStatus: "SUSPENDED",
    created_at: iso(-500 * DAY),
  },
];

export const adminRefunds = [
  {
    id: 1,
    order_id: 3,
    amount: 42_000,
    status: "PENDING",
    reason: "Item arrived damaged",
    created_at: iso(-4 * 3600_000),
    order: { order_number: "WMPC-88102" },
  },
  {
    id: 2,
    order_id: 4,
    amount: 9_500,
    status: "APPROVED",
    reason: "Wrong size delivered",
    created_at: iso(-3 * DAY),
    order: { order_number: "WMPC-88077" },
  },
  {
    id: 3,
    order_id: 1,
    amount: 15_000,
    status: "REJECTED",
    reason: "Changed mind",
    created_at: iso(-9 * DAY),
    order: { order_number: "WMPC-87940" },
  },
];

export const supportQueue = [
  {
    id: 1,
    subject: "Order arrived with a cracked screen",
    status: "OPEN",
    priority: "HIGH",
    created_at: iso(-DAY),
    user: { first_name: "Chidi", last_name: "Okonkwo", email: "chidi@example.com" },
  },
  {
    id: 2,
    subject: "Settlement not received",
    status: "OPEN",
    priority: "MEDIUM",
    created_at: iso(-2 * DAY),
    user: { first_name: "Ada", last_name: "Obi", email: "ada@gadgetworld.ng" },
  },
  {
    id: 3,
    subject: "Cannot upload product images",
    status: "PENDING",
    priority: "LOW",
    created_at: iso(-4 * DAY),
    user: { first_name: "Femi", last_name: "Adeyemi", email: "femi@homecomfort.ng" },
  },
];

export const featureFlags = [
  {
    id: 1,
    key: "search.image",
    name: "Image search",
    description: "Camera search on mobile and web.",
    status: "ENABLED",
    rollout_percentage: 100,
    is_enabled: true,
    default_status: "ON",
  },
  {
    id: 2,
    key: "live.shopping",
    name: "Live shopping",
    description: "Vendor livestreams with in-stream carts.",
    status: "ENABLED",
    rollout_percentage: 100,
    is_enabled: true,
    default_status: "ON",
  },
  {
    id: 3,
    key: "checkout.split_payments",
    name: "Split payments",
    description: "Installment checkout for eligible customers.",
    status: "ROLLOUT",
    rollout_percentage: 25,
    is_enabled: false,
    default_status: "OFF",
  },
];

export const announcements = [
  {
    id: 1,
    title: "Black Friday live shows",
    message: "Vendors go live every evening this week.",
    status: "PUBLISHED",
    audience: "ALL",
    created_at: iso(-5 * DAY),
    published_at: iso(-5 * DAY),
    internal_url: "/live",
    action_label: "Watch live",
  },
  {
    id: 2,
    title: "Scheduled maintenance",
    message: "Payments pause 02:00–03:00 WAT on Sunday.",
    status: "DRAFT",
    created_at: iso(-DAY),
    audience: "ALL",
  },
];

export const revenueReport = [
  { period: "2026-10-01", revenue: 4_120_000, orders: 142, commission: 206_000 },
  { period: "2026-10-08", revenue: 4_840_000, orders: 168, commission: 242_000 },
  { period: "2026-10-15", revenue: 5_120_000, orders: 181, commission: 256_000 },
  { period: "2026-10-22", revenue: 3_960_000, orders: 138, commission: 198_000 },
];

export const payoutReport = [
  { period: "2026-10-08", vendor: "Gadget World", amount: 2_100_000, status: "PAID" },
  { period: "2026-10-15", vendor: "StyleHub Lagos", amount: 980_000, status: "PAID" },
  { period: "2026-10-22", vendor: "Gadget World", amount: 1_840_000, status: "PENDING" },
];

export const taxReport = [
  { period: "2026-09", vat_collected: 1_240_000, vat_remitted: 1_240_000, status: "FILED" },
  { period: "2026-10", vat_collected: 860_000, vat_remitted: 0, status: "OPEN" },
];

export const auditLog = [
  {
    id: 1,
    action: "refund.approved",
    actor: "admin@wmpc.demo",
    entity: "refund:2",
    created_at: iso(-2 * 3600_000),
    ip_address: "102.89.34.11",
  },
  {
    id: 2,
    action: "user.role_updated",
    actor: "admin@wmpc.demo",
    entity: "user:9",
    created_at: iso(-DAY),
    ip_address: "102.89.34.11",
  },
  {
    id: 3,
    action: "feature_flag.toggled",
    actor: "admin@wmpc.demo",
    entity: "feature:live.shopping",
    created_at: iso(-2 * DAY),
    ip_address: "102.89.34.11",
  },
];

export const configuration = {
  settings: [
    {
      key: "platform.commission_rate",
      label: "Default commission (%)",
      value: 5,
      category: "Commerce",
      description: "Applied when no vendor-specific rule exists.",
    },
    {
      key: "checkout.min_order_amount",
      label: "Minimum order (NGN)",
      value: 500,
      category: "Commerce",
    },
    {
      key: "delivery.base_fee",
      label: "Base delivery fee (NGN)",
      value: 1_500,
      category: "Logistics",
    },
    {
      key: "search.voice_enabled",
      label: "Voice search",
      value: true,
      category: "Search",
    },
  ],
  integrations: [
    { id: 1, name: "Paystack", provider: "Paystack", status: "ACTIVE", enabled: true },
    { id: 2, name: "Flutterwave", provider: "Flutterwave", status: "ACTIVE", enabled: true },
    { id: 3, name: "Termii SMS", provider: "Termii", status: "INACTIVE", enabled: false },
  ],
  secrets: [
    { secretKey: "PAYSTACK_SECRET_KEY", label: "Paystack secret key", active: true },
    { secretKey: "TERMII_API_KEY", label: "Termii API key", active: false },
  ],
};

export const demoUsers = {
  "customer@wmpc.demo": {
    id: 100,
    email: "customer@wmpc.demo",
    firstName: "Chidi",
    lastName: "Okonkwo",
    phone: "+234 803 000 0000",
    avatarUrl: null,
    roleName: "CUSTOMER",
    accountStatus: "ACTIVE",
    emailVerified: true,
    vendorProfile: null,
  },
  "vendor@wmpc.demo": {
    id: 9,
    email: "vendor@wmpc.demo",
    firstName: "Ada",
    lastName: "Obi",
    phone: "+234 802 111 2222",
    avatarUrl: null,
    roleName: "VENDOR",
    accountStatus: "ACTIVE",
    emailVerified: true,
    vendorProfile: { business_name: "Gadget World", is_verified: true },
  },
  "delivery@wmpc.demo": {
    id: 501,
    email: "delivery@wmpc.demo",
    firstName: "Musa",
    lastName: "Ibrahim",
    phone: "+234 805 333 4444",
    avatarUrl: null,
    roleName: "DELIVERY",
    accountStatus: "ACTIVE",
    emailVerified: true,
    vendorProfile: null,
  },
  "admin@wmpc.demo": {
    id: 2,
    email: "admin@wmpc.demo",
    firstName: "WMPC",
    lastName: "Admin",
    phone: null,
    avatarUrl: null,
    roleName: "SUPER_ADMIN",
    accountStatus: "ACTIVE",
    emailVerified: true,
    vendorProfile: null,
  },
};

/* ---- Nigeria services: the catalog the home "Other services" rail opens ---- */

const serviceProducts = (codes) => codes.map((code) => ({ code }));

export const nigerianServices = [
  {
    id: 1,
    service_type: "AIRTIME",
    provider: "SANDBOX",
    label: "Airtime Top-up",
    category: "telecom",
    price_markup: "2.00",
    is_enabled: true,
    config: {
      destinationLabel: "Phone number",
      productCodeLabel: "Network",
      productCodeRequired: true,
      products: serviceProducts(["MTN", "GLO", "AIRTEL", "9MOBILE"]),
      minAmount: 50,
      maxAmount: 1000000,
    },
  },
  {
    id: 2,
    service_type: "DATA",
    provider: "SANDBOX",
    label: "Data Bundle",
    category: "telecom",
    price_markup: "2.50",
    is_enabled: true,
    config: {
      destinationLabel: "Phone number",
      productCodeLabel: "Network",
      productCodeRequired: true,
      products: serviceProducts(["MTN", "GLO", "AIRTEL", "9MOBILE"]),
      minAmount: 100,
      maxAmount: 200000,
    },
  },
  {
    id: 3,
    service_type: "ELECTRICITY",
    provider: "SANDBOX",
    label: "Electricity Bills",
    category: "utilities",
    price_markup: "1.50",
    is_enabled: true,
    config: {
      destinationLabel: "Meter number",
      productCodeLabel: "Distribution company",
      productCodeRequired: true,
      products: serviceProducts(["IKEDC", "EKEDC", "AEDC", "PHED"]),
      minAmount: 1000,
      maxAmount: 500000,
    },
  },
  {
    id: 4,
    service_type: "CABLE_TV",
    provider: "SANDBOX",
    label: "Cable TV",
    category: "utilities",
    price_markup: "1.00",
    is_enabled: true,
    config: {
      destinationLabel: "Smartcard number",
      productCodeLabel: "Provider",
      productCodeRequired: true,
      products: serviceProducts(["DSTV", "GOTV", "STARTIMES"]),
      minAmount: 1500,
      maxAmount: 100000,
    },
  },
  {
    id: 5,
    service_type: "FLIGHT",
    provider: "SANDBOX",
    label: "Flight Booking",
    category: "travel",
    price_markup: "3.00",
    is_enabled: true,
    config: {
      destinationLabel: "Passenger name",
      productCodeLabel: "Route",
      productCodeRequired: true,
      products: serviceProducts(["LOS-ABJ", "ABJ-LOS", "LOS-PHC"]),
      minAmount: 50000,
      maxAmount: 2000000,
    },
  },
  {
    id: 6,
    service_type: "NIN_BVN",
    provider: "SANDBOX",
    label: "NIN / BVN Verification",
    category: "identity",
    price_markup: "5.00",
    is_enabled: true,
    config: {
      destinationLabel: "NIN or BVN",
      fixedAmount: 2500,
    },
  },
  {
    id: 7,
    service_type: "CAC",
    provider: "SANDBOX",
    label: "CAC Registration",
    category: "business",
    price_markup: "4.00",
    is_enabled: true,
    config: {
      destinationLabel: "Company name",
      fixedAmount: 25000,
    },
  },
];

export const demoPassword = "demo1234";
