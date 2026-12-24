export type Device = 'desktop' | 'tablet' | 'mobile';

export interface SectionItem {
  title?: string; text?: string; imageUrl?: string; mobileImageUrl?: string; alt?: string;
  url?: string; buttonLabel?: string; icon?: string;
}

export interface SectionSettings {
  eyebrow?: string; title?: string; subtitle?: string; body?: string; buttonLabel?: string; buttonUrl?: string;
  imageUrl?: string; alt?: string; imagePosition?: 'left' | 'right'; layout?: 'grid' | 'carousel';
  source?: string; ids?: number[]; limit?: number; autoplaySeconds?: number; sliderKey?: string;
  items?: SectionItem[]; links?: Array<{ label: string; url: string }>;
}

export interface SectionStyle {
  theme: 'default' | 'white' | 'silver' | 'gold' | 'dark';
  background: string; backgroundImage: string;
  padding: 'none' | 'sm' | 'md' | 'lg';
  align: 'left' | 'center';
  border: boolean; animate: boolean;
}

export interface Section {
  id: string; type: string; name?: string; hidden: boolean; placement?: 'before' | 'after';
  hideOn: Record<Device, boolean>;
  columns: Record<Device, number>;
  startsAt: string; endsAt: string;
  style: SectionStyle;
  settings: SectionSettings;
}

export interface Header { navLinks: Array<{ label: string; url: string }>; logoUrl: string; showSearch: boolean; navBackground: string; showWishlist: boolean; showNotifications: boolean; searchPosition: 'inline' | 'above' | 'below'; showCart: boolean; showAccount: boolean }
export interface FooterLink { label: string; url: string }
export interface Footer { tagline: string; contactEmail: string; contactPhone: string; contactAddress: string; socialLinks: FooterLink[]; links: FooterLink[] }
export interface PageSettings { mode: 'around' | 'replace'; background: string; hideHeader: boolean; hideFooter: boolean; seo?: PageSeo }
export interface PageSeo { title: string; description: string; image: string; noindex: boolean }
/** Empty values keep the built-in look. */
export interface SiteTheme { font: '' | 'system' | 'serif' | 'mono'; textSize: '' | 'small' | 'large'; brandColor: string; corners: '' | 'square' | 'rounded' | 'pill' }
export interface Layout { version: 1; theme?: SiteTheme; header: Header; footer: Footer; page?: PageSettings; sections: Section[] }
export interface PublishedLayout { theme?: SiteTheme; header: Header; footer?: Footer; page?: PageSettings; sections: Section[]; data: Record<string, any[]> }

/** Existing marketplace widgets. Their content is managed where it always was. */
export const BUILTIN_LABELS: Record<string, string> = {
  hero: 'Hero banner and live shopping', announcements: 'Announcements panel', foodQuickOrder: 'Food quick order',
  popularCategories: 'Popular categories', promoCarousel: 'Promotions in motion', topSellingProducts: 'Top selling products',
  discoverBestSellers: 'Discover best sellers', featuredProducts: 'Featured products', productPickForYou: 'Picked for you',
  categoryShowcase: 'Category showcase', moreProducts: 'More products', promoShoppingCarousel: 'Shopping promotions',
  giftCards: 'Gift cards', foodDepartment: 'Food department card', browsingHistory: 'Based on browsing history',
  promotions: 'Promotional cards', upcomingEvents: 'Upcoming events and tickets', rfqRequest: 'Request for quotation',
  professionalServices: 'Professional services', topVendors: 'Top rated vendors', trust: 'Trust and service bar',
};

export const CUSTOM_LABELS: Record<string, string> = {
  announcementBar: 'Announcement bar', slider: 'Saved slider or carousel', slides: 'Hero slides', banners: 'Banner cards', text: 'Text block',
  imageText: 'Image and text', productList: 'Products', vendorList: 'Vendors', categoryList: 'Categories',
  liveStreams: 'Live shopping', eventList: 'Events', benefits: 'Benefits', footerLinks: 'Footer links',
};

export const sectionLabel = (s: Pick<Section, 'type' | 'name' | 'settings'>) =>
  s.name || s.settings.title || BUILTIN_LABELS[s.type] || CUSTOM_LABELS[s.type] || s.type;

export const PRODUCT_SOURCE_LABELS: Record<string, string> = {
  manual: 'Chosen by hand', featured: 'Featured', newest: 'New arrivals', trending: 'Trending (last 7 days)',
  bestSelling: 'Best selling', flash: 'Flash sales', deals: 'Current deals', digital: 'Digital products',
  automotive: 'Auto parts and bicycles', services: 'Services and bookings', courses: 'Courses', communities: 'Communities and memberships',
};

export const newId = () => `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

export function newSection(type: string, settings: SectionSettings = {}, style: Partial<SectionStyle> = {}): Section {
  const custom = type in CUSTOM_LABELS;
  return {
    id: newId(), type, hidden: false,
    hideOn: { desktop: false, tablet: false, mobile: false },
    columns: { desktop: 4, tablet: 3, mobile: 2 },
    startsAt: '', endsAt: '',
    style: { theme: custom ? 'white' : 'default', background: '', backgroundImage: '', padding: custom ? 'md' : 'none', align: 'left', border: false, animate: false, ...style },
    settings,
  };
}

/** Starting points that ship with the builder; staff can save their own too. */
export const STARTER_TEMPLATES: Array<{ name: string; build: () => Section }> = [
  { name: 'Flash sale', build: () => newSection('productList', { title: 'Flash sale', subtitle: 'Limited-time prices', source: 'flash', limit: 8 }, { theme: 'gold' }) },
  { name: 'Trending now', build: () => newSection('productList', { title: 'Trending now', source: 'trending', limit: 8 }) },
  { name: 'New arrivals', build: () => newSection('productList', { title: 'New arrivals', source: 'newest', limit: 8 }) },
  { name: 'Auto parts and bicycles', build: () => newSection('productList', { title: 'Auto parts and bicycles', source: 'automotive', limit: 8, buttonLabel: 'Browse automotive', buttonUrl: '/automotive' }, { theme: 'silver' }) },
  { name: 'Digital products', build: () => newSection('productList', { title: 'Digital downloads', source: 'digital', limit: 8 }) },
  { name: 'Services and bookings', build: () => newSection('productList', { title: 'Services and bookings', source: 'services', limit: 8 }) },
  { name: 'Courses and masterclasses', build: () => newSection('productList', { title: 'Courses and masterclasses', source: 'courses', limit: 8 }) },
  { name: 'Communities', build: () => newSection('productList', { title: 'Marketplace communities', source: 'communities', limit: 8 }) },
  { name: 'Featured vendors', build: () => newSection('vendorList', { title: 'Featured vendors', limit: 8 }) },
  { name: 'Trust and benefits', build: () => newSection('benefits', { title: 'Why shop with us', items: [
    { icon: '🛡️', title: 'Buyer protection', text: 'Explain your protection policy here.' },
    { icon: '🔒', title: 'Secure payment', text: 'Explain how payments are protected.' },
    { icon: '🚚', title: 'Delivery', text: 'Explain how delivery works.' },
  ] }, { theme: 'silver', align: 'center' }) },
];
