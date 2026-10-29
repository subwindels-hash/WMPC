// Shared builder types for the Next.js side. These mirror
// backend/src/services/builder/schema.ts — the API is the contract, and
// tests/visualBuilderRenderer.test.ts asserts the two registries stay in sync.

export type Breakpoint = 'desktop' | 'tablet' | 'mobile';

export interface BuilderQuery {
  source?: 'products' | 'services' | 'categories' | 'collections' | 'stores' | 'reviews' | 'blog';
  categoryId?: number;
  categorySlug?: string;
  vendorId?: number;
  collectionId?: number;
  productIds?: number[];
  brand?: string;
  tags?: string[];
  search?: string;
  minPrice?: number;
  maxPrice?: number;
  minRating?: number;
  inStockOnly?: boolean;
  featuredOnly?: boolean;
  sort?: 'newest' | 'oldest' | 'price_asc' | 'price_desc' | 'rating' | 'popularity' | 'sales' | 'name';
  limit?: number;
  offset?: number;
}

export interface VisibilityCondition {
  type: string;
  operator?: 'is' | 'is_not' | 'in' | 'not_in';
  value?: string | number | boolean | Array<string | number>;
}

export interface BuilderAnimation {
  effect?: 'none' | 'fade' | 'slide-up' | 'slide-down' | 'slide-left' | 'slide-right' | 'zoom' | 'bounce' | 'rotate';
  duration?: number;
  delay?: number;
  hover?: 'none' | 'lift' | 'scale' | 'glow';
}

export interface BuilderNode {
  id: string;
  type: string;
  props?: Record<string, unknown>;
  styles?: Partial<Record<Breakpoint, Record<string, string | number>>>;
  bindings?: Record<string, { source: string; field: string; fallback?: string }>;
  query?: BuilderQuery;
  conditions?: VisibilityCondition[];
  animation?: BuilderAnimation;
  customCss?: string;
  className?: string;
  children?: BuilderNode[];
}

export interface BuilderTree {
  version: 1;
  root: BuilderNode;
}

export interface BuilderTheme {
  colors: Record<string, string>;
  typography: Record<string, Record<string, string | number>>;
  breakpoints: { tablet?: number; mobile?: number };
  customCss?: string | null;
}

export interface RenderedDocument {
  id: number;
  vendorId?: number | null;
  status?: string;
  kind: string;
  slug: string;
  title: string;
  seo: {
    seoTitle?: string;
    metaDescription?: string;
    canonicalUrl?: string;
    ogImage?: string;
    noindex?: boolean;
    structuredData?: Record<string, unknown>;
  };
  settings: Record<string, unknown>;
  tree: BuilderTree;
  /** Live marketplace rows keyed by node id — resolved server-side. */
  data: Record<string, unknown>;
  theme: BuilderTheme | null;
}

export interface ProductCard {
  reactions?: import('@/types/product.types').ProductReactionSummary;
  id: number;
  name: string;
  slug: string;
  price: string | number;
  currency: string;
  images?: unknown;
  stock: number;
  average_rating: string | number;
  rating_count: number;
  sales_count?: number;
  description?: string | null;
  product_type?: string | null;
  category?: { id: number; name: string; slug: string } | null;
  vendor?: { id: number; first_name: string; last_name: string } | null;
  service_extension?: {
    headline?: string | null;
    pricing_unit?: string | null;
    delivery_mode?: string | null;
    duration_minutes?: number | null;
    city_name?: string | null;
    state_name?: string | null;
    skills?: string[];
    contact_action?: string | null;
  } | null;
}

export interface BuilderCatalog {
  vendorId: number | null;
  store: {
    id: number;
    business_name: string;
    business_description?: string | null;
    logo_url?: string | null;
    cover_image_url?: string | null;
    vendor_type?: string | null;
    is_verified?: boolean;
  } | null;
  products: Array<{
    id: number;
    name: string;
    slug: string;
    price: string | number;
    currency: string;
    stock: number;
    product_type?: string | null;
    images?: unknown;
    category_id?: number | null;
  }>;
  services: Array<{
    id: number;
    name: string;
    slug: string;
    price: string | number;
    currency: string;
    stock: number;
    product_type?: string | null;
    images?: unknown;
    category_id?: number | null;
  }>;
  categories: Array<{ id: number; name: string; slug: string; parent_id?: number | null }>;
  collections: Array<{ id: number; name: string; slug: string; description?: string | null; is_featured?: boolean }>;
  menus: Array<{ id: number; title: string; slug: string; status: string }>;
}

export interface WidgetDefinition {
  type: string;
  label: string;
  group: string;
  icon: string;
  container?: boolean;
  dynamic?: boolean;
  queryable?: boolean;
  props: string[];
  required?: string[];
}

export function emptyTree(): BuilderTree {
  return {
    version: 1,
    root: {
      id: 'root',
      type: 'container',
      props: { tag: 'main', maxWidth: '1200px' },
      styles: { desktop: { display: 'flex', flexDirection: 'column', gap: '24px', padding: '24px' } },
      children: [],
    },
  };
}

export function newNodeId(): string {
  return `n${Math.random().toString(36).slice(2, 9)}`;
}

/** Depth-first find. */
export function findNode(node: BuilderNode, id: string): BuilderNode | null {
  if (node.id === id) return node;
  for (const child of node.children ?? []) {
    const found = findNode(child, id);
    if (found) return found;
  }
  return null;
}

export function findParent(node: BuilderNode, id: string): BuilderNode | null {
  for (const child of node.children ?? []) {
    if (child.id === id) return node;
    const found = findParent(child, id);
    if (found) return found;
  }
  return null;
}

export function findNodeLocation(node: BuilderNode, id: string): { parent: BuilderNode; index: number } | null {
  const children = node.children ?? [];
  for (let i = 0; i < children.length; i += 1) {
    if (children[i].id === id) return { parent: node, index: i };
    const found = findNodeLocation(children[i], id);
    if (found) return found;
  }
  return null;
}

export function countNodes(node: BuilderNode): number {
  let count = 1;
  for (const child of node.children ?? []) count += countNodes(child);
  return count;
}

/** Immutably replace a node by id. */
export function replaceNode(root: BuilderNode, id: string, updater: (node: BuilderNode) => BuilderNode): BuilderNode {
  if (root.id === id) return updater(root);
  if (!root.children?.length) return root;
  return { ...root, children: root.children.map((child) => replaceNode(child, id, updater)) };
}

export function removeNode(root: BuilderNode, id: string): BuilderNode {
  if (!root.children?.length) return root;
  return {
    ...root,
    children: root.children.filter((child) => child.id !== id).map((child) => removeNode(child, id)),
  };
}

export function insertNode(root: BuilderNode, parentId: string, node: BuilderNode, index?: number): BuilderNode {
  return replaceNode(root, parentId, (parent) => {
    const children = [...(parent.children ?? [])];
    const safeIndex = index === undefined ? children.length : Math.max(0, Math.min(index, children.length));
    children.splice(safeIndex, 0, node);
    return { ...parent, children };
  });
}

export function moveNode(root: BuilderNode, id: string, parentId: string, index: number): BuilderNode {
  if (id === 'root') return root;
  const node = findNode(root, id);
  if (!node || id === parentId) return root;
  // Refuse to move a node into its own subtree — that would orphan the tree.
  if (findNode(node, parentId)) return root;
  const targetParent = findNode(root, parentId);
  if (!targetParent) return root;
  const sourceLocation = findNodeLocation(root, id);
  let adjustedIndex = index;
  if (sourceLocation && sourceLocation.parent.id === parentId) {
    if (sourceLocation.index === index || sourceLocation.index + 1 === index) {
      return root;
    }
    if (sourceLocation.index < index) {
      adjustedIndex = index - 1;
    }
  }
  return insertNode(removeNode(root, id), parentId, node, adjustedIndex);
}

export function moveSibling(root: BuilderNode, id: string, delta: -1 | 1): BuilderNode {
  const loc = findNodeLocation(root, id);
  if (!loc) return root;
  const nextIndex = loc.index + delta;
  if (nextIndex < 0 || nextIndex >= (loc.parent.children?.length ?? 0)) return root;
  const without = removeNode(root, id);
  const moving = findNode(root, id);
  if (!moving) return root;
  return insertNode(without, loc.parent.id, moving, nextIndex);
}

export function duplicateNode(node: BuilderNode): BuilderNode {
  return {
    ...node,
    props: node.props ? JSON.parse(JSON.stringify(node.props)) : undefined,
    styles: node.styles ? JSON.parse(JSON.stringify(node.styles)) : undefined,
    query: node.query ? JSON.parse(JSON.stringify(node.query)) : undefined,
    bindings: node.bindings ? JSON.parse(JSON.stringify(node.bindings)) : undefined,
    conditions: node.conditions ? JSON.parse(JSON.stringify(node.conditions)) : undefined,
    animation: node.animation ? JSON.parse(JSON.stringify(node.animation)) : undefined,
    id: newNodeId(),
    children: node.children?.map(duplicateNode),
  };
}

export interface SectionPreset {
  id: string;
  label: string;
  description: string;
  category: 'hero' | 'catalog' | 'services' | 'trust' | 'contact';
  build: () => BuilderNode;
}

export const SECTION_PRESETS: SectionPreset[] = [
  {
    id: 'store-welcome-hero',
    label: 'Store Header + Hero Banner',
    description: 'Live vendor brand header paired with a full-width storefront welcome hero.',
    category: 'hero',
    build: () => ({
      id: newNodeId(),
      type: 'section',
      styles: { desktop: { display: 'flex', flexDirection: 'column', gap: '20px', padding: '8px 0' } },
      children: [
        {
          id: newNodeId(),
          type: 'store_header',
          props: { showLogo: true, showBanner: true, showDescription: true, showVerified: true, showRating: true, showContact: true },
        },
        {
          id: newNodeId(),
          type: 'hero',
          props: {
            heading: 'Quality products & dependable fulfilment',
            subheading: 'Explore our live catalogue, verified specifications, and direct store support.',
            buttonLabel: 'Shop Products',
            buttonHref: '#catalogue',
            align: 'left',
          },
          styles: { desktop: { borderRadius: '16px', padding: '48px 32px' }, mobile: { padding: '28px 20px' } },
        },
      ],
    }),
  },
  {
    id: 'featured-catalogue-section',
    label: 'Featured Products Showcase',
    description: 'Section heading + live grid of your published WMPC products.',
    category: 'catalog',
    build: () => ({
      id: newNodeId(),
      type: 'section',
      props: { anchor: 'catalogue' },
      styles: { desktop: { display: 'flex', flexDirection: 'column', gap: '16px', padding: '24px 0' } },
      children: [
        { id: newNodeId(), type: 'heading', props: { text: 'Featured Products', level: 2 } },
        { id: newNodeId(), type: 'text', props: { text: 'Automatically synced with your published WMPC inventory and live pricing.' } },
        { id: newNodeId(), type: 'featured_products', props: { columns: 4, limit: 8 } },
      ],
    }),
  },
  {
    id: 'categories-collections-section',
    label: 'Categories & Collections Strip',
    description: 'Shop-by-category grid and curated product collections.',
    category: 'catalog',
    build: () => ({
      id: newNodeId(),
      type: 'section',
      styles: { desktop: { display: 'flex', flexDirection: 'column', gap: '20px', padding: '20px 0' } },
      children: [
        { id: newNodeId(), type: 'heading', props: { text: 'Shop by Category', level: 2 } },
        { id: newNodeId(), type: 'store_categories', props: { columns: 4, limit: 8, showCount: true } },
        { id: newNodeId(), type: 'featured_collections', props: { columns: 3, limit: 6, showDescription: true, showCount: true } },
      ],
    }),
  },
  {
    id: 'services-showcase-section',
    label: 'Professional Services Section',
    description: 'Live service offerings with pricing unit, delivery mode, and booking CTA.',
    category: 'services',
    build: () => ({
      id: newNodeId(),
      type: 'section',
      styles: { desktop: { display: 'flex', flexDirection: 'column', gap: '16px', padding: '24px 0' } },
      children: [
        { id: newNodeId(), type: 'heading', props: { text: 'Services We Offer', level: 2 } },
        { id: newNodeId(), type: 'text', props: { text: 'Book verified services directly through WMPC.' } },
        { id: newNodeId(), type: 'service_list', props: { columns: 3, limit: 6, showPrice: true, showDeliveryMode: true, showDuration: true, buttonLabel: 'View Service' } },
      ],
    }),
  },
  {
    id: 'promo-split-banner',
    label: 'Promotional Highlight Banner',
    description: 'Seasonal offer or wholesale announcement banner with call-to-action.',
    category: 'hero',
    build: () => ({
      id: newNodeId(),
      type: 'banner',
      props: {
        heading: 'Bulk & Trade Orders Available',
        body: 'Contact our team for volume pricing, scheduled dispatch, and custom quotes.',
        buttonLabel: 'Request a Quote',
        href: '#contact',
        align: 'left',
      },
      styles: { desktop: { borderRadius: '16px' } },
    }),
  },
  {
    id: 'reviews-trust-section',
    label: 'Verified Customer Reviews',
    description: 'Displays real published customer reviews from your WMPC store.',
    category: 'trust',
    build: () => ({
      id: newNodeId(),
      type: 'section',
      styles: { desktop: { display: 'flex', flexDirection: 'column', gap: '16px', padding: '24px 0' } },
      children: [
        { id: newNodeId(), type: 'heading', props: { text: 'Customer Reviews', level: 2 } },
        { id: newNodeId(), type: 'store_reviews', props: { limit: 6 } },
      ],
    }),
  },
  {
    id: 'contact-newsletter-footer',
    label: 'Contact, Socials & Newsletter',
    description: 'Two-column store contact card, social links, and newsletter signup.',
    category: 'contact',
    build: () => ({
      id: newNodeId(),
      type: 'section',
      props: { anchor: 'contact' },
      styles: {
        desktop: { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '20px', padding: '24px 0' },
        mobile: { gridTemplateColumns: 'minmax(0, 1fr)' },
      },
      children: [
        {
          id: newNodeId(),
          type: 'container',
          styles: { desktop: { display: 'flex', flexDirection: 'column', gap: '14px' } },
          children: [
            { id: newNodeId(), type: 'store_contact', props: { heading: 'Contact Our Store', showEmail: true, showPhone: true, showChat: true, showLocation: true } },
            { id: newNodeId(), type: 'social_links', props: { links: [] } },
          ],
        },
        {
          id: newNodeId(),
          type: 'newsletter',
          props: {
            heading: 'Stay Updated',
            body: 'Get notified when new products, restocks, and seasonal offers go live.',
            placeholder: 'Enter your email address',
            buttonLabel: 'Subscribe',
          },
        },
      ],
    }),
  },
];

export interface StarterPageTemplate {
  id: string;
  label: string;
  kind: 'HOME' | 'PAGE' | 'LANDING';
  description: string;
  buildTree: () => BuilderTree;
}

export const STARTER_PAGE_TEMPLATES: StarterPageTemplate[] = [
  {
    id: 'complete-storefront-home',
    label: 'Complete Storefront Homepage',
    kind: 'HOME',
    description: 'Store header, hero banner, categories, featured products, customer reviews, and contact/newsletter.',
    buildTree: () => ({
      version: 1,
      root: {
        id: 'root',
        type: 'container',
        props: { tag: 'main', maxWidth: '1200px' },
        styles: { desktop: { display: 'flex', flexDirection: 'column', gap: '28px', padding: '24px' }, mobile: { padding: '16px', gap: '20px' } },
        children: [
          SECTION_PRESETS[0].build(),
          SECTION_PRESETS[2].build(),
          SECTION_PRESETS[1].build(),
          SECTION_PRESETS[5].build(),
          SECTION_PRESETS[6].build(),
        ],
      },
    }),
  },
  {
    id: 'services-vendor-home',
    label: 'Services & Hybrid Storefront',
    kind: 'HOME',
    description: 'Designed for service providers & hybrid merchants: store profile, services grid, products, reviews, and contact.',
    buildTree: () => ({
      version: 1,
      root: {
        id: 'root',
        type: 'container',
        props: { tag: 'main', maxWidth: '1200px' },
        styles: { desktop: { display: 'flex', flexDirection: 'column', gap: '28px', padding: '24px' }, mobile: { padding: '16px', gap: '20px' } },
        children: [
          SECTION_PRESETS[0].build(),
          SECTION_PRESETS[3].build(),
          SECTION_PRESETS[1].build(),
          SECTION_PRESETS[5].build(),
          SECTION_PRESETS[6].build(),
        ],
      },
    }),
  },
  {
    id: 'campaign-landing',
    label: 'Promotional Campaign Landing Page',
    kind: 'LANDING',
    description: 'Focused promotional hero, offer highlight banner, curated product grid, and newsletter capture.',
    buildTree: () => ({
      version: 1,
      root: {
        id: 'root',
        type: 'container',
        props: { tag: 'main', maxWidth: '1200px' },
        styles: { desktop: { display: 'flex', flexDirection: 'column', gap: '28px', padding: '24px' }, mobile: { padding: '16px', gap: '20px' } },
        children: [
          SECTION_PRESETS[4].build(),
          SECTION_PRESETS[1].build(),
          SECTION_PRESETS[6].build(),
        ],
      },
    }),
  },
];
