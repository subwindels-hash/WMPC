/**
 * WMPC marketplace catalogue — the canonical category taxonomy.
 *
 * Thirty-one departments, every subcategory and the child categories shoppers
 * actually filter by. This module is the single source of truth:
 *
 *   • `prisma/seed.ts` (and `npm run db:seed:categories`) upserts it into
 *     `product_categories` keyed on `slug`, so re-running never duplicates a
 *     category and never disturbs products already linked to one.
 *   • `scripts/verify-category-catalogue.mts` proves every department and
 *     subcategory resolves to an optimised image that exists on disk.
 *   • `scripts/generate-category-catalogue-snapshot.mjs` publishes the
 *     frontend/mobile snapshot used as an offline fallback.
 *
 * Imagery lives in `frontend/public/images/categories/<department>/<slug>.webp`
 * — one 4:3 (800×600) card image per department and per subcategory, plus a
 * 8:3 (1440×540) landing banner per department. Child categories render as
 * text chips in the mega-menu and inherit the nearest ancestor's photograph
 * when a surface displays them as a tile, so no child ever shows a broken or
 * duplicated-looking image.
 *
 * Slugs for departments and subcategories are declared explicitly (they appear
 * in URLs, image filenames and SEO metadata, so they must be stable). Child
 * slugs are derived from the name and de-duplicated deterministically below.
 */

export const CATEGORY_IMAGE_ROOT = '/images/categories';

export interface CatalogueChildCategory {
  name: string;
  slug: string;
  /** Child chips have no photograph of their own; they inherit the parent's. */
  image: null;
}

export interface CatalogueSubcategory {
  name: string;
  slug: string;
  description: string;
  icon: string;
  image: string;
  imageAlt: string;
  seoTitle: string;
  seoDescription: string;
  /** Department slug — lets a consumer resolve the parent without a tree walk. */
  departmentSlug: string;
  children: CatalogueChildCategory[];
}

export interface CatalogueDepartment {
  name: string;
  slug: string;
  description: string;
  icon: string;
  order: number;
  /** Featured departments fill the homepage "Popular Categories" rail. */
  featured: boolean;
  image: string;
  imageAlt: string;
  banner: string;
  bannerAlt: string;
  seoTitle: string;
  seoDescription: string;
  /** Category landing page route rendered by the web app. */
  landingPath: string;
  subcategories: CatalogueSubcategory[];
}

export interface CategoryCatalogue {
  departments: CatalogueDepartment[];
  /** Every node in the tree, parents before children. */
  nodes: FlatCatalogueNode[];
  counts: { departments: number; subcategories: number; children: number; total: number };
}

export interface FlatCatalogueNode {
  level: 1 | 2 | 3;
  name: string;
  slug: string;
  description: string | null;
  icon: string | null;
  image: string | null;
  imageAlt: string | null;
  banner: string | null;
  bannerAlt: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
  order: number;
  featured: boolean;
  parentSlug: string | null;
  departmentSlug: string;
  landingPath: string;
}

interface RawSubcategory {
  slug: string;
  name: string;
  icon: string;
  description: string;
  children?: string[];
}

interface RawDepartment {
  order: number;
  slug: string;
  name: string;
  icon: string;
  description: string;
  featured?: boolean;
  subs: RawSubcategory[];
}

/** Image filenames are derived from slugs so a rename in the catalogue can
 * never silently orphan an artwork file — the validator fails instead. */
export function categoryCardImage(departmentSlug: string, slug: string): string {
  return `${CATEGORY_IMAGE_ROOT}/${departmentSlug}/${slug}.webp`;
}

export function categoryBannerImage(departmentSlug: string): string {
  return `${CATEGORY_IMAGE_ROOT}/${departmentSlug}/banner.webp`;
}

export function categoryLandingPath(slug: string): string {
  return `/categories/${slug}`;
}

function truncate(value: string, max: number): string {
  if (value.length <= max) return value;
  const cut = value.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).replace(/[,;.\s]+$/, '')}…`;
}

function departmentSeoTitle(name: string): string {
  return truncate(`${name} — Shop on WMPC`, 60);
}

function departmentSeoDescription(description: string): string {
  return truncate(`${description} Verified vendors, nationwide delivery and buyer protection on WMPC.`, 160);
}

function subcategorySeoTitle(subName: string, departmentName: string): string {
  return truncate(`${subName} — ${departmentName} | WMPC`, 60);
}

function subcategorySeoDescription(description: string, subName: string, departmentName: string): string {
  return truncate(
    `${description} Compare ${subName} from verified ${departmentName} vendors on WMPC with secure payment and delivery across Nigeria.`,
    160,
  );
}

export function slugifyCategoryName(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    // "Men's" → "Mens" and "Kitchen & Dining" → "kitchen-dining": the catalogue's
    // own slugs drop possessives and ampersands rather than spelling them out.
    .replace(/['’]/g, '')
    .replace(/&/g, ' ')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
    .slice(0, 60);
}

const RAW_CATALOGUE: RawDepartment[] = [
  {
    order: 10, slug: 'electronics', name: 'Electronics', icon: '📱', featured: true,
    description: 'Phones, computers, televisions, cameras, audio and smart devices from verified electronics vendors.',
    subs: [
      { slug: 'mobile-phones-tablets', name: 'Mobile Phones & Tablets', icon: '📲', description: 'Smartphones, feature phones, tablets and the accessories that keep them running.', children: ['Smartphones', 'Feature Phones', 'Tablets & eReaders', 'Power Banks & Chargers', 'Phone Cases & Screen Protectors', 'SIM Cards & Data Bundles'] },
      { slug: 'computers-laptops', name: 'Computers & Laptops', icon: '💻', description: 'Laptops, desktops, monitors, printers and networking gear for home and office.', children: ['Laptops', 'Desktops & Workstations', 'Monitors & Displays', 'Printers & Scanners', 'Keyboards, Mice & Accessories', 'Routers & Networking'] },
      { slug: 'tv-audio-video', name: 'TV, Audio & Video', icon: '📺', description: 'Televisions, speakers, headphones and home theatre systems for every budget.', children: ['Televisions', 'Speakers & Soundbars', 'Headphones & Earbuds', 'Home Theatre Systems', 'Projectors & Screens', 'TV Stands & Mounts'] },
      { slug: 'cameras-photography', name: 'Cameras & Photography', icon: '📷', description: 'Digital cameras, lenses, drones and the lighting and support gear behind them.', children: ['Digital Cameras', 'Camcorders & Action Cameras', 'Camera Lenses', 'Tripods & Stabilisers', 'Drones & Aerial Cameras', 'Studio Lighting & Backdrops'] },
      { slug: 'gaming-consoles', name: 'Gaming & Consoles', icon: '🎮', description: 'Consoles, games, controllers and gaming PCs for casual and competitive play.', children: ['Gaming Consoles', 'Video Games', 'Controllers & Accessories', 'Gaming PCs & Laptops', 'Gaming Chairs & Desks'] },
      { slug: 'smart-home-wearables', name: 'Smart Home & Wearables', icon: '⌚', description: 'Smart watches, fitness trackers, smart speakers and connected home devices.', children: ['Smart Watches', 'Fitness Trackers', 'Smart Speakers & Displays', 'Smart Lighting', 'Smart Plugs & Hubs'] },
    ],
  },
  {
    order: 20, slug: 'fashion', name: 'Fashion & Clothing', icon: '👗', featured: true,
    description: 'Women\'s, men\'s and kids\' clothing, traditional wear, fabrics and fashion accessories.',
    subs: [
      { slug: 'womens-clothing', name: 'Women\'s Clothing', icon: '👚', description: 'Dresses, tops, skirts, trousers and traditional styles for women.', children: ['Dresses', 'Tops & Blouses', 'Skirts', 'Trousers & Jeans', 'Ankara & Traditional Wear', 'Activewear & Loungewear', 'Plus Size'] },
      { slug: 'mens-clothing', name: 'Men\'s Clothing', icon: '👔', description: 'Shirts, trousers, suits, kaftans and everyday menswear.', children: ['Shirts', 'T-Shirts & Polos', 'Trousers & Jeans', 'Suits & Blazers', 'Agbada, Kaftan & Traditional Wear', 'Jackets & Outerwear', 'Shorts'] },
      { slug: 'kids-clothing', name: 'Kids\' Clothing', icon: '🧒', description: 'Boys\', girls\' and toddler clothing, including school uniforms and sets.', children: ['Girls\' Clothing', 'Boys\' Clothing', 'Babies & Toddlers', 'School Uniforms', 'Kids\' Sets & Occasion Wear'] },
      { slug: 'fashion-accessories', name: 'Fashion Accessories', icon: '🧣', description: 'Belts, hats, scarves, gloves and sunglasses that finish an outfit.', children: ['Belts', 'Hats & Caps', 'Scarves & Wraps', 'Sunglasses & Eyewear', 'Gloves & Socks', 'Hair Accessories'] },
      { slug: 'fabrics-textiles', name: 'Fabrics & Textiles', icon: '🧵', description: 'Ankara, lace, aso oke and linings sold by the yard for tailors and families.', children: ['Ankara & Wax Prints', 'Lace & Aso Oke', 'Chiffon, Silk & Satin', 'Cotton & Linings', 'Sewing Threads & Notions'] },
    ],
  },
  {
    order: 30, slug: 'shoes-footwear', name: 'Shoes & Footwear', icon: '👟', featured: true,
    description: 'Sneakers, formal shoes, boots, sandals and safety footwear for men, women and kids.',
    subs: [
      { slug: 'mens-shoes', name: 'Men\'s Shoes', icon: '👞', description: 'Sneakers, formal shoes, loafers, boots and sandals for men.', children: ['Sneakers', 'Formal & Office Shoes', 'Loafers & Slip-Ons', 'Boots', 'Sandals & Slides'] },
      { slug: 'womens-shoes', name: 'Women\'s Shoes', icon: '👠', description: 'Heels, flats, sneakers, boots and sandals for women.', children: ['Heels & Pumps', 'Flats & Ballerinas', 'Sneakers', 'Boots & Ankle Boots', 'Sandals & Slides'] },
      { slug: 'kids-shoes', name: 'Kids\' Shoes', icon: '🥿', description: 'School shoes, sneakers, sandals and first walkers for children.', children: ['School Shoes', 'Kids\' Sneakers', 'Sandals & Slippers', 'Baby First Walkers'] },
      { slug: 'sports-safety-footwear', name: 'Sports & Safety Footwear', icon: '🥾', description: 'Running shoes, football boots and certified safety boots for work sites.', children: ['Running Shoes', 'Football & Sports Boots', 'Safety & Work Boots', 'Hiking Shoes', 'Sandals for Sport'] },
      { slug: 'shoe-care-accessories', name: 'Shoe Care & Accessories', icon: '🧴', description: 'Insoles, polish, laces and storage that extend the life of footwear.', children: ['Shoe Polish & Care Kits', 'Insoles & Inserts', 'Laces', 'Shoe Bags & Boxes', 'Shine & Repair Services'] },
    ],
  },
  {
    order: 40, slug: 'bags-luggage', name: 'Bags, Luggage & Accessories', icon: '👜', featured: false,
    description: 'Handbags, backpacks, briefcases, suitcases and leather goods for work and travel.',
    subs: [
      { slug: 'handbags-wallets', name: 'Handbags & Wallets', icon: '👝', description: 'Totes, clutches, crossbody bags, wallets and purses.', children: ['Tote Bags', 'Clutches & Evening Bags', 'Crossbody & Shoulder Bags', 'Wallets & Purses', 'Card Holders'] },
      { slug: 'backpacks-briefcases', name: 'Backpacks & Briefcases', icon: '🎒', description: 'School backpacks, laptop bags and office briefcases.', children: ['School Backpacks', 'Laptop Bags & Sleeves', 'Office Briefcases', 'Anti-Theft Backpacks'] },
      { slug: 'luggage-travel-bags', name: 'Luggage & Travel Bags', icon: '🧳', description: 'Suitcases, cabin bags, duffels and travel organisers.', children: ['Suitcases & Trolleys', 'Cabin & Hand Luggage', 'Duffel & Holdall Bags', 'Travel Organisers & Toiletry Bags', 'Luggage Locks & Tags'] },
      { slug: 'leather-goods-mens-bags', name: 'Leather Goods & Men\'s Bags', icon: '💼', description: 'Messenger bags, leather belts, key holders and handcrafted leather goods.', children: ['Messenger & Satchel Bags', 'Leather Belts', 'Key Holders & Pouches', 'Handcrafted Leather Goods'] },
    ],
  },
  {
    order: 50, slug: 'watches-jewellery', name: 'Watches & Jewellery', icon: '💍', featured: true,
    description: 'Watches, fine and fashion jewellery, and traditional coral and bead work.',
    subs: [
      { slug: 'watches', name: 'Watches', icon: '⌚', description: 'Men\'s, women\'s, smart and luxury watches with straps and boxes.', children: ['Men\'s Watches', 'Women\'s Watches', 'Smart Watches', 'Luxury & Designer Watches', 'Watch Straps & Boxes'] },
      { slug: 'fine-jewellery', name: 'Fine Jewellery', icon: '💎', description: 'Gold, silver and gemstone necklaces, earrings, rings and bracelets.', children: ['Necklaces & Pendants', 'Earrings', 'Rings', 'Bracelets & Bangles', 'Jewellery Sets'] },
      { slug: 'fashion-jewellery', name: 'Fashion & Costume Jewellery', icon: '📿', description: 'Everyday plated and beaded pieces, anklets, brooches and body jewellery.', children: ['Costume Jewellery Sets', 'Anklets', 'Brooches & Pins', 'Body Jewellery', 'Charms & Beads'] },
      { slug: 'traditional-beads-coral', name: 'Traditional Beads & Coral', icon: '🪬', description: 'Coral beads, waist beads and traditional sets for ceremonies.', children: ['Coral Bead Sets', 'Waist Beads', 'Traditional Necklaces', 'Ceremonial Accessories'] },
    ],
  },
  {
    order: 60, slug: 'beauty-personal-care', name: 'Beauty & Personal Care', icon: '💄', featured: true,
    description: 'Skincare, makeup, hair care, wigs, fragrances and personal hygiene products.',
    subs: [
      { slug: 'skincare', name: 'Skincare', icon: '🧖', description: 'Cleansers, serums, moisturisers, sunscreen and body care for every skin type.', children: ['Face Creams & Moisturisers', 'Cleansers & Toners', 'Serums & Treatments', 'Sunscreen & SPF', 'Body Lotions & Oils', 'Dark Spot & Acne Care'] },
      { slug: 'makeup', name: 'Makeup', icon: '💄', description: 'Foundation, lip products, eye makeup and professional brushes.', children: ['Foundation & Concealer', 'Lipsticks & Gloss', 'Eye Makeup & Lashes', 'Face Powders & Blush', 'Makeup Brushes & Tools', 'Nail Polish & Care'] },
      { slug: 'hair-wigs-extensions', name: 'Hair, Wigs & Extensions', icon: '💇', description: 'Human hair and synthetic wigs, weaves, braids and hair care products.', children: ['Wigs & Lace Frontals', 'Extensions & Weaves', 'Braids & Twists', 'Shampoo & Conditioner', 'Styling Tools & Dryers', 'Hair Growth & Oils'] },
      { slug: 'fragrances-deodorants', name: 'Fragrances & Deodorants', icon: '🌸', description: 'Perfumes for her and him, body sprays, oils and deodorants.', children: ['Perfumes for Her', 'Perfumes for Him', 'Body Sprays & Mists', 'Perfume Oils & Attar', 'Deodorants & Antiperspirants'] },
      { slug: 'personal-hygiene-grooming', name: 'Personal Hygiene & Grooming', icon: '🪒', description: 'Bath and body care, oral hygiene, shaving and grooming essentials.', children: ['Bath & Shower', 'Oral Care', 'Shaving & Hair Removal', 'Feminine Care', 'Manicure & Pedicure Tools', 'Men\'s Grooming'] },
    ],
  },
  {
    order: 70, slug: 'home-living', name: 'Home & Living', icon: '🛋️', featured: true,
    description: 'Furniture, décor, bedding, lighting, cleaning supplies and home improvement hardware.',
    subs: [
      { slug: 'furniture', name: 'Furniture', icon: '🛋️', description: 'Sofas, beds, dining sets, office furniture and storage solutions.', children: ['Sofas & Sectionals', 'Beds & Mattresses', 'Dining Tables & Chairs', 'Wardrobes & Storage', 'Office Furniture', 'TV Stands & Shelving'] },
      { slug: 'home-decor', name: 'Home Décor', icon: '🖼️', description: 'Wall art, rugs, mirrors, curtains and decorative accents.', children: ['Wall Art & Frames', 'Rugs & Carpets', 'Mirrors', 'Curtains & Blinds', 'Vases & Ornaments', 'Clocks & Candle Holders'] },
      { slug: 'bedding-bath', name: 'Bedding & Bath', icon: '🛏️', description: 'Bedsheets, duvets, pillows, towels and bathroom textiles.', children: ['Bedsheets & Duvet Sets', 'Pillows & Bolsters', 'Blankets & Throws', 'Towels', 'Bath Mats & Curtains', 'Mattress Protectors'] },
      { slug: 'lighting', name: 'Lighting', icon: '💡', description: 'Ceiling lights, lamps, outdoor lighting, bulbs and fittings.', children: ['Ceiling & Chandelier Lights', 'Table & Floor Lamps', 'Outdoor & Garden Lighting', 'LED Bulbs & Tubes', 'Switches & Fittings'] },
      { slug: 'cleaning-laundry', name: 'Cleaning & Laundry', icon: '🧽', description: 'Detergents, cleaning tools, air fresheners and laundry care.', children: ['Detergents & Soaps', 'Cleaning Tools & Brushes', 'Mops & Buckets', 'Air Fresheners', 'Ironing & Laundry Care', 'Disinfectants'] },
      { slug: 'home-improvement-hardware', name: 'Home Improvement & Hardware', icon: '🔨', description: 'Hand and power tools, paints, plumbing and electrical fittings.', children: ['Hand Tools', 'Power Tools', 'Paints & Accessories', 'Plumbing Supplies', 'Electrical Fittings', 'Fasteners & Adhesives'] },
    ],
  },
  {
    order: 80, slug: 'kitchen-dining', name: 'Kitchen & Dining', icon: '🍽️', featured: false,
    description: 'Cookware, bakeware, tableware, kitchen storage and everyday cooking tools.',
    subs: [
      { slug: 'cookware-bakeware', name: 'Cookware & Bakeware', icon: '🍲', description: 'Pots, pans, pressure cookers, baking dishes and cooking utensils.', children: ['Pots & Cooking Sets', 'Frying Pans & Woks', 'Pressure Cookers', 'Baking Dishes & Trays', 'Cooking Utensils'] },
      { slug: 'dining-tableware', name: 'Dining & Tableware', icon: '🍽️', description: 'Plates, cutlery, glassware and serving dishes for everyday and events.', children: ['Plates & Bowls', 'Cutlery Sets', 'Glassware & Drinkware', 'Serving Dishes & Platters', 'Table Linens & Runners'] },
      { slug: 'kitchen-storage-organisation', name: 'Kitchen Storage & Organisation', icon: '🫙', description: 'Airtight containers, jars, racks and pantry organisers.', children: ['Airtight Containers & Jars', 'Racks & Shelf Organisers', 'Spice Storage', 'Fridge Organisers', 'Bin & Waste Storage'] },
      { slug: 'kitchen-tools-gadgets', name: 'Kitchen Tools & Gadgets', icon: '🔪', description: 'Knives, graters, measuring tools and manual kitchen gadgets.', children: ['Knives & Chopping Boards', 'Graters & Peelers', 'Measuring Cups & Scales', 'Manual Gadgets', 'Thermos & Flasks'] },
    ],
  },
  {
    order: 90, slug: 'appliances', name: 'Appliances', icon: '🔌', featured: true,
    description: 'Large and small home appliances, comfort appliances, personal care devices and spare parts.',
    subs: [
      { slug: 'large-home-appliances', name: 'Large Home Appliances', icon: '🧊', description: 'Refrigerators, freezers, washing machines, cookers and air conditioners.', children: ['Refrigerators & Freezers', 'Washing Machines & Dryers', 'Cookers, Ovens & Ranges', 'Air Conditioners', 'Deep Freezers & Chest Freezers'] },
      { slug: 'small-kitchen-appliances', name: 'Small Kitchen Appliances', icon: '🍹', description: 'Blenders, microwaves, rice cookers, kettles and grills.', children: ['Blenders & Juicers', 'Microwave Ovens', 'Rice Cookers & Steamers', 'Electric Kettles', 'Toasters & Grills', 'Air Fryers'] },
      { slug: 'home-comfort-appliances', name: 'Home Comfort Appliances', icon: '🌀', description: 'Fans, water dispensers, air purifiers, heaters and dehumidifiers.', children: ['Standing & Ceiling Fans', 'Water Dispensers', 'Air Purifiers & Humidifiers', 'Water Heaters', 'Space Heaters & Dehumidifiers'] },
      { slug: 'personal-care-appliances', name: 'Personal Care Appliances', icon: '💨', description: 'Hair dryers, straighteners, shavers, trimmers and electric toothbrushes.', children: ['Hair Dryers & Straighteners', 'Shavers & Trimmers', 'Electric Toothbrushes', 'Facial Care Devices', 'Hair Clipper Kits'] },
      { slug: 'appliance-parts-service', name: 'Appliance Parts & Service', icon: '🛠️', description: 'Spare parts, voltage protection, installation and repair services.', children: ['Spare Parts & Components', 'Stabilisers & Surge Protectors', 'Installation Services', 'Repair & Maintenance Services'] },
    ],
  },
  {
    order: 100, slug: 'grocery-food', name: 'Grocery & Food', icon: '🛒', featured: true,
    description: 'Fresh produce, grains, oils and spices, beverages, snacks and packaged pantry staples.',
    subs: [
      { slug: 'fresh-produce', name: 'Fresh Produce', icon: '🥬', description: 'Vegetables, fruits, tubers and fresh herbs from local farms.', children: ['Vegetables', 'Fruits', 'Tubers, Yam & Cassava', 'Fresh Herbs & Spices', 'Eggs & Poultry Produce'] },
      { slug: 'rice-grains-beans', name: 'Rice, Grains & Beans', icon: '🌾', description: 'Rice, beans, garri, flour, pasta and other pantry staples sold retail or in bags.', children: ['Rice (Local & Foreign)', 'Beans & Legumes', 'Garri, Fufu & Cassava Flour', 'Wheat, Semolina & Grains', 'Pasta, Noodles & Macaroni'] },
      { slug: 'oils-spices-condiments', name: 'Oils, Spices & Condiments', icon: '🫗', description: 'Cooking oils, spices, seasonings, sauces and natural sweeteners.', children: ['Cooking Oils', 'Spices & Seasonings', 'Sauces & Pastes', 'Honey & Sweeteners', 'Salt & Sugar'] },
      { slug: 'beverages-drinks', name: 'Beverages & Drinks', icon: '🥤', description: 'Water, soft drinks, juices, tea, coffee and alcoholic beverages.', children: ['Water & Soft Drinks', 'Juices & Smoothies', 'Tea & Coffee', 'Malt & Energy Drinks', 'Alcoholic Beverages'] },
      { slug: 'snacks-confectionery', name: 'Snacks & Confectionery', icon: '🍪', description: 'Biscuits, pastries, chips, chocolates, nuts and dried fruit.', children: ['Biscuits & Cookies', 'Chips & Crisps', 'Chocolates & Sweets', 'Nuts & Dried Fruits', 'Pastries & Meat Pies'] },
      { slug: 'canned-packaged-food', name: 'Canned & Packaged Foods', icon: '🥫', description: 'Canned goods, breakfast cereals, baby food and ready meals.', children: ['Canned & Tinned Foods', 'Breakfast Cereals', 'Baby Food & Formula', 'Ready Meals & Frozen Foods', 'Condiments & Spreads'] },
    ],
  },
  {
    order: 110, slug: 'baby-kids-toys', name: 'Baby, Kids & Toys', icon: '🧸', featured: true,
    description: 'Baby care essentials, toys and games, kids\' learning supplies and nursery furniture.',
    subs: [
      { slug: 'baby-care-essentials', name: 'Baby Care Essentials', icon: '🍼', description: 'Diapers, wipes, baby food, bathing products and feeding accessories.', children: ['Diapers & Wipes', 'Baby Food & Formula', 'Baby Bathing & Skincare', 'Feeding Bottles & Sterilisers', 'Baby Safety & Health'] },
      { slug: 'toys-games', name: 'Toys & Games', icon: '🧸', description: 'Educational toys, dolls and figures, ride-ons, puzzles and outdoor play.', children: ['Educational & STEM Toys', 'Dolls & Action Figures', 'Ride-On Toys & Cars', 'Board Games & Puzzles', 'Outdoor Play & Slides', 'Soft & Plush Toys'] },
      { slug: 'kids-school-learning', name: 'Kids\' School & Learning', icon: '🎒', description: 'School bags, kids\' stationery, learning aids and reading materials.', children: ['School Bags & Lunch Boxes', 'Kids\' Stationery', 'Learning Aids & Flashcards', 'Children\'s Books'] },
      { slug: 'nursery-baby-furniture', name: 'Nursery & Baby Furniture', icon: '🛌', description: 'Cribs, changing tables, strollers, carriers and safety gates.', children: ['Cribs, Cots & Cradles', 'Changing Tables & Storage', 'Strollers & Prams', 'Baby Carriers & Slings', 'Safety Gates & Playpens'] },
    ],
  },
  {
    order: 120, slug: 'sports-outdoors', name: 'Sports & Outdoors', icon: '⚽', featured: true,
    description: 'Fitness and gym equipment, team sports gear, camping, cycling and water sports.',
    subs: [
      { slug: 'fitness-gym-equipment', name: 'Fitness & Gym Equipment', icon: '🏋️', description: 'Dumbbells, treadmills, home gym machines, yoga gear and resistance bands.', children: ['Dumbbells & Weight Sets', 'Treadmills & Exercise Bikes', 'Home Gym Machines', 'Yoga & Pilates', 'Resistance Bands & Mats', 'Boxing & MMA Gear'] },
      { slug: 'team-sports', name: 'Team Sports', icon: '🏀', description: 'Football, basketball, volleyball equipment, jerseys and team kits.', children: ['Football & Boots', 'Basketball', 'Volleyball', 'Jerseys & Team Kits', 'Athletics & Track Gear'] },
      { slug: 'outdoor-camping', name: 'Outdoor & Camping', icon: '⛺', description: 'Tents, sleeping bags, camping cookware, hiking gear and torches.', children: ['Tents & Shelters', 'Sleeping Bags & Mats', 'Camping Cookware', 'Hiking Backpacks & Poles', 'Torches & Lanterns'] },
      { slug: 'cycling-skating', name: 'Cycling & Skating', icon: '🚴', description: 'Bicycles, cycling accessories, skates, scooters and protective gear.', children: ['Bicycles', 'Cycling Accessories', 'Skates & Skateboards', 'Scooters', 'Helmets & Protection'] },
      { slug: 'swimming-water-sports', name: 'Swimming & Water Sports', icon: '🏊', description: 'Swimwear, goggles, inflatables, snorkelling and pool equipment.', children: ['Swimwear', 'Goggles & Caps', 'Inflatables & Floats', 'Snorkelling & Diving', 'Pool Maintenance'] },
    ],
  },
  {
    order: 130, slug: 'health-wellness', name: 'Health & Wellness', icon: '🩺', featured: true,
    description: 'Vitamins and supplements, medical supplies, pharmacy medicines, wellness devices and family planning.',
    subs: [
      { slug: 'vitamins-supplements', name: 'Vitamins & Supplements', icon: '💊', description: 'Multivitamins, sports nutrition, herbal supplements and immunity boosters.', children: ['Multivitamins', 'Protein & Sports Nutrition', 'Herbal Supplements', 'Immunity Boosters', 'Omega & Fish Oils'] },
      { slug: 'medical-supplies-equipment', name: 'Medical Supplies & Equipment', icon: '🩺', description: 'First aid, monitors, thermometers, mobility aids and diagnostic kits.', children: ['First Aid Kits & Supplies', 'Blood Pressure Monitors', 'Thermometers & Test Kits', 'Mobility Aids & Supports', 'Surgical & Clinic Supplies'] },
      { slug: 'pharmacy-medicines', name: 'Pharmacy & Medicines', icon: '🏥', description: 'Prescription medicines, over-the-counter drugs, pain relief and cold & flu care.', children: ['Prescription Medicines', 'Over-the-Counter Drugs', 'Pain Relief', 'Cold, Flu & Cough', 'Diabetes & Chronic Care'] },
      { slug: 'sexual-wellness-family-planning', name: 'Sexual Wellness & Family Planning', icon: '❤️', description: 'Contraceptives, lubricants, wellness devices and discreet delivery.', children: ['Contraceptives', 'Lubricants', 'Wellness Devices', 'Fertility & Pregnancy Tests'] },
      { slug: 'weight-management-wellness', name: 'Weight Management & Wellness', icon: '🧘', description: 'Weight loss support, detox teas, scales and wellness devices.', children: ['Weight Loss Products', 'Detox & Wellness Teas', 'Scales & Body Monitors', 'Massage & Recovery Devices'] },
    ],
  },
  {
    order: 140, slug: 'automotive-vehicles', name: 'Automotive & Vehicles', icon: '🚗', featured: true,
    description: 'Cars, motorcycles, spare parts, tyres and oils, accessories and auto services.',
    subs: [
      { slug: 'cars-vehicles', name: 'Cars & Vehicles', icon: '🚙', description: 'New and used cars, trucks, vans, motorcycles, tricycles and buses.', children: ['New Cars', 'Used & Tokunbo Cars', 'Trucks & Vans', 'Motorcycles & Tricycles', 'Buses & Commercial Vehicles'] },
      { slug: 'auto-parts-spares', name: 'Auto Parts & Spares', icon: '⚙️', description: 'Engine, brake, suspension, body and electrical parts for every make.', children: ['Engine Parts', 'Brake Systems', 'Suspension & Steering', 'Body Parts & Panels', 'Auto Electrical Parts', 'Transmission & Clutch'] },
      { slug: 'car-accessories-care', name: 'Car Accessories & Care', icon: '🚘', description: 'Interior and exterior accessories, car audio, cleaning and detailing.', children: ['Interior Accessories', 'Exterior Accessories', 'Car Audio & Video', 'Seat Covers & Mats', 'Cleaning & Detailing'] },
      { slug: 'tyres-batteries-oils', name: 'Tyres, Batteries & Oils', icon: '🛞', description: 'Tyres and wheels, batteries, engine oils, lubricants and filters.', children: ['Tyres & Wheels', 'Car Batteries', 'Engine Oils & Lubricants', 'Filters & Fluids'] },
      { slug: 'auto-services-tools', name: 'Auto Services & Tools', icon: '🔧', description: 'Mechanic services, diagnostics, garage tools, towing and vehicle inspection.', children: ['Mechanic & Repair Services', 'Diagnostic Scanners', 'Garage & Workshop Tools', 'Towing & Recovery', 'Vehicle Inspection & Papers'] },
    ],
  },
  {
    order: 150, slug: 'books-education-stationery', name: 'Books, Education & Stationery', icon: '📚', featured: false,
    description: 'Books, courses and tutoring, office and school stationery, and art and learning supplies.',
    subs: [
      { slug: 'books', name: 'Books', icon: '📖', description: 'Fiction, non-fiction, academic textbooks, children\'s books and business titles.', children: ['Fiction & Novels', 'Non-Fiction & Biographies', 'Academic & Textbooks', 'Children\'s Books', 'Business & Finance', 'Religious Books'] },
      { slug: 'courses-tutoring', name: 'Courses & Tutoring', icon: '🎓', description: 'Online courses, certifications, private tutors and exam preparation.', children: ['Online Courses', 'Certification & Exams', 'Private Tutors & Lessons', 'WAEC, JAMB & IELTS Prep'] },
      { slug: 'office-school-stationery', name: 'Office & School Stationery', icon: '✏️', description: 'Notebooks, pens, filing supplies, paper and printing consumables.', children: ['Notebooks & Paper', 'Pens & Writing Instruments', 'Filing & Storage', 'Printing & Ink Consumables', 'Desk Accessories'] },
      { slug: 'art-school-supplies', name: 'Art & School Supplies', icon: '🎨', description: 'Paints, brushes, drawing materials and craft kits for schools and studios.', children: ['Paints & Brushes', 'Drawing & Sketching Materials', 'Craft Kits for Schools', 'Boards, Easels & Frames'] },
    ],
  },
  {
    order: 160, slug: 'art-crafts-collectibles', name: 'Art, Crafts & Collectibles', icon: '🖌️', featured: false,
    description: 'Handmade crafts, fine art and prints, collectibles and antiques, and craft making supplies.',
    subs: [
      { slug: 'handmade-crafts', name: 'Handmade Crafts', icon: '🧺', description: 'Baskets, pottery, wood carvings and textile crafts made by Nigerian artisans.', children: ['Baskets & Woven Goods', 'Pottery & Ceramics', 'Wood Carvings & Sculpture', 'Textile & Raffia Crafts', 'Leather Crafts'] },
      { slug: 'fine-art-prints', name: 'Fine Art & Prints', icon: '🖼️', description: 'Original paintings, wall prints, posters, photography art and sculptures.', children: ['Original Paintings', 'Wall Prints & Posters', 'Photography Art', 'Sculptures & Installations'] },
      { slug: 'collectibles-antiques', name: 'Collectibles & Antiques', icon: '🏺', description: 'Coins, stamps, vintage items, memorabilia and certified antiques.', children: ['Coins & Stamps', 'Vintage & Retro Items', 'Sports & Music Memorabilia', 'Antiques & Artefacts'] },
      { slug: 'craft-supplies-diy', name: 'Craft Supplies & DIY', icon: '🧶', description: 'Beads, jewellery making, fabric crafts, sewing supplies, resin and moulds.', children: ['Beads & Jewellery Making', 'Fabric Crafts & Dyes', 'Sewing & Embroidery Supplies', 'Resin, Moulds & Casting', 'DIY Kits'] },
    ],
  },
  {
    order: 170, slug: 'industrial-commercial-scientific', name: 'Industrial, Commercial & Scientific Equipment', icon: '🏭', featured: false,
    description: 'Industrial machinery, commercial and retail equipment, laboratory instruments, building materials and workwear.',
    subs: [
      { slug: 'industrial-machinery-tools', name: 'Industrial Machinery & Tools', icon: '🏗️', description: 'Power tools, welding equipment, generators, compressors and packaging machinery.', children: ['Industrial Power Tools', 'Welding Equipment', 'Generators & Air Compressors', 'Packaging Machinery', 'Material Handling & Forklifts'] },
      { slug: 'commercial-retail-equipment', name: 'Commercial & Retail Equipment', icon: '🏪', description: 'Shop fittings, POS systems, commercial refrigeration, signage and displays.', children: ['Shop Fittings & Shelving', 'POS & Cash Registers', 'Commercial Refrigeration', 'Signage & Displays', 'Vending & Dispensing Machines'] },
      { slug: 'scientific-laboratory-equipment', name: 'Scientific & Laboratory Equipment', icon: '🔬', description: 'Laboratory instruments, glassware, testing equipment and lab safety supplies.', children: ['Laboratory Instruments', 'Glassware & Consumables', 'Measuring & Testing Equipment', 'Microscopes', 'Laboratory Safety Supplies'] },
      { slug: 'construction-building-materials', name: 'Construction & Building Materials', icon: '🧱', description: 'Cement, blocks, roofing, steel, tiles, plumbing and finishing materials.', children: ['Cement, Blocks & Aggregates', 'Roofing Sheets & Accessories', 'Steel, Rebar & Iron Rods', 'Tiles & Finishing', 'Plumbing & Pipe Materials', 'Doors & Windows'] },
      { slug: 'workwear-safety-gear', name: 'Workwear & Safety Gear', icon: '🦺', description: 'Coveralls, safety boots, gloves, helmets, harnesses and high-visibility wear.', children: ['Coveralls & Uniforms', 'Safety Boots', 'Industrial Gloves', 'Helmets & Harnesses', 'High-Visibility Wear'] },
    ],
  },
  {
    order: 180, slug: 'garden-outdoor-agriculture', name: 'Garden, Outdoor & Agriculture', icon: '🌱', featured: true,
    description: 'Farm equipment, seeds and fertilisers, livestock and poultry, gardening supplies and agricultural services.',
    subs: [
      { slug: 'farm-equipment-machinery', name: 'Farm Equipment & Machinery', icon: '🚜', description: 'Tractors, planting and harvesting tools, irrigation systems and water pumps.', children: ['Tractors & Attachments', 'Planting & Harvesting Tools', 'Irrigation & Sprinklers', 'Water Pumps', 'Farm Storage & Processing'] },
      { slug: 'seeds-fertilisers-agro-inputs', name: 'Seeds, Fertilisers & Agro Inputs', icon: '🌾', description: 'Crop seeds, fertilisers, pesticides, herbicides and animal feed.', children: ['Crop Seeds & Seedlings', 'Fertilisers & Manure', 'Pesticides & Herbicides', 'Animal & Poultry Feed', 'Soil Conditioners'] },
      { slug: 'livestock-poultry', name: 'Livestock & Poultry', icon: '🐄', description: 'Poultry, goats, sheep, cattle, pigs, fish and verified livestock listings.', children: ['Poultry & Birds', 'Goats & Sheep', 'Cattle', 'Pigs', 'Fish & Aquaculture', 'Housing & Feeding Equipment'] },
      { slug: 'gardening-landscaping', name: 'Gardening & Landscaping', icon: '🪴', description: 'Garden tools, plants and flowers, pots and planters, and lawn care.', children: ['Garden Tools', 'Plants, Flowers & Seedlings', 'Pots & Planters', 'Lawn Care & Mowers', 'Soil & Mulch'] },
      { slug: 'agricultural-services-produce', name: 'Agricultural Services & Produce', icon: '🧑\u200d🌾', description: 'Farm labour, agro consulting, storage, processing and raw produce wholesale.', children: ['Farm Labour & Contractors', 'Agro Consulting & Training', 'Storage & Cold Chain', 'Processing Services', 'Raw Produce Wholesale'] },
    ],
  },
  {
    order: 190, slug: 'pet-supplies', name: 'Pet Supplies', icon: '🐕', featured: false,
    description: 'Food, toys, housing, health and grooming supplies for dogs, cats, birds, fish and small animals.',
    subs: [
      { slug: 'dog-supplies', name: 'Dog Supplies', icon: '🐕', description: 'Dog food, leashes and collars, toys, beds and grooming products.', children: ['Dog Food & Treats', 'Leashes, Collars & Harnesses', 'Dog Toys', 'Beds & Kennels', 'Dog Grooming'] },
      { slug: 'cat-supplies', name: 'Cat Supplies', icon: '🐈', description: 'Cat food, litter and trays, toys, scratchers and grooming.', children: ['Cat Food & Treats', 'Litter & Trays', 'Cat Toys', 'Scratchers & Trees', 'Cat Grooming'] },
      { slug: 'bird-small-animal-supplies', name: 'Birds & Small Animals', icon: '🦜', description: 'Bird food and cages, rabbit and guinea pig supplies, feeders and toys.', children: ['Bird Food & Cages', 'Rabbit & Guinea Pig Supplies', 'Feeders & Waterers', 'Small Animal Toys'] },
      { slug: 'fish-aquarium-supplies', name: 'Fish & Aquarium', icon: '🐠', description: 'Aquariums, fish food, filters, pumps and tank décor.', children: ['Aquariums & Tanks', 'Fish Food', 'Filters & Pumps', 'Aquarium Décor & Plants', 'Water Treatment'] },
      { slug: 'pet-health-grooming', name: 'Pet Health & Grooming', icon: '🩹', description: 'Vaccines and medications, flea and tick control, grooming tools and supplements.', children: ['Vaccines & Medications', 'Flea & Tick Control', 'Grooming Tools & Shampoos', 'Pet Supplements', 'Training Aids'] },
    ],
  },
  {
    order: 200, slug: 'music-movies-entertainment', name: 'Music, Movies & Entertainment', icon: '🎬', featured: false,
    description: 'Musical instruments, music and movie media, studio and DJ equipment, and event entertainment services.',
    subs: [
      { slug: 'musical-instruments', name: 'Musical Instruments', icon: '🎸', description: 'Guitars, keyboards, drums, wind and brass instruments and strings.', children: ['Guitars & Bass', 'Keyboards & Pianos', 'Drums & Percussion', 'Wind & Brass', 'Strings & Traditional Instruments', 'Instrument Accessories'] },
      { slug: 'music-audio-media', name: 'Music & Audio Media', icon: '🎵', description: 'Albums, vinyl records, digital downloads and streaming gift cards.', children: ['CDs & Albums', 'Vinyl Records', 'Digital Downloads', 'Streaming Gift Cards'] },
      { slug: 'movies-tv-media', name: 'Movies & TV', icon: '🎞️', description: 'DVDs, Blu-rays, box sets, Nollywood releases and streaming subscriptions.', children: ['DVDs & Blu-rays', 'Box Sets & Collections', 'Nollywood & African Cinema', 'Streaming Subscriptions'] },
      { slug: 'studio-dj-stage-equipment', name: 'Studio, DJ & Stage Equipment', icon: '🎛️', description: 'Mixers, controllers, microphones, audio interfaces and stage lighting.', children: ['DJ Mixers & Controllers', 'Microphones', 'Audio Interfaces & Monitors', 'Stage Lighting & Effects', 'Studio Furniture & Acoustics'] },
      { slug: 'event-entertainment-services', name: 'Event & Entertainment Services', icon: '🎟️', description: 'Event tickets, artists and performers, MCs, DJs and photo and video coverage.', children: ['Event Tickets', 'Artists & Performers', 'MCs & DJs', 'Photo & Video Coverage', 'Comedy & Live Shows'] },
    ],
  },
  {
    order: 210, slug: 'digital-products', name: 'Digital Products & Software', icon: '💿', featured: true,
    description: 'Software licences, app subscriptions, eBooks, online courses, templates and web services delivered instantly.',
    subs: [
      { slug: 'software-licences', name: 'Software & Licences', icon: '🖥️', description: 'Operating systems, antivirus, productivity suites and business software keys.', children: ['Operating Systems', 'Antivirus & Security', 'Productivity Suites', 'Business & Accounting Software', 'Design & Editing Software'] },
      { slug: 'apps-subscriptions-gift-codes', name: 'Apps, Subscriptions & Gift Codes', icon: '🎫', description: 'App subscriptions, streaming services, gaming top-ups and gift card codes.', children: ['App Subscriptions', 'Streaming Services', 'Gaming Top-Ups & Cards', 'Gift Cards & Voucher Codes', 'Cloud Storage Plans'] },
      { slug: 'ebooks-digital-content', name: 'eBooks & Digital Content', icon: '📚', description: 'eBooks, audiobooks, stock media, graphics and ready-made templates.', children: ['eBooks & Guides', 'Audiobooks', 'Stock Photos & Video', 'Graphics & Design Assets', 'Document Templates'] },
      { slug: 'online-courses-certifications', name: 'Online Courses & Certifications', icon: '🎓', description: 'Video courses, certification exam vouchers, tutorials and webinars.', children: ['Video Courses', 'Certification Exam Vouchers', 'Tutorials & Workshops', 'Webinars & Masterclasses'] },
      { slug: 'web-digital-services', name: 'Web & Digital Services', icon: '🌐', description: 'Websites and domains, hosting, digital design services and API integrations.', children: ['Websites & Domains', 'Hosting & Servers', 'Digital Design Services', 'API & Integration Services', 'SEO & Marketing Tools'] },
    ],
  },
  {
    order: 220, slug: 'services-professional', name: 'Services & Professional Services', icon: '🛠️', featured: true,
    description: 'Home and repair services, cleaning, professional and business services, beauty services, tech services and logistics.',
    subs: [
      { slug: 'home-repair-services', name: 'Home & Repair Services', icon: '🔨', description: 'Electricians, plumbers, carpenters, painters and appliance repair.', children: ['Electricians', 'Plumbers', 'Carpenters & Joiners', 'Painters & Decorators', 'AC & Appliance Repair', 'Handyman Services'] },
      { slug: 'cleaning-facility-services', name: 'Cleaning & Facility Services', icon: '🧹', description: 'Home and office cleaning, fumigation, waste disposal and post-construction cleanup.', children: ['Home Cleaning', 'Office & Commercial Cleaning', 'Fumigation & Pest Control', 'Waste Disposal', 'Post-Construction Cleaning'] },
      { slug: 'professional-business-services', name: 'Professional & Business Services', icon: '💼', description: 'Legal, accounting, consulting, marketing, branding and recruitment services.', children: ['Legal Services', 'Accounting & Tax', 'Business Consulting', 'Marketing & Branding', 'HR & Recruitment', 'Insurance & Finance Advice'] },
      { slug: 'beauty-wellness-services', name: 'Beauty & Wellness Services', icon: '💅', description: 'Salons and barbers, spas, makeup artists, nail and lash technicians.', children: ['Salon & Barber Services', 'Spa & Massage', 'Makeup Artists', 'Nail & Lash Technicians', 'Bridal & Event Styling'] },
      { slug: 'tech-digital-services', name: 'Tech & Digital Services', icon: '💻', description: 'Software development, IT support, cloud and data services, and graphic design.', children: ['Software & App Development', 'IT Support & Maintenance', 'Data, Cloud & DevOps', 'Graphic & UI Design', 'Cybersecurity Services'] },
      { slug: 'logistics-transport-services', name: 'Logistics & Transport Services', icon: '🚚', description: 'Haulage and delivery, moving and relocation, vehicle hire and courier services.', children: ['Haulage & Freight', 'Moving & Relocation', 'Courier & Same-Day Delivery', 'Vehicle Hire & Chauffeur', 'Warehousing & Fulfilment'] },
    ],
  },
  {
    order: 230, slug: 'food-restaurants-catering', name: 'Food, Restaurants & Catering', icon: '🍲', featured: true,
    description: 'Restaurants and takeaway, catering, bakeries and desserts, local delicacies and meal plans.',
    subs: [
      { slug: 'restaurants-takeaway', name: 'Restaurants & Takeaway', icon: '🍛', description: 'Local restaurants, fast food, grills, bukkas and continental kitchens.', children: ['Local Restaurants & Bukka', 'Fast Food & Quick Service', 'Grills & Asun Spots', 'Continental & Fine Dining', 'Chinese & Asian Cuisine'] },
      { slug: 'catering-event-food', name: 'Catering & Event Food', icon: '🍱', description: 'Party, wedding and corporate catering, small chops and buffet service.', children: ['Party & Wedding Catering', 'Corporate Catering', 'Small Chops & Finger Foods', 'Buffet & Live Grill Stations', 'Event Staff & Setup'] },
      { slug: 'bakeries-desserts', name: 'Bakeries & Desserts', icon: '🎂', description: 'Cakes, pastries, pies, bread, ice cream and custom celebration cakes.', children: ['Cakes & Custom Cakes', 'Pastries & Pies', 'Bread & Doughnuts', 'Ice Cream & Frozen Desserts', 'Dessert Boxes'] },
      { slug: 'street-food-local-delicacies', name: 'Street Food & Local Delicacies', icon: '🌶️', description: 'Suya, akara, moi moi, pounded yam and soups and jollof rice dishes.', children: ['Suya, Asun & Kilishi', 'Akara, Moi Moi & Puff Puff', 'Swallow & Soups', 'Jollof & Rice Dishes', 'Local Snacks & Street Drinks'] },
      { slug: 'meal-plans-food-subscriptions', name: 'Meal Plans & Food Subscriptions', icon: '🥗', description: 'Weekly meal plans, office lunch subscriptions and diet and fitness meals.', children: ['Weekly Meal Plans', 'Office Lunch Subscriptions', 'Diet & Fitness Meals', 'Family Food Baskets'] },
    ],
  },
  {
    order: 240, slug: 'property-real-estate', name: 'Property & Real Estate', icon: '🏘️', featured: false,
    description: 'Residential property for sale and rent, commercial and industrial space, and property services.',
    subs: [
      { slug: 'residential-property-sale', name: 'Residential Property for Sale', icon: '🏠', description: 'Houses, apartments, duplexes, bungalows and residential land for sale.', children: ['Houses & Duplexes for Sale', 'Apartments & Flats for Sale', 'Bungalows & Terraces', 'Residential Land', 'Off-Plan & New Developments'] },
      { slug: 'property-rentals', name: 'Property Rentals', icon: '🔑', description: 'Apartments, self-contain and studios, serviced apartments and short-lets.', children: ['Apartments & Flats for Rent', 'Self-Contain & Studios', 'Short-Let & Serviced Apartments', 'Student Accommodation', 'Rent-to-Own Schemes'] },
      { slug: 'commercial-industrial-property', name: 'Commercial & Industrial Property', icon: '🏢', description: 'Shops, offices, warehouses, industrial land, plazas and malls.', children: ['Shops & Retail Space', 'Offices & Coworking', 'Warehouses & Industrial Land', 'Plazas & Malls', 'Event Venues & Halls'] },
      { slug: 'property-services-development', name: 'Property Services & Development', icon: '📐', description: 'Estate developers, agents, valuation and survey, and property management.', children: ['Estate Developers', 'Property Agents & Brokers', 'Valuation & Surveying', 'Property Management', 'Architecture & Construction'] },
    ],
  },
  {
    order: 250, slug: 'travel-tourism', name: 'Travel & Tourism', icon: '✈️', featured: false,
    description: 'Flights, hotels and bookings, tour packages, travel gear, and attraction and event tickets.',
    subs: [
      { slug: 'flights-hotels-bookings', name: 'Flights, Hotels & Bookings', icon: '🛫', description: 'Domestic and international flights, hotels, airport transfers and visa help.', children: ['Flight Tickets', 'Hotels & Resorts', 'Airport Transfers', 'Visa & Travel Documentation', 'Travel Insurance'] },
      { slug: 'tour-packages-vacations', name: 'Tour Packages & Vacations', icon: '🗺️', description: 'Domestic tours, international packages, honeymoons and group travel.', children: ['Domestic Tours', 'International Holiday Packages', 'Honeymoon Packages', 'Group & Corporate Retreats', 'Pilgrimage & Faith Tours'] },
      { slug: 'travel-gear-accessories', name: 'Travel Gear & Accessories', icon: '🧳', description: 'Travel adapters, neck pillows, toiletry bags and luggage accessories.', children: ['Travel Adapters & Converters', 'Neck Pillows & Comfort', 'Toiletry & organiser Bags', 'Luggage Accessories', 'Travel Security Items'] },
      { slug: 'attractions-event-tickets', name: 'Attractions & Event Tickets', icon: '🎡', description: 'Tourist attractions, concerts, festivals, theme parks and museums.', children: ['Tourist Attractions', 'Concerts & Festivals', 'Theme Parks & Leisure', 'Museums & Heritage Sites'] },
    ],
  },
  {
    order: 260, slug: 'baby-maternity-family', name: 'Baby, Maternity & Family', icon: '🤱', featured: false,
    description: 'Maternity wear, pregnancy and postnatal care, breastfeeding supplies, family health and milestone gifts.',
    subs: [
      { slug: 'maternity-wear', name: 'Maternity Wear', icon: '👗', description: 'Maternity dresses, jeans and leggings, nursing tops and sleepwear.', children: ['Maternity Dresses', 'Maternity Jeans & Leggings', 'Nursing Tops & Blouses', 'Maternity Sleepwear', 'Maternity Workwear'] },
      { slug: 'pregnancy-postnatal-care', name: 'Pregnancy & Postnatal Care', icon: '🤰', description: 'Prenatal vitamins, pregnancy tests, postpartum support and nursing care.', children: ['Prenatal Vitamins & Supplements', 'Pregnancy Tests & Monitors', 'Postpartum Support & Belts', 'Nursing Pads & Creams', 'Maternity Skincare'] },
      { slug: 'breastfeeding-feeding', name: 'Breastfeeding & Feeding', icon: '🍼', description: 'Breast pumps, nursing pillows, bottles, sterilisers and milk storage.', children: ['Breast Pumps & Accessories', 'Nursing Pillows', 'Bottles & Sterilisers', 'Milk Storage & Warmers', 'Feeding Bibs & Covers'] },
      { slug: 'family-health-safety', name: 'Family Health & Safety', icon: '🛡️', description: 'Baby monitors, child safety gear, family first aid and health plans.', children: ['Baby Monitors', 'Child Safety & Proofing', 'Family First Aid', 'Child Health Plans'] },
      { slug: 'family-milestones-gifts', name: 'Family Milestones & Gifts', icon: '🎀', description: 'Baby shower gifts, naming ceremony items, family photo sessions and keepsakes.', children: ['Baby Shower Gifts', 'Naming & Christening Items', 'Family Photo Sessions', 'Milestone Keepsakes & Albums'] },
    ],
  },
  {
    order: 270, slug: 'security-safety', name: 'Security & Safety', icon: '🛡️', featured: false,
    description: 'Surveillance systems, alarms and access control, personal protection, fire safety and manned security services.',
    subs: [
      { slug: 'surveillance-security-systems', name: 'Surveillance & Security Systems', icon: '📹', description: 'CCTV cameras, DVR and NVR kits, video doorbells and monitoring systems.', children: ['CCTV Cameras', 'DVR & NVR Kits', 'Video Doorbells', 'Monitoring & Recording', 'Camera Cables & Power'] },
      { slug: 'alarms-access-control', name: 'Alarms & Access Control', icon: '🚨', description: 'Intruder alarms, smart locks, motion sensors, intercoms and panic buttons.', children: ['Intruder Alarm Systems', 'Smart Locks & Keypads', 'Motion & Door Sensors', 'Intercoms & Access Cards', 'Panic Buttons & Sirens'] },
      { slug: 'personal-protection-defence', name: 'Personal Protection & Defence', icon: '🦺', description: 'Pepper spray, personal alarms, protective clothing and safety vests.', children: ['Pepper Spray & Repellents', 'Personal Alarms', 'Protective Clothing', 'Safety Vests & Body Armour', 'Self-Defence Tools'] },
      { slug: 'fire-safety-emergency', name: 'Fire Safety & Emergency', icon: '🧯', description: 'Fire extinguishers, smoke detectors, fire blankets and emergency kits.', children: ['Fire Extinguishers', 'Smoke & Gas Detectors', 'Fire Blankets & Hose Reels', 'Emergency & First Aid Kits', 'Emergency Lighting & Signs'] },
      { slug: 'security-services-personnel', name: 'Security Services & Personnel', icon: '👮', description: 'Manned guarding, private investigation, escort services and security consulting.', children: ['Guards & Manned Security', 'Private Investigators', 'Escort & Close Protection', 'Security Consulting & Audits', 'Event Security'] },
    ],
  },
  {
    order: 280, slug: 'gifts-parties-occasions', name: 'Gifts, Parties & Occasions', icon: '🎁', featured: true,
    description: 'Gifts for her and him, party supplies and décor, wedding and occasion items, hampers and festive goods.',
    subs: [
      { slug: 'gifts-for-her-him', name: 'Gifts for Her & Him', icon: '🎀', description: 'Gift hampers, personalised gifts, gift cards, flowers and bouquets.', children: ['Gift Hampers & Boxes', 'Personalised Gifts', 'Gift Cards & Vouchers', 'Flowers & Bouquets', 'Gifts for Him', 'Gifts for Her'] },
      { slug: 'party-supplies-decor', name: 'Party Supplies & Décor', icon: '🎈', description: 'Balloons, banners, tableware, backdrops, candles and cake toppers.', children: ['Balloons & Banners', 'Party Tableware & Linens', 'Backdrops & Photo Booths', 'Candles & Cake Toppers', 'Invitations & Souvenirs'] },
      { slug: 'weddings-occasions', name: 'Weddings & Occasions', icon: '💒', description: 'Traditional wedding items, bridal accessories, aso ebi fabrics and souvenirs.', children: ['Traditional Wedding Items', 'Bridal Accessories', 'Aso Ebi & Wedding Fabrics', 'Wedding Souvenirs & Favour Boxes', 'Engagement & Proposal Items'] },
      { slug: 'celebration-cakes-hampers', name: 'Celebration Cakes & Hampers', icon: '🍰', description: 'Birthday cakes, anniversary gifts, corporate hampers and celebration packages.', children: ['Birthday Cakes', 'Anniversary Gifts', 'Corporate & Festive Hampers', 'Chocolate & Sweet Boxes'] },
      { slug: 'festive-seasonal', name: 'Festive & Seasonal', icon: '🎄', description: 'Christmas décor and gifts, Eid and Ramadan items, New Year and Valentine\'s.', children: ['Christmas Décor & Gifts', 'Eid & Ramadan', 'New Year & Valentine\'s', 'Detty December & Events', 'Seasonal Hampers'] },
    ],
  },
  {
    order: 290, slug: 'energy-solar-electrical', name: 'Energy, Solar & Electrical', icon: '☀️', featured: false,
    description: 'Solar power systems, generators and power equipment, electrical wiring, energy-efficient lighting and renewable solutions.',
    subs: [
      { slug: 'solar-power-systems', name: 'Solar Power Systems', icon: '🔆', description: 'Solar panels, inverters, batteries, charge controllers and complete kits.', children: ['Solar Panels', 'Solar Inverters', 'Solar Batteries', 'Charge Controllers', 'Complete Solar Kits', 'Solar Installation Services'] },
      { slug: 'generators-power-equipment', name: 'Generators & Power Equipment', icon: '⚡', description: 'Petrol and diesel generators, portable power stations, stabilisers and UPS.', children: ['Petrol Generators', 'Diesel Generators', 'Portable Power Stations', 'Stabilisers & UPS', 'Generator Parts & Service'] },
      { slug: 'electrical-wiring-accessories', name: 'Electrical Wiring & Accessories', icon: '🔌', description: 'Cables and wires, switches and sockets, distribution boards and conduits.', children: ['Cables & Wires', 'Switches & Sockets', 'Distribution Boards & Breakers', 'Conduits & Trunking', 'Extension Boxes & Adapters'] },
      { slug: 'energy-efficient-lighting', name: 'Energy-Efficient Lighting', icon: '💡', description: 'LED bulbs, solar street lights, floodlights and rechargeable lamps.', children: ['LED Bulbs & Tubes', 'Solar Street Lights', 'Floodlights & Security Lights', 'Rechargeable Lamps & Lanterns'] },
      { slug: 'renewable-energy-solutions', name: 'Renewable Energy Solutions', icon: '🌍', description: 'Wind turbines, biogas systems, solar water heaters and energy audits.', children: ['Wind Turbines', 'Biogas & Biomass Systems', 'Solar Water Heaters', 'Energy Audits & Consultancy'] },
    ],
  },
  {
    order: 300, slug: 'religious-spiritual', name: 'Religious & Spiritual Products', icon: '🕌', featured: false,
    description: 'Christian and Islamic products, traditional spiritual items, worship media and religious occasion gifts.',
    subs: [
      { slug: 'christian-products', name: 'Christian Products', icon: '✝️', description: 'Bibles, devotionals, rosaries, church furnishings and Christian apparel.', children: ['Bibles & Study Bibles', 'Devotionals & Prayer Books', 'Rosaries & Beads', 'Church Furnishings & Altar Items', 'Christian Apparel & Choir Wear'] },
      { slug: 'islamic-products', name: 'Islamic Products', icon: '☪️', description: 'Qur\'an and Islamic books, prayer mats, tasbih, hijabs and perfume oils.', children: ['Qur\'an & Islamic Books', 'Prayer Mats & Rugs', 'Tasbih & Prayer Beads', 'Hijab & Modest Wear', 'Attar & Perfume Oils'] },
      { slug: 'traditional-spiritual-items', name: 'Traditional & Spiritual Items', icon: '🪔', description: 'Traditional beads and charms, incense and aromatics, and ritual supplies.', children: ['Traditional Beads & Charms', 'Incense & Aromatics', 'Ritual & Ceremonial Supplies', 'Traditional Artefacts'] },
      { slug: 'worship-music-media-decor', name: 'Worship Music, Media & Décor', icon: '🎼', description: 'Worship music and films, faith wall décor, frames and inspirational books.', children: ['Worship Music & Films', 'Faith Wall Décor & Frames', 'Inspirational Books & Journals', 'Worship Instruments'] },
      { slug: 'religious-occasions-gifts', name: 'Religious Occasions & Gifts', icon: '🎁', description: 'Pilgrimage supplies, ceremonial gifts, religious hampers and souvenirs.', children: ['Pilgrimage Supplies', 'Ceremonial & Dedication Gifts', 'Religious Hampers', 'Faith-Based Souvenirs'] },
    ],
  },
  {
    order: 310, slug: 'additional-marketplace', name: 'Additional Marketplace Departments', icon: '🏬', featured: false,
    description: 'Wholesale and bulk trade, second-hand and refurbished goods, rentals and hire, marine and fishing, aviation and drones, and specialist niche markets.',
    subs: [
      { slug: 'wholesale-bulk-trade', name: 'Wholesale & Bulk Trade', icon: '📦', description: 'Wholesale groceries, bulk textiles, container loads and trade lots for resellers.', children: ['Wholesale Groceries', 'Bulk Textiles & Apparel', 'Container Loads & Imports', 'Trade Lots & Liquidation', 'Distributor & Reseller Programmes'] },
      { slug: 'second-hand-refurbished', name: 'Second-Hand & Refurbished', icon: '♻️', description: 'Used electronics, pre-owned fashion, refurbished appliances and thrift (okrika).', children: ['Used & Refurbished Electronics', 'Pre-Owned Fashion', 'Refurbished Appliances', 'Used Furniture', 'Thrift & Okrika Bales'] },
      { slug: 'rentals-hire', name: 'Rentals & Hire', icon: '🔁', description: 'Event equipment, vehicle, tool and machinery hire, and furniture rentals.', children: ['Event Equipment Hire', 'Vehicle Hire & Leasing', 'Tool & Machinery Hire', 'Furniture & Appliance Rentals', 'Costume & Attire Rentals'] },
      { slug: 'marine-fishing-boating', name: 'Marine, Fishing & Boating', icon: '🎣', description: 'Fishing gear, boats and canoes, marine engines, nets and safety at sea.', children: ['Fishing Rods & Gear', 'Boats & Canoes', 'Marine Engines & Parts', 'Nets, Traps & Lines', 'Marine Safety & Navigation'] },
      { slug: 'aviation-drone-equipment', name: 'Aviation & Drone Equipment', icon: '🛩️', description: 'Drones and UAVs, drone accessories, aviation parts and flight training.', children: ['Drones & UAVs', 'Drone Accessories & Batteries', 'Aviation Parts & Tools', 'Flight Training & Simulators'] },
      { slug: 'specialist-niche-markets', name: 'Specialist & Niche Markets', icon: '🏷️', description: 'Auctions and rare items, custom and handmade orders, and specialist dealer markets.', children: ['Auctions & Rare Items', 'Custom & Made-to-Order', 'Handmade & Artisan Market', 'Specialist Dealer Networks', 'Import & Sourcing Requests'] },
    ],
  },
];

/**
 * Slugs already present in production databases from the original five-category
 * demo seed. The seeder adopts these rows (same `id`, so every product and
 * vendor link survives) instead of inserting a look-alike duplicate.
 */
export const LEGACY_CATEGORY_SLUG_ALIASES: Readonly<Record<string, string>> = {
  'food-drinks': 'grocery-food',
  // Created by scripts/seed-professional-services.ts as a second "services"
  // root. Adopting it keeps one Services department instead of two look-alikes
  // in the mega-menu; its own children (services-repairs, services-home, …)
  // stay attached and service listings keep their category link.
  'professional-services': 'services-professional',
};

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_SLUG_LENGTH = 80;

export function isValidCategorySlug(slug: string): boolean {
  return slug.length > 0 && slug.length <= MAX_SLUG_LENGTH && SLUG_PATTERN.test(slug);
}

function uniqueSlug(candidate: string, taken: Set<string>): string {
  const base = candidate.slice(0, MAX_SLUG_LENGTH).replace(/-+$/, '');
  if (!taken.has(base)) {
    taken.add(base);
    return base;
  }
  for (let suffix = 2; suffix < 100; suffix += 1) {
    const attempt = `${base}-${suffix}`.slice(0, MAX_SLUG_LENGTH);
    if (!taken.has(attempt)) {
      taken.add(attempt);
      return attempt;
    }
  }
  /* c8 ignore next 3 — unreachable for a hand-authored catalogue */
  throw new Error(`Unable to derive a unique category slug for "${candidate}"`);
}

function departmentImageAlt(name: string): string {
  return `${name} products and services listed by verified vendors on the WMPC marketplace`;
}

function subcategoryImageAlt(subName: string, departmentName: string): string {
  return `${subName} from the ${departmentName} department on WMPC`;
}

let builtCatalogue: CategoryCatalogue | null = null;

/**
 * Expands the authored taxonomy into the full node set: declares every slug,
 * derives child slugs deterministically (bare name first, then parent-qualified
 * when the bare slug is already used elsewhere in the catalogue), attaches the
 * artwork path each node must resolve to, and writes default SEO copy.
 */
export function buildCategoryCatalogue(): CategoryCatalogue {
  if (builtCatalogue) return builtCatalogue;

  const departments: CatalogueDepartment[] = [];
  const nodes: FlatCatalogueNode[] = [];
  const takenSlugs = new Set<string>();
  let subcategoryCount = 0;
  let childCount = 0;

  for (const raw of RAW_CATALOGUE) {
    const departmentSlug = uniqueSlug(raw.slug, takenSlugs);
    if (departmentSlug !== raw.slug) {
      throw new Error(`Department slug "${raw.slug}" collides with an existing catalogue slug`);
    }
    if (!isValidCategorySlug(departmentSlug)) {
      throw new Error(`Department slug "${departmentSlug}" is not a valid category slug`);
    }

    const subcategories: CatalogueSubcategory[] = [];

    raw.subs.forEach((rawSub, subIndex) => {
      const subSlug = uniqueSlug(rawSub.slug, takenSlugs);
      if (subSlug !== rawSub.slug) {
        throw new Error(`Subcategory slug "${rawSub.slug}" (in ${raw.slug}) collides with an existing catalogue slug`);
      }
      if (!isValidCategorySlug(subSlug)) {
        throw new Error(`Subcategory slug "${subSlug}" is not a valid category slug`);
      }

      const children: CatalogueChildCategory[] = (rawSub.children ?? []).map((childName, childIndex) => {
        const bare = slugifyCategoryName(childName);
        if (!bare) throw new Error(`Child category "${childName}" (in ${rawSub.slug}) does not produce a slug`);
        const candidates = [bare, `${departmentSlug}-${bare}`, `${subSlug}-${bare}`];
        const childSlug = uniqueSlug(
          candidates.find(candidate => isValidCategorySlug(candidate) && !takenSlugs.has(candidate)) ?? bare,
          takenSlugs,
        );
        childCount += 1;
        nodes.push({
          level: 3,
          name: childName,
          slug: childSlug,
          description: null,
          icon: null,
          image: null,
          imageAlt: null,
          banner: null,
          bannerAlt: null,
          seoTitle: null,
          seoDescription: null,
          order: (childIndex + 1) * 10,
          featured: false,
          parentSlug: subSlug,
          departmentSlug,
          landingPath: categoryLandingPath(childSlug),
        });
        return { name: childName, slug: childSlug, image: null };
      });

      subcategoryCount += 1;
      const description = rawSub.description;
      const seoTitle = subcategorySeoTitle(rawSub.name, raw.name);
      const seoDescription = subcategorySeoDescription(description, rawSub.name, raw.name);
      const image = categoryCardImage(departmentSlug, subSlug);

      nodes.push({
        level: 2,
        name: rawSub.name,
        slug: subSlug,
        description,
        icon: rawSub.icon,
        image,
        imageAlt: subcategoryImageAlt(rawSub.name, raw.name),
        banner: null,
        bannerAlt: null,
        seoTitle,
        seoDescription,
        order: (subIndex + 1) * 10,
        featured: false,
        parentSlug: departmentSlug,
        departmentSlug,
        landingPath: categoryLandingPath(subSlug),
      });

      subcategories.push({
        name: rawSub.name,
        slug: subSlug,
        description,
        icon: rawSub.icon,
        image,
        imageAlt: subcategoryImageAlt(rawSub.name, raw.name),
        seoTitle,
        seoDescription,
        departmentSlug,
        children,
      });
    });

    const departmentImage = categoryCardImage(departmentSlug, 'department');
    const departmentBanner = categoryBannerImage(departmentSlug);
    const departmentBannerAlt = `${raw.name} department banner — ${raw.description}`;
    const seoTitle = departmentSeoTitle(raw.name);
    const seoDescription = departmentSeoDescription(raw.description);

    nodes.push({
      level: 1,
      name: raw.name,
      slug: departmentSlug,
      description: raw.description,
      icon: raw.icon,
      image: departmentImage,
      imageAlt: departmentImageAlt(raw.name),
      banner: departmentBanner,
      bannerAlt: departmentBannerAlt,
      seoTitle,
      seoDescription,
      order: raw.order,
      featured: raw.featured === true,
      parentSlug: null,
      departmentSlug,
      landingPath: categoryLandingPath(departmentSlug),
    });

    departments.push({
      name: raw.name,
      slug: departmentSlug,
      description: raw.description,
      icon: raw.icon,
      order: raw.order,
      featured: raw.featured === true,
      image: departmentImage,
      imageAlt: departmentImageAlt(raw.name),
      banner: departmentBanner,
      bannerAlt: `${raw.name} department banner — ${raw.description}`,
      seoTitle,
      seoDescription,
      landingPath: categoryLandingPath(departmentSlug),
      subcategories,
    });
  }

  // Parents must precede children so a consumer can insert in one pass.
  nodes.sort((a, b) => {
    if (a.level !== b.level) return a.level - b.level;
    if (a.departmentSlug !== b.departmentSlug) {
      const departmentOrder = new Map(departments.map(department => [department.slug, department.order]));
      return (departmentOrder.get(a.departmentSlug) ?? 0) - (departmentOrder.get(b.departmentSlug) ?? 0);
    }
    return a.order - b.order;
  });

  builtCatalogue = {
    departments,
    nodes,
    counts: {
      departments: departments.length,
      subcategories: subcategoryCount,
      children: childCount,
      total: departments.length + subcategoryCount + childCount,
    },
  };
  return builtCatalogue;
}

/** Memoised catalogue — the taxonomy is immutable reference data. */
export const CATEGORY_CATALOGUE: CategoryCatalogue = buildCategoryCatalogue();

export const DEPARTMENT_SLUGS: readonly string[] = CATEGORY_CATALOGUE.departments.map(department => department.slug);

const nodesBySlug = new Map(CATEGORY_CATALOGUE.nodes.map(node => [node.slug, node]));

export function findCatalogueNode(slug: string): FlatCatalogueNode | undefined {
  return nodesBySlug.get(slug);
}

/** Canonical slug for a legacy row so the seeder adopts it instead of duplicating it. */
export function resolveCatalogueSlug(slug: string): string | null {
  const direct = nodesBySlug.get(slug);
  if (direct) return direct.slug;
  const alias = LEGACY_CATEGORY_SLUG_ALIASES[slug];
  return alias && nodesBySlug.has(alias) ? alias : null;
}

export interface CatalogueArtworkTarget {
  slug: string;
  /** Absolute path inside the repository for the optimised artwork. */
  filePath: string;
  /** Public URL served by the web app. */
  url: string;
  kind: 'card' | 'banner';
  width: number;
  height: number;
  alt: string;
  departmentSlug: string;
  name: string;
}

export const CATEGORY_CARD_DIMENSIONS = { width: 800, height: 600 } as const;
export const CATEGORY_BANNER_DIMENSIONS = { width: 1440, height: 540 } as const;

/**
 * Every artwork file the catalogue requires. The image pipeline builds these;
 * `scripts/verify-category-catalogue.mts` fails the release if one is missing,
 * mis-sized or not a WebP, so a category can never render a broken image.
 */
export function catalogueArtworkTargets(repositoryRoot: string): CatalogueArtworkTarget[] {
  const targets: CatalogueArtworkTarget[] = [];
  for (const department of CATEGORY_CATALOGUE.departments) {
    const relativeBase = `frontend/public${CATEGORY_IMAGE_ROOT}/${department.slug}`;
    targets.push({
      slug: department.slug,
      filePath: `${repositoryRoot}/${relativeBase}/department.webp`,
      url: department.image,
      kind: 'card',
      ...CATEGORY_CARD_DIMENSIONS,
      alt: department.imageAlt,
      departmentSlug: department.slug,
      name: department.name,
    });
    targets.push({
      slug: `${department.slug}#banner`,
      filePath: `${repositoryRoot}/${relativeBase}/banner.webp`,
      url: department.banner,
      kind: 'banner',
      ...CATEGORY_BANNER_DIMENSIONS,
      alt: department.bannerAlt,
      departmentSlug: department.slug,
      name: department.name,
    });
    for (const subcategory of department.subcategories) {
      targets.push({
        slug: subcategory.slug,
        filePath: `${repositoryRoot}/${relativeBase}/${subcategory.slug}.webp`,
        url: subcategory.image,
        kind: 'card',
        ...CATEGORY_CARD_DIMENSIONS,
        alt: subcategory.imageAlt,
        departmentSlug: department.slug,
        name: subcategory.name,
      });
    }
  }
  return targets;
}
