import { PAGE_GROUPS, SITE_PAGES, getPage, type PageGroup } from './siteCatalog';
import { visibleSections, type NavLink, type NavSection } from './navigation';
import type { HomeCategory } from '@/components/marketplace-home/types';

/**
 * WMPC global footer color tokens:
 *  - Back to top strip : #37475A (hover #485769)
 *  - Primary columns   : #232F3E (divider #3a4553)
 *  - Ecosystem matrix  : #131A22
 */
export const GLOBAL_FOOTER_COLORS = {
  backToTop: '#37475A',
  backToTopHover: '#485769',
  main: '#232F3E',
  divider: '#3a4553',
  bottom: '#131A22',
} as const;

export interface FooterDirectoryItem {
  href: string;
  label: string;
  subtitle: string;
  group: PageGroup;
  authOnly?: boolean;
}

export interface FooterDepartmentLink {
  label: string;
  href: string;
}

export const DEFAULT_FOOTER_DEPARTMENTS: readonly FooterDepartmentLink[] = [
  { label: 'Electronics', href: '/products?categoryId=electronics' },
  { label: 'Fashion', href: '/products?categoryId=fashion' },
  { label: 'Home & Kitchen', href: '/products?categoryId=home-kitchen' },
  { label: 'Beauty & Personal Care', href: '/products?categoryId=beauty' },
  { label: 'Sports & Outdoors', href: '/products?categoryId=sports' },
  { label: 'Books & Media', href: '/products?categoryId=books' },
  { label: 'Automotive', href: '/products?categoryId=automotive' },
  { label: 'Baby & Kids', href: '/products?categoryId=baby-kids' },
];

export function resolveFooterDepartments(categories: HomeCategory[]): FooterDepartmentLink[] {
  if (!Array.isArray(categories) || categories.length === 0) {
    return [...DEFAULT_FOOTER_DEPARTMENTS];
  }
  const seen = new Set<string>();
  const resolved: FooterDepartmentLink[] = [];
  for (const category of categories) {
    if (!category?.name) continue;
    const href = category.id > 0
      ? `/products?categoryId=${category.id}`
      : `/products?categoryId=${encodeURIComponent(category.slug || category.name.toLowerCase())}`;
    if (seen.has(href)) continue;
    seen.add(href);
    resolved.push({ label: category.name, href });
    if (resolved.length >= 12) break;
  }
  return resolved.length > 0 ? resolved : [...DEFAULT_FOOTER_DEPARTMENTS];
}

export function scrollFooterToTop(): void {
  if (typeof window === 'undefined') return;
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function catalogLink(href: string, fallbackLabel?: string): NavLink {
  const page = getPage(href);
  return {
    href,
    label: fallbackLabel ?? page?.label ?? href,
    authOnly: page?.authOnly,
  };
}

/**
 * The 4 balanced primary columns rendered in the #232F3E upper band, modeled
 * directly on Amazon's 4-pillar navigation hierarchy:
 *   1. Get to Know Us
 *   2. Make Money with Us
 *   3. Shop by Category
 *   4. Let Us Help You
 */
const PRIMARY_COLUMN_BLUEPRINT: readonly { title: string; hrefs: readonly string[] }[] = [
  {
    title: 'Get to Know Us',
    hrefs: [
      '/about',
      '/blog',
      '/forum',
      '/community-platform',
      '/trust-reputation',
      '/certifications',
      '/global-readiness',
      '/governance-charter',
      '/governance-repository',
      '/contact',
    ],
  },
  {
    title: 'Make Money with Us',
    hrefs: [
      '/sell',
      '/vendor',
      '/creator',
      '/affiliate',
      '/b2b',
      '/partners',
      '/app-store',
      '/software-licensing',
      '/developer',
      '/theme-studio',
      '/organizations',
    ],
  },
  {
    title: 'Shop by Category',
    hrefs: [
      '/products',
      '/categories',
      '/deals',
      '/store',
      '/food-vendors',
      '/gift-cards',
      '/plans',
      '/subscriptions',
      '/live',
      '/events',
      '/services',
      '/library',
    ],
  },
  {
    title: 'Let Us Help You',
    hrefs: [
      '/dashboard',
      '/orders',
      '/wallet',
      '/wishlist',
      '/profile',
      '/cart',
      '/track-order',
      '/shipping',
      '/returns',
      '/help',
      '/customer-care',
      '/faq',
      '/policies',
      '/terms',
      '/privacy',
    ],
  },
];

export function buildPrimaryFooterColumns(isAuthenticated: boolean): NavSection[] {
  const raw: NavSection[] = PRIMARY_COLUMN_BLUEPRINT.map((column) => ({
    title: column.title,
    links: column.hrefs.map((href) => catalogLink(href)),
  }));
  return visibleSections(raw, isAuthenticated);
}

/**
 * B2B / Wholesale primary columns for `MarketplaceFooter`, keeping identical
 * 4-column Amazon proportions while preserving wholesale sourcing terminology.
 */
export function buildWholesalePrimaryColumns(): NavSection[] {
  return [
    {
      title: 'Get to Know Us',
      links: [
        { label: 'About WMPC', href: '/about' },
        { label: 'Blog & stories', href: '/blog' },
        { label: 'Community forum', href: '/forum' },
        { label: 'Trust & safety', href: '/trust-reputation' },
        { label: 'Certifications', href: '/certifications' },
        { label: 'Global readiness', href: '/global-readiness' },
        { label: 'Contact us', href: '/contact' },
      ],
    },
    {
      title: 'Make Money with Us',
      links: [
        { label: 'Sell on WMPC', href: '/sell' },
        { label: 'Become a supplier', href: '/vendor/onboarding' },
        { label: 'Creator hub', href: '/creator' },
        { label: 'Affiliate programme', href: '/affiliate' },
        { label: 'Partners', href: '/partners' },
        { label: 'App store', href: '/app-store' },
        { label: 'Software licensing', href: '/software-licensing' },
        { label: 'Developer platform', href: '/developer' },
        { label: 'Theme studio', href: '/theme-studio' },
      ],
    },
    {
      title: 'Shop by Category',
      links: [
        { label: 'All categories', href: '/categories' },
        { label: 'Product catalog', href: '/products' },
        { label: 'Deals & flash sales', href: '/deals' },
        { label: 'Supplier stores', href: '/store' },
        { label: 'Food vendors', href: '/food-vendors' },
        { label: 'Sourcing workspace', href: '/b2b' },
        { label: 'Live shopping', href: '/live' },
        { label: 'Events & tickets', href: '/events' },
        { label: 'All services', href: '/services' },
        { label: 'Gift cards', href: '/gift-cards' },
      ],
    },
    {
      title: 'Let Us Help You',
      links: [
        { label: 'Shopping cart', href: '/cart' },
        { label: 'Track order', href: '/track-order' },
        { label: 'Shipping information', href: '/shipping' },
        { label: 'Returns & disputes', href: '/returns' },
        { label: 'Contact support', href: '/customer-care' },
        { label: 'Payment information', href: '/help' },
        { label: 'FAQs', href: '/faq' },
        { label: 'Marketplace policies', href: '/policies' },
      ],
    },
  ];
}

/**
 * Concise 2–4 word subtitles matching Amazon's iconic #131A22 multi-column
 * ecosystem matrix (Title on line 1, concise service descriptor on line 2).
 * Note: Zero public entries mention private account features.
 */
export const FOOTER_PAGE_SUBTITLES: Readonly<Record<string, string>> = {
  // Shop & Discovery
  '/search': 'Text, voice & photo search',
  '/recommendations': 'Tailored product picks',
  '/animal-livestock': 'Farm & poultry marketplace',
  '/pharmacy': 'Medicines & verified providers',
  '/pharmacy/providers': 'Licensed pharmacies & clinics',
  '/pharmacy/services': 'Consultations & screenings',
  '/pharmacy/prescriptions': 'Submit & track prescriptions',
  '/installments': 'Flexible payment plans',
  '/bookings': 'Book pros & appointments',
  '/marketplaces': 'Regional & partner stores',

  // Services & Experiences
  '/services/flights': 'Multi-airline fare bookings',
  '/services/voice': 'In-app voice calling',
  '/procurement': 'Business purchasing & approvals',
  '/logistics': 'Delivery partners & fleet',
  '/delivery': 'Track shipments & jobs',
  '/learning': 'Courses & certifications',
  '/library': 'Ebooks, courses & downloads',
  '/smm': 'Managed social growth',
  '/telegram-mini-app': 'Shop inside Telegram',
  '/external-gift-card-payments': 'Global brand cards',
  '/gift-cards/external': 'Instant digital gift codes',

  // Sell & Grow
  '/integration-marketplace': 'Connect business tools',
  '/agent-marketplace': 'Verified AI commerce agents',
  '/identity-verification': 'Seller & business checks',
  '/government': 'Public-sector procurement',
  '/organizations': 'Teams & business accounts',

  // Company
  '/design-system': 'UI components & standards',
  '/engineering-blueprint': 'Platform architecture',
  '/innovation-lab': 'Emerging commerce pilots',
  '/governance-charter': 'Marketplace governance rules',
  '/governance-repository': 'Published policy records',

  // Platform & AI
  '/ai-agent': 'Smart shopping assistant',
  '/ai-agents': 'Autonomous commerce OS',
  '/ai-commerce-assistant': 'Guided order & product help',
  '/ai-models': 'AI model governance',
  '/marketplace-governance': 'Listing & policy standards',
  '/learning-kb': 'Merchant & buyer playbooks',
  '/digital-identity': 'Portable verified credentials',
  '/data-platform': 'Analytics & data pipelines',
  '/data-mesh': 'Domain data products',
  '/data-governance': 'Privacy & retention controls',
  '/commerce-engine': 'Catalog & pricing engine',
  '/backup': 'Continuity & recovery',
  '/branding': 'Brand assets & standards',
  '/business-rules': 'Pricing & risk automation',
  '/calendar': 'Booking & schedule engine',
  '/cms': 'Campaign & page studio',
  '/collaboration': 'Team workspaces & chat',
  '/command-center': 'Live operations console',
  '/content-intelligence': 'Media moderation & tagging',
  '/contracts-clm': 'Partner & vendor contracts',
  '/crm': 'Customer 360 insights',
  '/decision-management': 'Automated decision tables',
  '/delivery-framework': 'Fulfilment orchestration',
  '/digital-twin': 'Live operations modelling',
  '/digital-twin-platform': 'Marketplace simulation core',
  '/documents': 'Secure asset repository',
  '/edge': 'Offline & edge commerce',
  '/enterprise-assets': 'Asset tracking & audits',
  '/erp': 'Finance & inventory sync',
  '/esg': 'Sustainability reporting',
  '/experiments': 'A/B testing & rollout',
  '/feature-management': 'Feature flags & controls',
  '/financial-crime': 'Fraud & AML protection',
  '/financial-events': 'Payment & settlement stream',
  '/finops': 'Cloud cost governance',
  '/forms-builder': 'No-code approval forms',
  '/i18n': 'Multi-language commerce',
  '/iam': 'Roles & access controls',
  '/integration-gateway': 'Managed API connectivity',
  '/knowledge-graph': 'Product & seller graph',
  '/localization': 'Regional pricing & locales',
  '/low-code': 'Visual workflow builder',
  '/master-data': 'Unified catalog records',
  '/maturity': 'Capability benchmarks',
  '/observability': 'Metrics, traces & alerts',
  '/omnichannel': 'Web, mobile & social sync',
  '/payment-intent-engine': 'Multi-gateway routing',
  '/reliability': 'SLOs & incident response',
  '/reserved-standards': 'Next-gen commerce specs',
  '/revenue-guardian': 'Revenue assurance controls',
  '/search-intelligence': 'Relevance & ranking analytics',
  '/secrets': 'Key & secret lifecycle',
  '/simulation': 'Pricing & growth scenarios',
  '/supply-chain': 'Inventory & supplier planning',
  '/tax': 'Global tax compliance',
  '/tenants': 'Multi-tenant workspaces',
  '/vendor-settlements': 'Automated seller payouts',

  // Marketplace & Shop extras (used when rendered in B2B lower grid)
  '/plans': 'Membership pricing & benefits',
  '/subscriptions': 'Recurring boxes & plans',
  '/community-platform': 'Member groups & hubs',

  // Auth-only Vendor & Account tools (rendered ONLY when authenticated)
  '/commissions': 'Seller commission reports',
  '/vendor/fulfillment': 'Stock & warehouse dispatch',
  '/vendor/products': 'Catalog listing manager',
  '/vendor/promotions': 'Discounts & ad campaigns',
  '/vendor/subscription-commerce': 'Recurring box programmes',
  '/vendor/success': 'Seller growth insights',
  '/vendor/analytics': 'Traffic & sales metrics',
  '/vendor/coupons': 'Storefront promo codes',
  '/vendor/flash-sales': 'Time-limited deal manager',
  '/vendor/bulk-upload': 'CSV catalog importer',
  '/vendor/kitchen': 'Live kitchen order queue',
  '/vendor/onboarding': 'Seller verification setup',
  '/support': 'Support tickets & status',
  '/messages': 'Direct seller messaging',
  '/notification-center': 'Order & deal alerts',
  '/account/link-telegram': 'Telegram account sync',
  '/account/external-gift-cards': 'Purchased brand cards',
};

/**
 * Generates the lower #131A22 Amazon ecosystem grid across ALL remaining
 * categories and pages in `SITE_PAGES`, ordered by category group and
 * deduplicated against any hrefs already rendered in the upper columns or
 * bottom legal strip.
 */
/**
 * Pages the footer must not repeat.
 *
 *  • `/` is already the brand lockup in Band 2B — the footer's Home link.
 *  • The signed-in workspaces are reached from the dashboard, and the footer is
 *    a public directory; listing private tooling there would also add labels
 *    that every language file would have to translate.
 */
export const FOOTER_HIDDEN_HREFS: ReadonlySet<string> = new Set([
  '/',
  '/dashboard/digital-services',
  '/dashboard/sms',
  '/dashboard/digital-services/usage',
  // Legacy redirect to /food-vendors (same destination, listed as "Food vendors").
  // Its "(legacy link)" label would be a visible, untranslated string.
  '/food',
]);

export function buildFooterDirectoryItems(
  isAuthenticated: boolean,
  excludedHrefs: Iterable<string>,
): FooterDirectoryItem[] {
  const seen = new Set<string>(excludedHrefs);
  const items: FooterDirectoryItem[] = [];

  for (const group of PAGE_GROUPS) {
    for (const page of SITE_PAGES) {
      if (page.group !== group) continue;
      if (FOOTER_HIDDEN_HREFS.has(page.href)) continue;
      if (!isAuthenticated && page.authOnly) continue;
      if (seen.has(page.href)) continue;
      seen.add(page.href);
      items.push({
        href: page.href,
        label: page.label,
        subtitle: FOOTER_PAGE_SUBTITLES[page.href] ?? page.group,
        group: page.group,
        authOnly: page.authOnly,
      });
    }
  }

  return items;
}
