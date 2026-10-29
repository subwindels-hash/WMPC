export type VendorKind = 'GENERAL' | 'FOOD' | 'DIGITAL' | 'SERVICE';

export interface VendorTypeLayout {
  /** Name shown on badges and the dashboard. */
  label: string;
  /** Heading above the vendor's list (products, menu, downloads or services). */
  listHeading: string;
  /** Main call to action on the storefront. */
  primaryAction: string;
  /** Short line shown under the store name. */
  tagline: string;
  /** Dashboard tools for this type, as links into the vendor area. */
  tools: Array<{ label: string; href: string; hint: string }>;
}

export const VENDOR_TYPE_LAYOUTS: Record<VendorKind, VendorTypeLayout> = {
  GENERAL: {
    label: 'Product store',
    listHeading: 'Products',
    primaryAction: 'Browse products',
    tagline: 'Shop physical products from this store.',
    tools: [
      { label: 'Products', href: '/vendor/products', hint: 'Add and edit what you sell' },
      { label: 'Store Builder', href: '/dashboard/store-builder', hint: 'Design custom storefront pages' },
      { label: 'Bulk upload', href: '/vendor/bulk-upload', hint: 'Upload many products at once' },
      { label: 'Fulfilment', href: '/vendor/fulfillment', hint: 'Orders and shipping' },
      { label: 'Promotions', href: '/vendor/promotions', hint: 'Discounts and coupons' },
    ],
  },
  FOOD: {
    label: 'Food vendor',
    listHeading: 'Menu',
    primaryAction: 'Order from the menu',
    tagline: 'Order fresh meals and ask for custom dishes.',
    tools: [
      { label: 'Kitchen', href: '/vendor/kitchen', hint: 'Menus, dishes and prep times' },
      { label: 'Products', href: '/vendor/products', hint: 'Dishes and prices' },
      { label: 'Store Builder', href: '/dashboard/store-builder', hint: 'Design your food storefront' },
      { label: 'Fulfilment', href: '/vendor/fulfillment', hint: 'Incoming food orders' },
      { label: 'Flash sales', href: '/vendor/flash-sales', hint: 'Time-limited meal deals' },
    ],
  },
  DIGITAL: {
    label: 'Digital store',
    listHeading: 'Downloads and access',
    primaryAction: 'Buy and download',
    tagline: 'Digital products, courses and licences delivered after purchase.',
    tools: [
      { label: 'Products', href: '/vendor/products', hint: 'Digital files, courses and licences' },
      { label: 'Store Builder', href: '/dashboard/store-builder', hint: 'Design custom landing pages' },
      { label: 'Subscriptions', href: '/vendor/subscription-commerce', hint: 'Memberships and recurring access' },
      { label: 'Bulk upload', href: '/vendor/bulk-upload', hint: 'Upload many digital items' },
      { label: 'Analytics', href: '/vendor/analytics', hint: 'Sales and downloads' },
    ],
  },
  SERVICE: {
    label: 'Service provider',
    listHeading: 'Services',
    primaryAction: 'Request a quote',
    tagline: 'Book this professional or ask for a quote for your job.',
    tools: [
      { label: 'Services', href: '/vendor/products', hint: 'List each service with its price or rate' },
      { label: 'Store Builder', href: '/dashboard/store-builder', hint: 'Build your services storefront' },
      { label: 'Messages', href: '/messages', hint: 'Answer quote and booking requests' },
      { label: 'Promotions', href: '/vendor/promotions', hint: 'Offer discounts on services' },
      { label: 'Analytics', href: '/vendor/analytics', hint: 'Enquiries and bookings' },
    ],
  },
};

/** Falls back to the product layout for any unknown or missing type. */
export function vendorLayout(kind: string | null | undefined): VendorTypeLayout {
  return VENDOR_TYPE_LAYOUTS[(kind ?? 'GENERAL') as VendorKind] ?? VENDOR_TYPE_LAYOUTS.GENERAL;
}
