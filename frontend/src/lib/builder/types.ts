// Shared builder types for the Next.js side. These mirror
// backend/src/services/builder/schema.ts — the API is the contract, and
// tests/visualBuilderRenderer.test.ts asserts the two registries stay in sync.

export type Breakpoint = 'desktop' | 'tablet' | 'mobile';

export interface BuilderQuery {
  source?: 'products' | 'categories' | 'collections' | 'stores' | 'reviews' | 'blog';
  categoryId?: number;
  categorySlug?: string;
  vendorId?: number;
  collectionId?: number;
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
  category?: { id: number; name: string; slug: string } | null;
  vendor?: { id: number; first_name: string; last_name: string } | null;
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
    children.splice(index ?? children.length, 0, node);
    return { ...parent, children };
  });
}

export function moveNode(root: BuilderNode, id: string, parentId: string, index: number): BuilderNode {
  const node = findNode(root, id);
  if (!node || id === parentId) return root;
  // Refuse to move a node into its own subtree — that would orphan the tree.
  if (findNode(node, parentId)) return root;
  return insertNode(removeNode(root, id), parentId, node, index);
}

export function duplicateNode(node: BuilderNode): BuilderNode {
  return {
    ...node,
    id: newNodeId(),
    children: node.children?.map(duplicateNode),
  };
}
