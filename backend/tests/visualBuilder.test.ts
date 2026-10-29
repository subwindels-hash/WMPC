import { describe, it, expect } from 'vitest';
import {
  countNodes, emptyTree, headingOutline, isSafeUrl, sanitizeCustomCss, sanitizeNode,
  sanitizeRichText, sanitizeSeo, sanitizeStyleObject, sanitizeTree, slugify, treeDepth,
  validateDocumentTree, WIDGET_REGISTRY, WIDGET_TYPES, type BuilderNode,
} from '../src/services/builder/schema.js';
import {
  BINDABLE_FIELDS, evaluateCondition, isBindableField, isVisible, planProductQuery,
  productOrderBy, PRODUCT_CARD_SELECT, resolveBinding,
} from '../src/services/builder/query.js';
import { canActOnDocument, canCreateKind, resolveTargetVendor, type BuilderActor } from '../src/services/builder/permissions.js';
import {
  defaultQueryForWidget, pruneHidden, sanitizeBreakpoints, sanitizeThemeColors,
  sanitizeThemeTypography, validateTreeForPublish,
} from '../src/services/visualBuilder.service.js';

const merchant: BuilderActor = { userId: 10, role: 'VENDOR', vendorIds: [7] };
const otherMerchant: BuilderActor = { userId: 11, role: 'VENDOR', vendorIds: [8] };
const admin: BuilderActor = { userId: 1, role: 'ADMIN', vendorIds: [] };
const customer: BuilderActor = { userId: 20, role: 'CUSTOMER', vendorIds: [] };
const developer: BuilderActor = { userId: 3, role: 'DEVELOPER', vendorIds: [] };

function node(partial: Partial<BuilderNode> & { id: string; type: string }): BuilderNode {
  return partial as BuilderNode;
}

describe('visual builder: widget registry', () => {
  it('defines a coherent catalogue across every editor group', () => {
    expect(WIDGET_TYPES.length).toBeGreaterThan(70);
    for (const [type, definition] of Object.entries(WIDGET_REGISTRY)) {
      expect(definition.type).toBe(type);
      expect(definition.label.length).toBeGreaterThan(0);
      expect(new Set(definition.props).size).toBe(definition.props.length);
      // Every required prop must actually be one the widget accepts.
      for (const required of definition.required ?? []) expect(definition.props).toContain(required);
      // Only queryable widgets may be handed a query.
      if (definition.queryable) expect(definition.dynamic).toBe(true);
    }
  });

  it('covers the commerce surface the storefront needs', () => {
    for (const type of ['product_grid', 'add_to_cart', 'buy_now', 'product_price', 'product_reviews', 'mini_cart', 'related_products', 'best_sellers']) {
      expect(WIDGET_REGISTRY[type]).toBeDefined();
      expect(WIDGET_REGISTRY[type].group === 'commerce' || WIDGET_REGISTRY[type].group === 'store').toBe(true);
    }
  });
});

describe('visual builder: sanitization is the storage boundary', () => {
  it('drops props the widget never declared', () => {
    const sanitized = sanitizeNode(node({
      id: 'a', type: 'heading',
      props: { text: 'Hello', level: 2, onClick: 'steal()', dangerouslySetInnerHTML: '<script>' },
    }));
    expect(sanitized.props).toEqual({ text: 'Hello', level: 2 });
  });

  it('refuses javascript:, data: and protocol-relative URLs', () => {
    expect(isSafeUrl('https://cdn.windels.test/a.png')).toBe(true);
    expect(isSafeUrl('/products/1')).toBe(true);
    expect(isSafeUrl('mailto:hi@windels.test')).toBe(true);
    expect(isSafeUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeUrl('data:text/html;base64,PHNjcmlwdD4=')).toBe(false);
    expect(isSafeUrl('//evil.test/x')).toBe(false);
    const sanitized = sanitizeNode(node({ id: 'i', type: 'image', props: { src: 'javascript:alert(1)', alt: 'x' } }));
    expect(sanitized.props?.src).toBeUndefined();
  });

  it('strips script/style/iframe and event handlers from rich text', () => {
    const html = sanitizeRichText('<p onclick="steal()">hi</p><script>fetch("/api/v1/wallet")</script><iframe src="x"></iframe><a href="javascript:alert(1)">bad</a><a href="https://ok.test">ok</a>');
    expect(html).not.toMatch(/script|iframe|onclick/i);
    expect(html).toContain('<p>hi</p>');
    expect(html).toContain('<a href="https://ok.test" rel="nofollow noopener">');
    expect(html).toContain('<a>bad</a>');
  });

  it('allow-lists style properties and blocks CSS escapes', () => {
    const styles = sanitizeStyleObject({
      color: '#fff', padding: '12px', position: 'fixed', zIndex: 9999,
      backgroundImage: 'url(javascript:alert(1))', behavior: 'url(#x)', content: 'expression(alert(1))',
    });
    expect(styles).toEqual({ color: '#fff', padding: '12px' });
    // position:fixed and a huge z-index would let a design float over marketplace chrome.
    expect(styles.position).toBeUndefined();
    expect(styles.zIndex).toBeUndefined();
    expect(sanitizeStyleObject({ backgroundImage: 'url(https://cdn.test/a.png)' }).backgroundImage).toBe('url(https://cdn.test/a.png)');
    expect(sanitizeStyleObject({ position: 'sticky', zIndex: 5 })).toEqual({ position: 'sticky', zIndex: 5 });
  });

  it('scopes custom CSS and removes imports and foreign urls', () => {
    const css = sanitizeCustomCss('@import url(https://evil.test/x.css); body { color: red } .a { background: url(http://evil.test/i.png) } :root{--x:1}');
    expect(css).not.toMatch(/@import/i);
    expect(css).not.toMatch(/body\s*\{/);
    expect(css).toContain('.wb-scope');
    expect(css).toContain('background: none');
  });

  it('rejects unknown widget types at write time', () => {
    expect(() => sanitizeNode(node({ id: 'x', type: 'evil_widget' }))).toThrow(/Unknown widget type/);
  });

  it('drops children from leaf widgets', () => {
    const sanitized = sanitizeNode(node({
      id: 'b', type: 'button', props: { label: 'Buy' },
      children: [node({ id: 'c', type: 'text', props: { text: 'nested' } })],
    }));
    expect(sanitized.children).toBeUndefined();
  });

  it('sanitizes URLs nested inside array props', () => {
    const sanitized = sanitizeNode(node({
      id: 'g', type: 'gallery',
      props: { images: [{ src: 'https://cdn.test/a.png', alt: 'a' }, { src: 'javascript:alert(1)', alt: 'b' }] },
    }));
    const images = sanitized.props?.images as Array<{ src: string }>;
    expect(images[0].src).toBe('https://cdn.test/a.png');
    expect(images[1].src).toBe('');
  });
});

describe('visual builder: publish validation', () => {
  function treeWith(children: BuilderNode[]) {
    return { version: 1 as const, root: { ...emptyTree().root, children } };
  }

  it('accepts a well-formed storefront page', () => {
    const result = validateTreeForPublish(treeWith([
      node({ id: 'h', type: 'heading', props: { text: 'Summer sale', level: 1 } }),
      node({ id: 'g', type: 'product_grid', props: { columns: 4 }, query: { source: 'products', sort: 'newest', limit: 12, offset: 0 } }),
    ]));
    expect(result.ok).toBe(true);
    expect(result.issues).toEqual([]);
  });

  it('blocks publishing on missing required props, bad alt text and duplicate ids', () => {
    const result = validateTreeForPublish(treeWith([
      node({ id: 'dup', type: 'heading', props: { text: '' } }),
      node({ id: 'dup', type: 'image', props: { src: 'https://cdn.test/a.png' } }),
    ]));
    expect(result.ok).toBe(false);
    const codes = result.issues.map((issue) => issue.code);
    expect(codes).toContain('MISSING_REQUIRED_PROP');
    expect(codes).toContain('MISSING_ALT_TEXT');
    expect(codes).toContain('DUPLICATE_NODE_ID');
  });

  it('blocks a query on a widget that cannot take one, and children on a leaf', () => {
    const result = validateTreeForPublish(treeWith([
      node({ id: 'q', type: 'heading', props: { text: 'x' }, query: { source: 'products', sort: 'newest', limit: 5, offset: 0 } }),
      node({ id: 'l', type: 'text', props: { text: 'x' }, children: [node({ id: 'l2', type: 'text', props: { text: 'y' } })] }),
    ]));
    expect(result.issues.map((issue) => issue.code)).toEqual(expect.arrayContaining(['QUERY_NOT_SUPPORTED', 'NOT_A_CONTAINER']));
  });

  it('warns (but does not block) on skipped heading levels and empty pages', () => {
    const skipped = validateTreeForPublish(treeWith([
      node({ id: 'h1', type: 'heading', props: { text: 'a', level: 1 } }),
      node({ id: 'h4', type: 'heading', props: { text: 'b', level: 4 } }),
    ]));
    expect(skipped.ok).toBe(true);
    expect(skipped.warnings.map((warning) => warning.code)).toContain('HEADING_SKIP');
    expect(validateTreeForPublish(emptyTree()).warnings.map((w) => w.code)).toContain('EMPTY_PAGE');
    expect(headingOutline(treeWith([node({ id: 'h1', type: 'heading', props: { level: 1 } })]).root).levels).toEqual([1]);
  });

  it('enforces structural limits so a page cannot be weaponised', () => {
    let deepest: BuilderNode = node({ id: 'n0', type: 'text', props: { text: 'x' } });
    for (let i = 1; i <= 14; i += 1) {
      deepest = node({ id: `n${i}`, type: 'container', children: [deepest] });
    }
    const result = validateDocumentTree({ version: 1, root: deepest });
    expect(result.ok).toBe(false);
    expect(result.issues.map((issue) => issue.code)).toContain('TREE_TOO_DEEP');
    expect(countNodes(deepest)).toBe(15);
    expect(treeDepth(deepest)).toBe(14);
  });

  it('round-trips a sanitized tree through the schema', () => {
    const tree = sanitizeTree({
      version: 1,
      root: { id: 'root', type: 'container', children: [{ id: 'a', type: 'text', props: { text: 'hi', bogus: 1 } }] },
    });
    expect(validateDocumentTree(tree).ok).toBe(true);
    expect((tree.root.children?.[0].props as Record<string, unknown>).bogus).toBeUndefined();
  });
});

describe('visual builder: query planning against real marketplace data', () => {
  const base = { source: 'products' as const, sort: 'newest' as const, limit: 12, offset: 0 };

  it('only ever exposes published products', () => {
    expect(planProductQuery(base).where.status).toBe('PUBLISHED');
  });

  it('pins the query to the owning store — a widget cannot escape its storefront', () => {
    // Products are owned by a USER; the document is owned by a VendorProfile.
    // The scope's vendorUserId is what belongs in the filter, and it wins over
    // any widget-supplied vendorId. (Conflating the two id spaces was a real
    // bug caught by tests/visualBuilderDb.test.ts against real rows.)
    const plan = planProductQuery({ ...base, vendorId: 999 }, { vendorId: 7, vendorUserId: 42 });
    expect(plan.where.vendor_id).toBe(42);
  });

  it('ignores a widget vendorId once the document belongs to a store', () => {
    // A store document with an unresolvable owner must not fall back to the
    // widget's value — that would let a page query another store's catalog.
    const plan = planProductQuery({ ...base, vendorId: 999 }, { vendorId: 7, vendorUserId: null });
    expect(plan.where.vendor_id).toBeUndefined();
    // Marketplace-wide documents (no owning store) may still target a store.
    expect(planProductQuery({ ...base, vendorId: 999 }, {}).where.vendor_id).toBe(999);
  });

  it('translates merchant filters into a Prisma where clause', () => {
    const plan = planProductQuery({
      ...base, categorySlug: 'electronics', minPrice: 100, maxPrice: 5000,
      minRating: 4, inStockOnly: true, tags: ['sale'], search: 'phone', sort: 'price_asc', limit: 24,
    });
    expect(plan.where.category).toEqual({ slug: 'electronics' });
    expect(plan.where.price).toEqual({ gte: 100, lte: 5000 });
    expect(plan.where.average_rating).toEqual({ gte: 4 });
    expect(plan.where.stock).toEqual({ gt: 0 });
    expect(plan.where.tags).toEqual({ hasSome: ['sale'] });
    expect(plan.orderBy).toEqual([{ price: 'asc' }]);
    expect(plan.take).toBe(24);
  });

  it('caps the row count no matter what the widget asks for', () => {
    expect(planProductQuery({ ...base, limit: 48 }).take).toBe(48);
    expect(planProductQuery({ ...base, limit: 48, offset: 5000 }).skip).toBe(1000);
  });

  it('excludes the current product from related/recommended widgets', () => {
    expect(planProductQuery(base, { productId: 42 }).where.id).toEqual({ not: 42 });
  });

  it('scopes a store product query by the owning user id', () => {
    expect(planProductQuery(base, { vendorId: 7, vendorUserId: 900 }).where.vendor_id).toBe(900);
  });

  it('maps every sort option to a deterministic order', () => {
    expect(productOrderBy('rating')).toEqual([{ average_rating: 'desc' }, { rating_count: 'desc' }]);
    expect(productOrderBy('sales')).toEqual([{ sales_count: 'desc' }]);
    expect(productOrderBy('name')).toEqual([{ name: 'asc' }]);
  });

  it('gives commerce widgets sensible implicit queries', () => {
    expect(defaultQueryForWidget(node({ id: 'b', type: 'best_sellers' })).sort).toBe('sales');
    expect(defaultQueryForWidget(node({ id: 'n', type: 'new_arrivals' })).sort).toBe('newest');
    expect(defaultQueryForWidget(node({ id: 'f', type: 'featured_products' })).featuredOnly).toBe(true);
  });

  it('returns a fixed customer-safe projection', () => {
    const fields = Object.keys(PRODUCT_CARD_SELECT);
    expect(fields).toContain('price');
    expect(fields).not.toContain('tenant_id');
    expect(fields).not.toContain('food_attributes');
  });
});

describe('visual builder: dynamic bindings never leak private data', () => {
  it('allows documented product/store fields only', () => {
    expect(isBindableField('product', 'price')).toBe(true);
    expect(isBindableField('store', 'business_name')).toBe(true);
    expect(isBindableField('product', 'tenant_id')).toBe(false);
    expect(isBindableField('customer', 'email')).toBe(false);
    expect(BINDABLE_FIELDS.review).not.toContain('user_id');
  });

  it('resolves nested fields and falls back safely', () => {
    const product = { name: 'Phone', category: { name: 'Electronics' }, tenant_id: 4 };
    expect(resolveBinding('product', 'name', product)).toBe('Phone');
    expect(resolveBinding('product', 'category.name', product)).toBe('Electronics');
    expect(resolveBinding('product', 'tenant_id', product, 'n/a')).toBe('n/a');
    expect(resolveBinding('product', 'name', null, 'Unnamed')).toBe('Unnamed');
  });
});

describe('visual builder: conditional visibility is evaluated server-side', () => {
  const context = { authenticated: true, role: 'CUSTOMER', device: 'mobile' as const, country: 'NG', vendorId: 7, categoryId: 3 };

  it('evaluates each supported condition type', () => {
    expect(evaluateCondition({ type: 'authenticated', operator: 'is' }, context)).toBe(true);
    expect(evaluateCondition({ type: 'guest', operator: 'is' }, context)).toBe(false);
    expect(evaluateCondition({ type: 'device', operator: 'is', value: 'mobile' }, context)).toBe(true);
    expect(evaluateCondition({ type: 'country', operator: 'in', value: ['NG', 'GH'] }, context)).toBe(true);
    expect(evaluateCondition({ type: 'category', operator: 'is_not', value: 3 }, context)).toBe(false);
  });

  it('ANDs conditions and treats an empty list as visible', () => {
    expect(isVisible(undefined, context)).toBe(true);
    expect(isVisible([{ type: 'authenticated', operator: 'is' }, { type: 'device', operator: 'is', value: 'desktop' }], context)).toBe(false);
  });

  it('removes hidden nodes from the tree rather than hiding them with CSS', () => {
    const root = node({
      id: 'root', type: 'container',
      children: [
        node({ id: 'members', type: 'text', props: { text: 'members only' }, conditions: [{ type: 'authenticated', operator: 'is' }] }),
        node({ id: 'guests', type: 'text', props: { text: 'sign up' }, conditions: [{ type: 'guest', operator: 'is' }] }),
      ],
    });
    const forGuest = pruneHidden(root, { authenticated: false });
    expect(forGuest?.children?.map((child) => child.id)).toEqual(['guests']);
    const forMember = pruneHidden(root, { authenticated: true });
    expect(forMember?.children?.map((child) => child.id)).toEqual(['members']);
  });
});

describe('visual builder: permissions and store isolation', () => {
  it('locks customers out of the builder entirely', () => {
    for (const action of ['view', 'create', 'edit', 'publish'] as const) {
      expect(canActOnDocument(customer, action, { vendorId: 7 })).toBe(false);
    }
  });

  it('confines a merchant to their own storefront', () => {
    expect(canActOnDocument(merchant, 'edit', { vendorId: 7 })).toBe(true);
    expect(canActOnDocument(merchant, 'publish', { vendorId: 7 })).toBe(true);
    expect(canActOnDocument(merchant, 'edit', { vendorId: 8 })).toBe(false);
    expect(canActOnDocument(otherMerchant, 'edit', { vendorId: 7 })).toBe(false);
  });

  it('makes marketplace-wide documents read-only for merchants but editable by admins', () => {
    expect(canActOnDocument(merchant, 'view', { vendorId: null, isShared: true })).toBe(true);
    expect(canActOnDocument(merchant, 'edit', { vendorId: null, isShared: true })).toBe(false);
    expect(canActOnDocument(merchant, 'manage_shared_templates', { vendorId: null })).toBe(false);
    expect(canActOnDocument(admin, 'edit', { vendorId: null })).toBe(true);
    expect(canActOnDocument(admin, 'edit', { vendorId: 7 })).toBe(true);
  });

  it('restricts custom code to developer/super-admin regardless of ownership', () => {
    expect(canActOnDocument(merchant, 'write_custom_css', { vendorId: 7 })).toBe(false);
    expect(canActOnDocument(admin, 'write_custom_css', { vendorId: 7 })).toBe(false);
    expect(canActOnDocument(developer, 'write_custom_css', { vendorId: 7 })).toBe(true);
  });

  it('pins a new merchant document to a store they own', () => {
    expect(resolveTargetVendor(merchant, undefined)).toBe(7);
    expect(resolveTargetVendor(merchant, 7)).toBe(7);
    expect(() => resolveTargetVendor(merchant, 8)).toThrow(/store you do not own/i);
    expect(() => resolveTargetVendor(customer, undefined)).toThrow(/cannot use the store builder/i);
    expect(resolveTargetVendor(admin, null)).toBe(null); // admins may own marketplace-wide docs
  });

  it('limits which document kinds a merchant may create', () => {
    expect(canCreateKind(merchant, 'PRODUCT_TEMPLATE')).toBe(true);
    expect(canCreateKind(customer, 'PAGE')).toBe(false);
  });
});

describe('visual builder: design system + SEO', () => {
  it('accepts only hex colours for the documented tokens', () => {
    expect(sanitizeThemeColors({ primary: '#ff0000', text: '#123', bogus: '#fff', accent: 'red; }' })).toEqual({ primary: '#ff0000', text: '#123' });
  });

  it('sanitizes typography tokens', () => {
    const typography = sanitizeThemeTypography({ heading: { family: 'Inter, sans-serif', size: '32px', weight: 700 }, evil: { family: 'x' } });
    expect(typography.heading).toEqual({ family: 'Inter, sans-serif', size: '32px', weight: '700' });
    expect(typography.evil).toBeUndefined();
  });

  it('clamps custom breakpoints to sane ranges', () => {
    expect(sanitizeBreakpoints({ tablet: 900, mobile: 480 })).toEqual({ tablet: 900, mobile: 480 });
    expect(sanitizeBreakpoints({ tablet: 99999, mobile: 1 })).toEqual({ tablet: 1600, mobile: 320 });
    expect(sanitizeBreakpoints(undefined)).toEqual({ tablet: 1024, mobile: 640 });
  });

  it('sanitizes SEO metadata and its URLs', () => {
    const seo = sanitizeSeo({ seoTitle: 'Shoes', canonicalUrl: 'https://windels.test/shoes', ogImage: 'javascript:alert(1)' });
    expect(seo.canonicalUrl).toBe('https://windels.test/shoes');
    expect(seo.ogImage).toBeUndefined();
  });

  it('slugifies titles predictably', () => {
    expect(slugify('  Summer Sale 2026! ')).toBe('summer-sale-2026');
  });

  it('registers store_header, service_list and featured_collections with query support', () => {
    expect(WIDGET_REGISTRY.store_header).toMatchObject({ group: 'store', dynamic: true });
    expect(WIDGET_REGISTRY.service_list).toMatchObject({ group: 'commerce', dynamic: true, queryable: true });
    expect(WIDGET_REGISTRY.featured_collections).toMatchObject({ group: 'commerce', dynamic: true, queryable: true });

    const serviceQuery = defaultQueryForWidget('service_list');
    expect(serviceQuery.source).toBe('services');
    const servicePlan = planProductQuery({ source: 'services', productIds: [12, 34] }, { vendorUserId: 99 });
    expect(servicePlan.where).toMatchObject({
      status: 'PUBLISHED',
      vendor_id: 99,
      product_type: 'SERVICE',
      id: { in: [12, 34] },
    });
  });

  it('hardens URLs, rich text and inline styles against injection vectors', () => {
    expect(isSafeUrl('https://windels.test/banner.jpg')).toBe(true);
    expect(isSafeUrl('/products/laptop')).toBe(true);
    expect(isSafeUrl('mailto:support@windels.test')).toBe(true);
    expect(isSafeUrl('tel:+2348012345678')).toBe(true);
    expect(isSafeUrl('//evil.example/payload')).toBe(false);
    expect(isSafeUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(isSafeUrl('https://windels.test/a" onclick="alert(1)')).toBe(false);
    expect(isSafeUrl('https://windels.test/a\u0007b')).toBe(false);

    const rich = sanitizeRichText(
      '<p onclick="evil()">Welcome <a href="https://windels.test/shop" target="_blank">Shop</a> <a href="javascript:alert(1)">Bad</a></p><script>alert(1)</script>'
    );
    expect(rich).not.toContain('onclick');
    expect(rich).not.toContain('<script');
    expect(rich).not.toContain('javascript:');
    expect(rich).toContain('rel="nofollow noopener"');

    const styles = sanitizeStyleObject({
      padding: '24px',
      backgroundImage: 'url(javascript:alert(1))',
      color: 'expression(alert(1))',
      borderRadius: '12px',
    });
    expect(styles).toEqual({ padding: '24px', borderRadius: '12px' });
  });
});
