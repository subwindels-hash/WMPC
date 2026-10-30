import type { ReactNode, SVGProps } from 'react';

/**
 * Category icons — one recognisable vector glyph per marketplace department.
 *
 * Drawn in the same idiom as `MarketplaceIcon` (24×24 viewBox, `fill="none"`,
 * `stroke="currentColor"`, 1.8 stroke, round caps/joins) so every icon shares
 * weight, optical size and alignment, and inherits its colour from the rail it
 * sits in. These are transparent inline SVGs: no PNG/JPG, no circular or tinted
 * container behind them, no photography.
 *
 * Resolution order (`resolveCategoryIcon`):
 *   1. exact catalogue slug — all 31 departments are mapped explicitly;
 *   2. keyword rules over the name — so the ~900 subcategories and child
 *      categories get a subject-accurate icon ("Solar Panels" → sun,
 *      "Gaming Consoles" → gamepad) instead of a generic one;
 *   3. the department's icon — a child inherits its parent department glyph;
 *   4. `storefront` — the neutral marketplace fallback.
 *
 * Icons are chosen by subject, never reused across unrelated departments.
 */

export type CategoryIconName =
  | 'monitor' | 'smartphone' | 'laptop' | 'tv' | 'camera' | 'headphones' | 'gamepad' | 'printer' | 'wifi'
  | 'watch' | 'gem' | 'shirt' | 'dress' | 'shoe' | 'bag' | 'suitcase' | 'lipstick' | 'sparkle'
  | 'house' | 'sofa' | 'bed' | 'building' | 'key'
  | 'utensils' | 'chef' | 'basket' | 'cart' | 'fridge' | 'washer' | 'snowflake' | 'coffee' | 'bread'
  | 'baby' | 'stroller' | 'toy'
  | 'dumbbell' | 'ball' | 'tent' | 'bike'
  | 'pulse' | 'pill' | 'medical'
  | 'car' | 'truck' | 'wrench'
  | 'book' | 'pen' | 'graduation'
  | 'palette' | 'brush'
  | 'factory' | 'flask'
  | 'sprout' | 'flower' | 'paw' | 'fish'
  | 'music' | 'film' | 'ticket'
  | 'plane' | 'map'
  | 'briefcase' | 'code' | 'download' | 'cloud'
  | 'shield' | 'lock'
  | 'gift' | 'balloon'
  | 'bolt' | 'sun' | 'battery' | 'plug'
  | 'candle' | 'storefront' | 'box' | 'refresh' | 'anchor' | 'grid' | 'compass';

const ICONS: Record<CategoryIconName, ReactNode> = {
  monitor: <><rect x="2.6" y="4" width="18.8" height="12.4" rx="2" /><path d="M9 20.4h6M12 16.4v4" /></>,
  smartphone: <><rect x="7" y="2.6" width="10" height="18.8" rx="2.6" /><path d="M10.8 18.3h2.4" /></>,
  laptop: <><rect x="4.2" y="5" width="15.6" height="10.4" rx="1.6" /><path d="M2.2 18.6h19.6" /></>,
  tv: <><rect x="2.6" y="6.6" width="18.8" height="11.8" rx="2" /><path d="m8.2 2.8 3.8 3.8 3.8-3.8M8.6 21.2h6.8" /></>,
  camera: <><path d="M5 7.2h3l1.5-2h5l1.5 2h3a2 2 0 0 1 2 2v7.6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9.2a2 2 0 0 1 2-2Z" /><circle cx="12" cy="13" r="3.4" /></>,
  headphones: <><path d="M4.2 14.2v-2.4a7.8 7.8 0 0 1 15.6 0v2.4" /><path d="M4.2 13.6h1.4a1 1 0 0 1 1 1v4.4a1 1 0 0 1-1 1H5.2a2 2 0 0 1-2-2v-2.4a1 1 0 0 1 1-1ZM19.8 13.6h-1.4a1 1 0 0 0-1 1v4.4a1 1 0 0 0 1 1h.4a2 2 0 0 0 2-2v-2.4a1 1 0 0 0-1-1Z" /></>,
  gamepad: <><rect x="2.6" y="7.6" width="18.8" height="9.8" rx="4.9" /><path d="M6.9 11.2v2.6M5.6 12.5h2.6" /><circle cx="15.9" cy="11.8" r=".9" /><circle cx="18" cy="13.9" r=".9" /></>,
  printer: <><path d="M7 8.6V3.6h10v5" /><rect x="3.6" y="8.6" width="16.8" height="6.8" rx="2" /><path d="M7 15.4h10v5H7z" /></>,
  wifi: <><path d="M2.9 8.9a14.4 14.4 0 0 1 18.2 0M6 12.4a9.7 9.7 0 0 1 12 0M9.1 15.9a5 5 0 0 1 5.8 0" /><circle cx="12" cy="19.2" r=".9" /></>,
  watch: <><circle cx="12" cy="12" r="5.4" /><path d="M9.2 2.9h5.6l-.7 3.8H9.9l-.7-3.8ZM9.2 21.1h5.6l-.7-3.8H9.9l-.7 3.8ZM12 9.7V12l1.9 1.3" /></>,
  gem: <><path d="M6.3 3.6h11.4l3.1 4.9-8.8 11.9-8.8-11.9 3.1-4.9Z" /><path d="M3.2 8.5h17.6M9.5 8.5 12 20.4l2.5-11.9M6.3 3.6l3.2 4.9M17.7 3.6l-3.2 4.9" /></>,
  shirt: <><path d="M8.7 3.3 4.1 5.8l1.9 4 2.2-1v11.9h7.6V8.8l2.2 1 1.9-4-4.6-2.5a3.5 3.5 0 0 1-6.6 0Z" /></>,
  dress: <><path d="M9.3 3.2h5.4l-.9 3.5 2.9 13.9H7.3l2.9-13.9-.9-3.5Z" /><path d="M9.3 3.2a2.7 2.7 0 0 0 5.4 0" /></>,
  shoe: <><path d="M2.7 17.3v-5.4l4 .6 2.9 2 4.6 1c2.9.7 5.2 1.5 7.1 3v1.5a1 1 0 0 1-1 1H3.7a1 1 0 0 1-1-1v-2.7Z" /><path d="m6.7 12.5 2.3 2.3M11.1 14.1l2 2" /></>,
  bag: <><path d="M4.7 7.7h14.6l1 12.7H3.7l1-12.7Z" /><path d="M8.7 10.5V6.9a3.3 3.3 0 0 1 6.6 0v3.6" /></>,
  suitcase: <><rect x="2.7" y="7.5" width="18.6" height="13" rx="2" /><path d="M9.1 7.5V5.1a1.6 1.6 0 0 1 1.6-1.6h2.6a1.6 1.6 0 0 1 1.6 1.6v2.4M9.1 11v6M14.9 11v6" /></>,
  lipstick: <><path d="M9.3 11.7V7.5a2.7 2.7 0 0 1 5.4 0v4.2" /><rect x="7.5" y="11.7" width="9" height="8.8" rx="1.6" /><path d="M7.5 15.5h9" /></>,
  sparkle: <><path d="M9.4 3.2 11 8l4.8 1.6L11 11.2 9.4 16 7.8 11.2 3 9.6 7.8 8l1.6-4.8Z" /><path d="m17.6 14.2.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2Z" /></>,
  house: <><path d="m3.2 11.2 8.8-7.8 8.8 7.8" /><path d="M5.6 10.2v10.4h12.8V10.2M10 20.6v-6.2h4v6.2" /></>,
  sofa: <><path d="M4.2 11.2V7.8a2.6 2.6 0 0 1 2.6-2.6h10.4a2.6 2.6 0 0 1 2.6 2.6v3.4" /><path d="M2.8 13.2a2 2 0 0 1 3.9-.4v1.9h10.6v-1.9a2 2 0 0 1 3.9.4v5.2H2.8v-5.2Z" /></>,
  bed: <><path d="M2.8 19.4v-9.6M2.8 14.2h18.4v5.2M21.2 19.4v-4a3 3 0 0 0-3-3h-8v2.8" /><circle cx="6.8" cy="11.8" r="1.8" /></>,
  building: <><rect x="4.2" y="2.8" width="15.6" height="18.4" rx="1.6" /><path d="M8 6.8h1.8M14.2 6.8H16M8 10.8h1.8M14.2 10.8H16M8 14.8h1.8M14.2 14.8H16M10.2 21.2v-3.4h3.6v3.4" /></>,
  key: <><circle cx="7.6" cy="15.6" r="3.6" /><path d="m10.2 13 8-8 2.8 2.8-2 2-1.8-1.8-1.9 1.9 1.8 1.8-2.4 2.4" /></>,
  utensils: <><path d="M6.2 2.8v7.4a2.6 2.6 0 0 0 5.2 0V2.8M8.8 12.8v8.4" /><path d="M17.4 2.8c-1.4 2-2.1 3.9-2.1 5.9s.7 3 2.1 3 2.1-1 2.1-3-.7-3.9-2.1-5.9ZM17.4 11.7v9.5" /></>,
  chef: <><path d="M6.6 13.2a4.4 4.4 0 1 1 1.6-8.5A4.5 4.5 0 0 1 12 3.4a4.5 4.5 0 0 1 3.8 1.3 4.4 4.4 0 1 1 1.6 8.5h-10.8Z" /><path d="M6.6 16.4h10.8v4.2H6.6z" /></>,
  basket: <><path d="M2.7 9.6h18.6l-1.8 9.1a2 2 0 0 1-2 1.7H6.5a2 2 0 0 1-2-1.7L2.7 9.6Z" /><path d="m7.2 9.6 3-6.1M16.8 9.6l-3-6.1M9.6 13v3.6M14.4 13v3.6" /></>,
  cart: <><path d="M3.2 4.2h2l2.2 10.1a2 2 0 0 0 2 1.6h7.6a2 2 0 0 0 2-1.6L20.2 8.2H6.2" /><circle cx="10.2" cy="20" r="1" /><circle cx="18" cy="20" r="1" /></>,
  fridge: <><rect x="5.6" y="2.7" width="12.8" height="18.6" rx="2" /><path d="M5.6 10.2h12.8M8.6 6.2v2.2M8.6 13.2v2.8" /></>,
  washer: <><rect x="4.2" y="2.7" width="15.6" height="18.6" rx="2" /><circle cx="12" cy="14.2" r="4.4" /><path d="M7.6 6.2h1.8M16.4 6.2h.01" /></>,
  snowflake: <><path d="M12 2.7v18.6M4 7.2l16 9.6M20 7.2 4 16.8" /><path d="m12 6.6-2.3-1.9M12 6.6l2.3-1.9M12 17.4l-2.3 1.9M12 17.4l2.3 1.9" /></>,
  coffee: <><path d="M4.2 8.6h13v5.2a5.2 5.2 0 0 1-5.2 5.2H9.4a5.2 5.2 0 0 1-5.2-5.2V8.6Z" /><path d="M17.2 9.8h1.4a2.6 2.6 0 0 1 0 5.2h-1.4M7 3v2.6M11 3v2.6M15 3v2.6" /></>,
  bread: <><path d="M4.2 9.4a3.4 3.4 0 0 1 3.4-3.4h8.8a3.4 3.4 0 0 1 0 6.8v7.4H7.6v-7.4a3.4 3.4 0 0 1-3.4-3.4Z" /><path d="M11 6v3M15 6v3" /></>,
  baby: <><circle cx="12" cy="8" r="4.6" /><path d="M10.2 7.4h.01M13.8 7.4h.01M10.6 10.2a2.4 2.4 0 0 0 2.8 0" /><path d="M5 21.2c0-4 3.1-6.4 7-6.4s7 2.4 7 6.4" /></>,
  stroller: <><path d="M3.6 4.6h2.2l2.6 9.1h9.9" /><path d="M8.4 13.7A9.1 9.1 0 0 0 20.4 12H8.4" /><circle cx="9.6" cy="19.4" r="1.7" /><circle cx="17.4" cy="19.4" r="1.7" /></>,
  toy: <><circle cx="12" cy="13.4" r="6" /><circle cx="7.2" cy="7.2" r="2.4" /><circle cx="16.8" cy="7.2" r="2.4" /><path d="M10.2 12.4h.01M13.8 12.4h.01M10.6 15.8a2.2 2.2 0 0 0 2.8 0" /></>,
  dumbbell: <><path d="M2.8 9.6v4.8M5.8 7.4v9.2M18.2 7.4v9.2M21.2 9.6v4.8M5.8 12h12.4" /></>,
  ball: <><circle cx="12" cy="12" r="9.2" /><path d="m12 7.2 4 2.9-1.5 4.7h-5L8 10.1l4-2.9ZM12 2.8v4.4M4.4 9.6 8 10.1M19.6 9.6 16 10.1M7.2 20l2.3-5.2M16.8 20l-2.3-5.2" /></>,
  tent: <><path d="M12 3.4 2.8 20.6h18.4L12 3.4Z" /><path d="M12 9.8 7.6 20.6h8.8L12 9.8Z" /></>,
  bike: <><circle cx="5.6" cy="16.6" r="3.6" /><circle cx="18.4" cy="16.6" r="3.6" /><path d="m5.6 16.6 4.4-7.4h4.2l4.2 7.4M8.8 9.2h5.4M11.4 6.2h3" /></>,
  pulse: <><path d="M2.8 12.6h4l2-5.2 3.4 10 3-7 1.6 2.2h4.4" /></>,
  pill: <><rect x="3.2" y="9" width="17.6" height="6" rx="3" transform="rotate(-45 12 12)" /><path d="m9.2 9.2 5.6 5.6" /></>,
  medical: <><rect x="3.2" y="6.2" width="17.6" height="13.6" rx="2.4" /><path d="M12 10v6M9 13h6M8.4 6.2V4.4a1.2 1.2 0 0 1 1.2-1.2h4.8a1.2 1.2 0 0 1 1.2 1.2v1.8" /></>,
  car: <><path d="M4.6 16.4v-3l1.8-4.1a2 2 0 0 1 1.8-1.2h7.6a2 2 0 0 1 1.8 1.2l1.8 4.1v3" /><path d="M3.2 13.4h17.6M4.6 16.4h14.8" /><circle cx="7.6" cy="17.6" r="1.8" /><circle cx="16.4" cy="17.6" r="1.8" /></>,
  truck: <><path d="M3.2 6.2h10.8v10.8H3.2zM14 10.2h3.8l3 3v3.8H14z" /><circle cx="7" cy="18.8" r="1.8" /><circle cx="17.6" cy="18.8" r="1.8" /></>,
  wrench: <><path d="M15.2 3.4a5 5 0 0 0-6.1 6.4L3.4 15.5a2.1 2.1 0 0 0 3 3l5.7-5.7a5 5 0 0 0 6.4-6.1l-2.8 2.8-2.6-.6-.6-2.6 2.7-2.9Z" /></>,
  book: <><path d="M12 6.6C10.1 4.7 7.2 4 3.8 4.2v13.9c3.4-.2 6.3.5 8.2 2.4 1.9-1.9 4.8-2.6 8.2-2.4V4.2c-3.4-.2-6.3.5-8.2 2.4Z" /><path d="M12 6.6v13.9" /></>,
  pen: <><path d="M16.4 3.6 20.4 7.6 8.2 19.8H4.2v-4L16.4 3.6Z" /><path d="m14 6 4 4" /></>,
  graduation: <><path d="m2.8 8.8 9.2-4 9.2 4-9.2 4-9.2-4Z" /><path d="M6.8 10.8v4.6c0 1.6 2.3 2.9 5.2 2.9s5.2-1.3 5.2-2.9v-4.6M21.2 9v5" /></>,
  palette: <><path d="M12 21.2a9.2 9.2 0 1 1 9.2-9.2c0 1.9-1.6 2.9-3.4 2.9h-1.9a2 2 0 0 0-1.5 3.3c.6.7.2 3-2.4 3Z" /><circle cx="7.6" cy="11.4" r="1.1" /><circle cx="10.2" cy="7.4" r="1.1" /><circle cx="14.6" cy="7.8" r="1.1" /></>,
  brush: <><path d="m14.6 3.4 6 6-3.2 3.2-6-6 3.2-3.2Z" /><path d="M11.4 6.6 4.2 13.8a3.4 3.4 0 0 0 4.8 4.8l7.4-7.2" /></>,
  factory: <><path d="M2.8 21.2v-9.4l5 3v-3l5 3v-3l5 3v6.4H2.8Z" /><path d="M17.8 11.8V3.4h3v8.8" /><path d="M6.2 17.8h1.8M11 17.8h1.8" /></>,
  flask: <><path d="M9.4 2.8h5.2M10.4 2.8v6.1l-5.6 9.7a2 2 0 0 0 1.7 3h11a2 2 0 0 0 1.7-3l-5.6-9.7V2.8" /><path d="M7.4 15.6h9.2" /></>,
  sprout: <><path d="M12 21.2v-7.4" /><path d="M12 13.8c0-4.4-3-6.9-7.4-6.9 0 4.4 3 6.9 7.4 6.9ZM12 13.8c0-3.9 2.8-6.4 7.4-6.4 0 4.2-3 6.4-7.4 6.4Z" /></>,
  flower: <><circle cx="12" cy="8.6" r="2.4" /><path d="M12 6.2c0-2.3-1.4-3.8-2.9-2.9s-.4 3.7 2.9 2.9ZM12 6.2c0-2.3 1.4-3.8 2.9-2.9s.4 3.7-2.9 2.9ZM9.6 10.4c-2.3 0-3.8 1.4-2.9 2.9s3.7.4 2.9-2.9ZM14.4 10.4c2.3 0 3.8 1.4 2.9 2.9s-3.7.4-2.9-2.9Z" /><path d="M12 12v9.2" /></>,
  paw: <><ellipse cx="6.6" cy="10.4" rx="1.9" ry="2.5" /><ellipse cx="10.4" cy="7.2" rx="1.9" ry="2.6" /><ellipse cx="14.6" cy="7.4" rx="1.9" ry="2.5" /><ellipse cx="18" cy="11" rx="1.8" ry="2.3" /><path d="M12.4 12.4c2.9 0 5.4 2.1 5.4 4.4 0 1.8-1.5 2.9-3.4 2.9-1.2 0-1.6-.4-2-.4s-.8.4-2 .4c-1.9 0-3.4-1.1-3.4-2.9 0-2.3 2.5-4.4 5.4-4.4Z" /></>,
  fish: <><path d="M2.8 12c3-4.2 6.6-6.2 10.4-6.2 4.2 0 7 2.6 8 6.2-1 3.6-3.8 6.2-8 6.2-3.8 0-7.4-2-10.4-6.2Z" /><path d="m2.8 12 3.4-3M2.8 12l3.4 3M16.8 10.4h.01" /></>,
  music: <><path d="M9 18.2V5.6l11-2v12.6" /><circle cx="6.4" cy="18.2" r="2.6" /><circle cx="17.4" cy="16.2" r="2.6" /></>,
  film: <><rect x="2.8" y="4.2" width="18.4" height="15.6" rx="2" /><path d="M7.2 4.2v15.6M16.8 4.2v15.6M2.8 12h18.4M2.8 8.1h4.4M2.8 15.9h4.4M16.8 8.1h4.4M16.8 15.9h4.4" /></>,
  ticket: <><path d="M3.2 8.6V6.8a1 1 0 0 1 1-1h15.6a1 1 0 0 1 1 1v1.8a2.6 2.6 0 0 0 0 5.2v3.4a1 1 0 0 1-1 1H4.2a1 1 0 0 1-1-1v-3.4a2.6 2.6 0 0 0 0-5.2Z" /><path d="M13.4 5.8v12.4" /></>,
  plane: <><path d="M21.2 3.2 2.8 10.4l7 2.6 2.6 7 8.8-16.8Z" /><path d="m9.8 13 3.8-3.8" /></>,
  map: <><path d="m9 4.6 6 2 5.4-2v13.2L15 19.8l-6-2-5.4 2V6.6L9 4.6Z" /><path d="M9 4.6v13.2M15 6.6v13.2" /></>,
  briefcase: <><rect x="2.8" y="7.2" width="18.4" height="12.8" rx="2" /><path d="M8.8 7.2V5.6a1.6 1.6 0 0 1 1.6-1.6h3.2a1.6 1.6 0 0 1 1.6 1.6v1.6M2.8 12.4h18.4" /></>,
  code: <><path d="m8.4 8.2-4.6 3.8 4.6 3.8M15.6 8.2l4.6 3.8-4.6 3.8M13.6 5.4l-3.2 13.2" /></>,
  download: <><path d="M12 3.4v11.2M7.8 10.6 12 14.8l4.2-4.2" /><path d="M4 16.6v2.6a1.8 1.8 0 0 0 1.8 1.8h12.4a1.8 1.8 0 0 0 1.8-1.8v-2.6" /></>,
  cloud: <><path d="M7 19.2a4.4 4.4 0 0 1-.5-8.8 5.6 5.6 0 0 1 10.8-1.2A4.2 4.2 0 0 1 17.6 19.2H7Z" /></>,
  shield: <><path d="M12 2.8 4.4 5.6v5.6c0 4.7 2.9 7.6 7.6 10 4.7-2.4 7.6-5.3 7.6-10V5.6L12 2.8Z" /><path d="m9 12 2.2 2.2L15.4 9.6" /></>,
  lock: <><rect x="4.6" y="10.2" width="14.8" height="10.8" rx="2" /><path d="M8.2 10.2V7.4a3.8 3.8 0 0 1 7.6 0v2.8M12 14.4v2.6" /></>,
  gift: <><rect x="2.8" y="8.2" width="18.4" height="4.4" rx="1" /><path d="M4.4 12.6v8.2h15.2v-8.2M12 8.2v12.6" /><path d="M12 8.2S10.6 3.8 8.2 3.8a2.2 2.2 0 0 0 0 4.4H12Zm0 0s1.4-4.4 3.8-4.4a2.2 2.2 0 0 1 0 4.4H12Z" /></>,
  balloon: <><path d="M12 2.8c3 0 5.4 2.6 5.4 5.9 0 3.9-2.9 7.4-5.4 9.3-2.5-1.9-5.4-5.4-5.4-9.3 0-3.3 2.4-5.9 5.4-5.9Z" /><path d="m11 18.4-1 2.8M13 18.4l1 2.8" /></>,
  bolt: <><path d="M13.2 2.8 4.8 13.6h6.2L10 21.2l8.6-10.8h-6.2l.8-7.6Z" /></>,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2.4v2.4M12 19.2v2.4M2.4 12h2.4M19.2 12h2.4M5.2 5.2l1.7 1.7M17.1 17.1l1.7 1.7M18.8 5.2l-1.7 1.7M6.9 17.1l-1.7 1.7" /></>,
  battery: <><rect x="2.8" y="7.6" width="15.6" height="8.8" rx="2" /><path d="M21.2 10.6v2.8M6.2 10.6v2.8M9.8 10.6v2.8" /></>,
  plug: <><path d="M9.2 2.8v4.6M14.8 2.8v4.6M6.8 7.4h10.4v3.2a5.2 5.2 0 0 1-10.4 0V7.4ZM12 15.8v5.4" /></>,
  candle: <><rect x="8.6" y="10.2" width="6.8" height="11" rx="1.6" /><path d="M12 10.2V7.8" /><path d="M12 2.8c1.7 1.8 2.4 2.9 2.4 3.9a2.4 2.4 0 0 1-4.8 0c0-1 .7-2.1 2.4-3.9Z" /></>,
  storefront: <><path d="M3.2 9.6 5.2 3.6h13.6l2 6a2.9 2.9 0 0 1-5.3 1.8A2.9 2.9 0 0 1 12 12a2.9 2.9 0 0 1-3.5-.6A2.9 2.9 0 0 1 3.2 9.6Z" /><path d="M4.8 12.4v8.4h14.4v-8.4M9.6 20.8v-5.8h4.8v5.8" /></>,
  box: <><path d="m12 2.8 8.8 4.4v9.6L12 21.2l-8.8-4.4V7.2L12 2.8Z" /><path d="m3.2 7.2 8.8 4.4 8.8-4.4M12 11.6v9.6" /></>,
  refresh: <><path d="M20.4 12a8.4 8.4 0 1 1-2.5-6" /><path d="M20.4 4v5h-5" /></>,
  anchor: <><circle cx="12" cy="4.8" r="2" /><path d="M12 6.8v14.4M8.2 10h7.6" /><path d="M4.4 14a7.6 7.6 0 0 0 15.2 0" /></>,
  grid: <><rect x="3.2" y="3.2" width="7.2" height="7.2" rx="1.4" /><rect x="13.6" y="3.2" width="7.2" height="7.2" rx="1.4" /><rect x="3.2" y="13.6" width="7.2" height="7.2" rx="1.4" /><rect x="13.6" y="13.6" width="7.2" height="7.2" rx="1.4" /></>,
  compass: <><circle cx="12" cy="12" r="9.2" /><path d="m15.4 8.6-2 4.8-4.8 2 2-4.8 4.8-2Z" /></>,
};

/** Every department slug in the catalogue, mapped to its own subject icon. */
export const DEPARTMENT_ICONS: Record<string, CategoryIconName> = {
  electronics: 'monitor',
  fashion: 'shirt',
  'shoes-footwear': 'shoe',
  'bags-luggage': 'bag',
  'watches-jewellery': 'watch',
  'beauty-personal-care': 'lipstick',
  'home-living': 'house',
  'kitchen-dining': 'utensils',
  appliances: 'washer',
  'grocery-food': 'basket',
  'baby-kids-toys': 'toy',
  'sports-outdoors': 'dumbbell',
  'health-wellness': 'pulse',
  'automotive-vehicles': 'car',
  'books-education-stationery': 'book',
  'art-crafts-collectibles': 'palette',
  'industrial-commercial-scientific': 'factory',
  'garden-outdoor-agriculture': 'sprout',
  'pet-supplies': 'paw',
  'music-movies-entertainment': 'film',
  'digital-products': 'download',
  'services-professional': 'briefcase',
  'food-restaurants-catering': 'chef',
  'property-real-estate': 'building',
  'travel-tourism': 'plane',
  'baby-maternity-family': 'stroller',
  'security-safety': 'shield',
  'gifts-parties-occasions': 'gift',
  'energy-solar-electrical': 'bolt',
  'religious-spiritual': 'candle',
  // A compass rather than the generic storefront: this catch-all department
  // must not look like "no icon matched".
  'additional-marketplace': 'compass',
};

/**
 * Subject rules for subcategories and child categories, most specific first —
 * so "Smart Watches" resolves to a watch (not a phone) and "Gaming Chairs" to a
 * gamepad rather than furniture.
 */
/**
 * Build a subject rule from a list of terms.
 *
 * Terms match as whole words, so a substring can never hijack a category:
 * "art" does not fire on "smart" or "party", "phone" does not fire on
 * "headphones", "app" does not fire on "appliances", "pet" does not fire on
 * "carpet", "ring" does not fire on "steering", "fan" does not fire on "infant".
 * A trailing `*` relaxes only the right-hand boundary, for stems that must
 * match their inflections ("jewel*" → jewellery, "therap*" → therapy,
 * "photograph*" → photography).
 *
 * Order is the design: the first matching rule wins, so specific subjects are
 * listed before generic ones — headphones before phones, luggage before bags,
 * appliances before furniture, prayer before rugs.
 */
function keywords(terms: string[], icon: CategoryIconName): [RegExp, CategoryIconName] {
  const source = terms
    .map(term => {
      const stem = term.endsWith('*');
      const body = (stem ? term.slice(0, -1) : term).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return stem ? `\\b${body}` : `\\b${body}\\b`;
    })
    .join('|');
  return [new RegExp(source, 'i'), icon];
}

const KEYWORD_ICONS: Array<[RegExp, CategoryIconName]> = [
  // Smart home leads its own category names ("Smart Home & Wearables"), so it is
  // matched before the wearable rule below can claim the tile for a watch.
  keywords(['smart home*', 'home automation*', 'smart hub*'], 'wifi'),
  keywords(['headphone*', 'earbud*', 'earphone*', 'headset*', 'earpiece*'], 'headphones'),
  keywords(['watch*', 'wristwatch*', 'smartwatch*', 'smart watch*', 'wearable*', 'jewel*', 'ring', 'rings', 'necklace*', 'bracelet*', 'earring*', 'gem*', 'gemstone*', 'diamond*', 'gold', 'bullion', 'pendant*', 'brooch*', 'anklet*'], 'watch'),
  keywords(['phone', 'phones*', 'mobile', 'mobiles', 'tablet*', 'sim card*', 'data bundle*', 'power bank*', 'charger*', 'charging cable*', 'screen protector*', 'smartphone*', 'cellphone*', 'iphone', 'android', 'sim', 'airtime*'], 'smartphone'),
  keywords(['laptop*', 'computer*', 'desktop*', 'workstation*', 'monitor*', 'printer*', 'scanner*', 'ink', 'inks', 'toner*', 'router*', 'network*', 'switch', 'switches', 'server*', 'ssd', 'ram', 'keyboard*', 'mouse', 'mice', 'hard drive*', 'cpu', 'gpu', 'motherboard*', 'storage device*'], 'laptop'),
  keywords(['camera*', 'photograph*', 'photo', 'photos', 'lens', 'lenses', 'tripod*', 'drone*', 'camcorder*', 'action cam*', 'studio light*', 'backdrop*', 'cinematograph*', 'flashlight*'], 'camera'),
  keywords(['television*', 'tv', 'projector*', 'home theatre', 'home theater', 'soundbar*', 'speaker*', 'audio', 'amplifier*', 'subwoofer*', 'home cinema*'], 'tv'),
  keywords(['gaming', 'game console*', 'console', 'consoles', 'video game*', 'controller*', 'arcade*', 'esport*', 'playstation', 'xbox', 'nintendo'], 'gamepad'),
  keywords(['wifi', 'wi-fi', 'hotspot*', 'broadband', 'internet', 'fibre', 'fiber', 'modem*'], 'wifi'),
  keywords(['cloud', 'hosting', 'domain*', 'website*', 'web', 'vpn'], 'cloud'),
  keywords(['code', 'coding', 'develop*', 'programming', 'api', 'apis', 'database*'], 'code'),
  keywords(['software', 'app', 'apps', 'application*', 'license*', 'licence*', 'subscription*', 'plugin*', 'script*', 'digital*', 'download*', 'ebook*', 'template*', 'font*', 'antivirus', 'operating system*'], 'download'),
  keywords(['solar*', 'inverter*', 'photovoltaic*', 'sun*', 'solar panel*'], 'sun'),
  keywords(['battery', 'batteries', 'power station*', 'ups', 'generator*'], 'battery'),
  keywords(['electrical*', 'wiring', 'cable*', 'socket*', 'plug*', 'breaker*', 'conduit*', 'outlet*', 'extension*', 'switchgear', 'distribution board*'], 'plug'),
  keywords(['energy', 'fuel*', 'gas', 'petrol', 'diesel', 'oil & gas', 'lubricant*', 'electricity', 'petroleum'], 'bolt'),
  keywords(['dress', 'dresses', 'gown*', 'evening wear', 'kaftan*', 'abaya*'], 'dress'),
  keywords(['shirt*', 'cloth*', 'clothing', 'apparel', 'garment*', 'fashion', 'textile*', 'fabric*', 'ankara', 'lace', 'knit*', 'sewing', 'uniform*', 'jersey*', 't-shirt*', 'blouse*', 'suit', 'suits', 'trouser*', 'skirt*', 'traditional wear', 'activewear', 'hoodie*', 'jacket*', 'coat*', 'jean*'], 'shirt'),
  keywords(['shoe*', 'sneaker*', 'boot', 'boots*', 'sandal*', 'slipper*', 'heel*', 'heels', 'footwear', 'ballerina*', 'loafer*', 'oxford*', 'trainer*', 'trainers', 'pump*', 'pumps', 'clog*', 'moccasin*'], 'shoe'),
  keywords(['suitcase*', 'travel bag*', 'duffel*', 'luggage', 'trunk*', 'trolley bag*'], 'suitcase'),
  keywords(['bag', 'bags*', 'backpack*', 'handbag*', 'wallet*', 'purse*', 'belt', 'belts', 'case', 'cases*', 'pouch*', 'tote*', 'rucksack*', 'sleeve*', 'organizer*', 'organiser*'], 'bag'),
  keywords(['beauty', 'makeup', 'make-up', 'cosmetic*', 'skincare', 'skin care', 'hair*', 'nail*', 'perfume*', 'fragrance*', 'lipstick*', 'salon*', 'spa', 'shave*', 'shaving', 'grooming', 'wig*', 'lash*', 'brow*', 'personal care*'], 'lipstick'),
  keywords(['religio*', 'spiritual*', 'faith*', 'church*', 'mosque*', 'prayer*', 'bible*', 'quran*', 'koran*', 'worship*', 'altar*', 'incense*', 'rosary*', 'idol*', 'deity*', 'fasting*', 'ramadan*'], 'candle'),
  keywords(['fridge*', 'refrigerator*', 'freezer*', 'cooling', 'air condition*', 'ac', 'climate*', 'heater*', 'fan', 'fans', 'chiller*', 'ventilation*'], 'snowflake'),
  keywords(['appliance*', 'washing machine*', 'washer*', 'dryer*', 'dishwasher*', 'microwave*', 'oven*', 'cooker*', 'stove*', 'blender*', 'kettle*', 'vacuum*', 'iron', 'irons', 'ironing*', 'water heater*', 'water purifier*', 'dispenser*', 'juicer*', 'food processor*', 'mixer', 'mixers'], 'washer'),
  keywords(['bed', 'beds*', 'bedding', 'pillow*', 'duvet*', 'blanket*', 'sheet', 'sheets', 'sleep*', 'mattress*', 'cot', 'cots', 'crib*', 'hammock*'], 'bed'),
  keywords(['restaurant*', 'catering', 'food service', 'fast food', 'grill*', 'bakery*', 'pizza*', 'chef*', 'meal*', 'dish', 'dishes', 'menu*', 'bistro', 'cafe', 'takeaway'], 'chef'),
  keywords(['pet', 'pets', 'pet suppl*', 'dog*', 'cat', 'cats', 'puppy*', 'kitten*', 'bird cage*', 'animal*', 'veterinar*', 'leash*', 'collar*', 'litter*', 'stable*', 'horse*', 'poultry suppl*'], 'paw'),
  keywords(['kitchen*', 'cookware', 'dining', 'tableware', 'cutlery', 'pot', 'pots', 'pan', 'pans', 'plate*', 'glass', 'glasses', 'glassware', 'drinkware', 'utensil*', 'bakeware', 'jar*', 'container*', 'bowl*', 'mug*', 'cup*', 'dinner*', 'apron*', 'cooking*'], 'utensils'),
  keywords(['grocery*', 'groceries', 'foodstuff*', 'food', 'foods', 'provision*', 'staple*', 'grain*', 'rice', 'bean', 'beans', 'spice*', 'condiment*', 'supermarket*', 'pantry*'], 'basket'),
  keywords(['bread*', 'pastry*', 'cake*', 'flour', 'confection*', 'snack*', 'biscuit*', 'donut*', 'doughnut*', 'cereal*'], 'bread'),
  keywords(['coffee*', 'tea', 'teas', 'beverage*', 'drink*', 'juice*', 'water', 'milk', 'smoothie*', 'soft drink*', 'soda', 'energy drink*'], 'coffee'),
  keywords(['fruit*', 'vegetable*', 'produce', 'fresh*', 'mushroom*', 'nut', 'nuts', 'tuber*'], 'sprout'),
  // Parties and occasions are matched ahead of furniture and tableware: the
  // slugs of these categories carry secondary nouns ("party-supplies-decor",
  // "party-tableware-linens") that would otherwise claim a sofa or a plate.
  keywords(['gift', 'gifts*', 'party', 'parties', 'occasion*', 'wedding*', 'celebration*', 'souvenir*', 'hamper*', 'present', 'presents', 'anniversary*', 'birthday*'], 'gift'),
  keywords(['balloon*', 'banner*', 'bunting*', 'confetti*', 'party suppl*', 'party decoration*'], 'balloon'),
  keywords(['toy*', 'toys', 'puzzle*', 'doll*', 'lego', 'play*', 'plays', 'game', 'games', 'board game*', 'plush*', 'action figure*', 'building block*', 'swing*', 'slide', 'slides', 'tricycle*', 'kite*'], 'toy'),
  keywords(['sport*', 'fitness', 'gym*', 'workout*', 'exercise*', 'athletic*', 'yoga', 'martial art*', 'jogging', 'running'], 'dumbbell'),
  keywords(['football', 'soccer', 'basketball', 'tennis', 'ball', 'balls', 'racket*', 'racquet*', 'golf', 'volleyball', 'baseball', 'cricket', 'netball'], 'ball'),
  keywords(['furniture*', 'sofa*', 'couch*', 'chair*', 'seat*', 'seating', 'table*', 'desk*', 'cabinet*', 'shelf*', 'shelves', 'wardrobe*', 'decor*', 'decorative*', 'curtain*', 'rug*', 'carpet*', 'lighting', 'lamp*', 'stool*', 'bench*', 'ottoman*', 'bookshelf*', 'drawer*', 'dresser*', 'mirror*', 'vase*'], 'sofa'),
  keywords(['camping*', 'tent*', 'outdoor*', 'hiking', 'adventure*', 'climbing', 'fishing rod*', 'survival gear'], 'tent'),
  keywords(['bicycle*', 'bike*', 'cycle*', 'cycling', 'motorcycle*', 'scooter*', 'e-bike*', 'e-scooter*'], 'bike'),
  keywords(['health*', 'medical', 'clinic*', 'hospital*', 'pharmac*', 'medicine*', 'drug*', 'wellness', 'therap*', 'first aid*', 'surgical*', 'hygiene*', 'nursing*'], 'pulse'),
  keywords(['supplement*', 'vitamin*', 'protein*', 'nutrition*', 'herbal*', 'capsule*'], 'pill'),
  keywords(['dental*', 'diagnostic*', 'surgical instrument*', 'laboratory*', 'medical device*', 'wheelchair*', 'crutch*', 'hearing aid*', 'thermometer*', 'syringe*', 'mobility aid*'], 'medical'),
  keywords(['car', 'cars', 'car part*', 'car accessor*', 'car care*', 'vehicle*', 'automobile*', 'auto part*', 'tyre*', 'tire*', 'engine*', 'motor', 'motors', 'brake*', 'steering*', 'suspension*', 'exhaust*', 'bumper*', 'dashboard*', 'alloy wheel*', 'windshield*', 'ev charger*', 'motorbike*', 'spare part*'], 'car'),
  keywords(['truck*', 'lorry*', 'haulage', 'trailer*', 'logistic*', 'shipping', 'delivery', 'freight*', 'transport*', 'courier*', 'van', 'vans', 'bus', 'buses', 'haul*'], 'truck'),
  keywords(['tool*', 'tools', 'hardware', 'wrench*', 'drill*', 'saw', 'saws', 'fastener*', 'screwdriver*', 'plier*', 'hammer*', 'spanner*', 'power tool*', 'hand tool*', 'measuring tape*', 'toolbox*', 'abrasive*', 'adhesive*'], 'wrench'),
  keywords(['book*', 'novel*', 'textbook*', 'library*', 'reading', 'publish*', 'magazine*', 'journal*', 'comic*', 'atlas*'], 'book'),
  keywords(['stationery*', 'pen', 'pens', 'pencil*', 'paper*', 'notebook*', 'office suppl*', 'printing suppl*', 'stapler*', 'envelope*', 'folder*', 'sticky note*', 'marker*', 'highlighter*', 'diary', 'diaries', 'planner*', 'ink pad*'], 'pen'),
  keywords(['education*', 'course*', 'tutor*', 'exam*', 'school*', 'university*', 'academ*', 'e-learning', 'training*', 'certification*', 'tuition*', 'student*', 'learning'], 'graduation'),
  keywords(['art', 'arts', 'artwork*', 'craft', 'crafts*', 'paint*', 'painting*', 'drawing*', 'collectible*', 'antique*', 'sculpture*', 'canvas*', 'pottery*', 'ceramic*', 'handcrafted*', 'calligraph*', 'easel*', 'craft supply*', 'craft suppl*'], 'palette'),
  keywords(['brush*', 'brushes', 'paintbrush*', 'makeup brush*', 'cosmetic tool*'], 'brush'),
  keywords(['industrial*', 'manufactur*', 'factory*', 'machinery', 'machine*', 'warehouse*', 'packaging*', 'assembly*', 'conveyor*', 'forklift*', 'welding*', 'mining*'], 'factory'),
  keywords(['scientific*', 'laborator*', 'lab', 'labs', 'chemical*', 'research*', 'microscop*', 'measur*', 'test equipment', 'spectrometer*', 'reagent*', 'biotech*'], 'flask'),
  keywords(['garden*', 'lawn*', 'plant', 'plants', 'planting*', 'seed*', 'seedling*', 'nursery*', 'irrigation*', 'agriculture*', 'farm', 'farms', 'farming*', 'agro*', 'livestock*', 'poultry*', 'horticulture*', 'fertilizer*', 'fertiliser*', 'compost*', 'greenhouse*', 'tractor*', 'crop*'], 'sprout'),
  keywords(['flower*', 'floral*', 'bouquet*', 'wreath*', 'ornamental plant*'], 'flower'),
  keywords(['fish*', 'seafood*', 'marine*', 'aquatic*', 'fishing', 'boat*', 'canoe*', 'ship*', 'aquarium*', 'aquaculture*'], 'fish'),
  keywords(['music*', 'instrument*', 'guitar*', 'piano*', 'drum', 'drums', 'vinyl*', 'audio equipment*', 'studio*', 'dj*', 'orchestra*', 'sheet music*', 'ukulele*', 'violin*', 'trumpet*', 'saxophone*'], 'music'),
  keywords(['movie*', 'film*', 'cinema*', 'dvd*', 'streaming', 'video*', 'entertain*', 'theatre*', 'show', 'shows', 'animation*'], 'film'),
  keywords(['ticket*', 'event*', 'concert*', 'admission*', 'pass', 'passes', 'festival*', 'exhibition*'], 'ticket'),
  keywords(['flight*', 'airline*', 'airport*', 'aviation*', 'air', 'aircraft*', 'charter*', 'jet*'], 'plane'),
  keywords(['travel*', 'tour*', 'tourism', 'holiday*', 'vacation*', 'visa*', 'hotel*', 'resort*', 'accommodation*', 'lodging*', 'trip*', 'itinerary*', 'destination*', 'cruise*'], 'map'),
  keywords(['property*', 'real estate', 'estate*', 'apartment*', 'flat*', 'house for*', 'rent*', 'rental*', 'mortgage*', 'realtor*', 'land', 'lands', 'plot*', 'building*', 'construction*', 'contractor*', 'condominium*', 'duplex*', 'bungalow*', 'commercial space*'], 'building'),
  keywords(['key', 'keys', 'keychain*', 'keyholder*'], 'key'),
  keywords(['service', 'services', 'consult*', 'professional*', 'freelance*', 'agency*', 'legal*', 'account', 'accounts', 'accounting*', 'business*', 'hire', 'hiring*', 'repair*', 'maintenance*', 'installation*', 'cleaning service*', 'logistics service*'], 'briefcase'),
  keywords(['security*', 'cctv*', 'surveillance*', 'alarm*', 'guard*', 'protection*', 'safety*', 'fire', 'fires*', 'extinguisher*', 'helmet*', 'lock*', 'safe', 'safes', 'cybersecurity*', 'access control*'], 'shield'),
  keywords(['wholesale*', 'bulk*', 'supplier*', 'distribut*', 'b2b', 'trade*', 'carton*', 'pallet*', 'crate*'], 'box'),
  keywords(['second hand', 'second-hand', 'used', 'refurbish*', 'pre-owned', 'preowned', 'recycl*', 'renew*'], 'refresh'),
  keywords(['cart*', 'trolley*', 'shopping*', 'checkout*'], 'cart'),
  keywords(['misc*', 'assorted*', 'other*', 'general merchand*'], 'compass'),
  keywords(['house*', 'home*', 'household*', 'homeware*'], 'house'),
  keywords(['store*', 'shop*', 'marketplace*', 'vendor*', 'mall*', 'kiosk*', 'boutique*', 'dealer*', 'retail*', 'department store*'], 'storefront'),
];

/** Neutral fallback so an unmapped category still renders a clean marketplace glyph. */
const FALLBACK_ICON: CategoryIconName = 'storefront';

export interface CategoryIconTarget {
  slug?: string | null;
  name?: string | null;
  /** Parent department slug — lets a child category inherit its department icon. */
  departmentSlug?: string | null;
}

/** Resolve which icon represents a category, by slug → subject keyword → department. */
export function resolveCategoryIcon({ slug, name, departmentSlug }: CategoryIconTarget): CategoryIconName {
  const normalisedSlug = (slug ?? '').trim().toLowerCase();
  if (normalisedSlug && DEPARTMENT_ICONS[normalisedSlug]) return DEPARTMENT_ICONS[normalisedSlug];

  const haystack = `${name ?? ''} ${normalisedSlug.replace(/-/g, ' ')}`.trim();
  if (haystack) {
    for (const [pattern, icon] of KEYWORD_ICONS) {
      if (pattern.test(haystack)) return icon;
    }
  }

  const department = (departmentSlug ?? '').trim().toLowerCase();
  if (department && DEPARTMENT_ICONS[department]) return DEPARTMENT_ICONS[department];

  return FALLBACK_ICON;
}

/** True when a department slug has an explicitly designed icon (all 31 do). */
export function hasDepartmentIcon(slug?: string | null): boolean {
  return Boolean(slug && DEPARTMENT_ICONS[slug.trim().toLowerCase()]);
}

export interface CategoryIconProps extends Omit<SVGProps<SVGSVGElement>, 'name'> {
  slug?: string | null;
  name?: string | null;
  departmentSlug?: string | null;
  className?: string;
}

/**
 * The category glyph. Colour comes from `currentColor`, the background is always
 * transparent, and the size is set by the caller's class so every icon in a rail
 * shares one optical size and baseline.
 */
export default function CategoryIcon({ slug, name, departmentSlug, className = 'h-6 w-6', ...props }: CategoryIconProps) {
  const icon = resolveCategoryIcon({ slug, name, departmentSlug });
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {ICONS[icon]}
    </svg>
  );
}
