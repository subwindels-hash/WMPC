import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { store } from '@/store';
import BuilderEditor from '@/components/builder/BuilderEditor';
import BuilderRenderer from '@/components/builder/BuilderRenderer';
import {
  duplicateNode,
  findNodeLocation,
  insertNode,
  moveNode,
  moveSibling,
  removeNode,
  SECTION_PRESETS,
  STARTER_PAGE_TEMPLATES,
  type BuilderCatalog,
  type BuilderTree,
  type RenderedDocument,
  type WidgetDefinition,
} from '@/lib/builder/types';
import { buildStylesheet } from '@/lib/builder/styles';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
}));

const SAMPLE_WIDGETS: WidgetDefinition[] = [
  { type: 'container', label: 'Container', group: 'layout', icon: 'square', container: true, props: ['direction', 'maxWidth', 'gap', 'align'] },
  { type: 'section', label: 'Section', group: 'layout', icon: 'layout', container: true, props: ['maxWidth', 'align'] },
  { type: 'store_header', label: 'Store Header & Info', group: 'store', icon: 'store', dynamic: true, props: ['showLogo', 'showCover', 'showDescription', 'showVerified', 'showStats', 'showContact', 'ctaLabel', 'ctaHref'] },
  { type: 'hero', label: 'Hero Banner', group: 'content', icon: 'sparkles', props: ['heading', 'subheading', 'ctaLabel', 'ctaHref', 'secondaryLabel', 'secondaryHref', 'backgroundImage', 'align'] },
  { type: 'heading', label: 'Heading', group: 'basic', icon: 'heading', props: ['text', 'level', 'align'], required: ['text'] },
  { type: 'text', label: 'Paragraph', group: 'basic', icon: 'text', props: ['text', 'align'] },
  { type: 'button', label: 'Button', group: 'basic', icon: 'cursor-click', props: ['label', 'href', 'variant', 'size', 'openInNewTab'], required: ['label'] },
  { type: 'product_grid', label: 'Product Grid', group: 'commerce', icon: 'shopping-bag', dynamic: true, queryable: true, props: ['columns', 'cardStyle', 'showPrice', 'showRating', 'showVendor', 'emptyText'] },
  { type: 'service_list', label: 'Service Listings', group: 'commerce', icon: 'briefcase', dynamic: true, queryable: true, props: ['title', 'columns', 'showPrice', 'ctaLabel', 'emptyText'] },
  { type: 'featured_collections', label: 'Featured Collections', group: 'commerce', icon: 'layers', dynamic: true, queryable: true, props: ['title', 'columns', 'emptyText'] },
  { type: 'newsletter', label: 'Newsletter Signup', group: 'form', icon: 'mail', props: ['heading', 'subheading', 'placeholder', 'submitLabel'] },
  { type: 'contact_form', label: 'Contact Form', group: 'form', icon: 'inbox', dynamic: true, props: ['formId', 'submitLabel', 'successMessage'] },
];

const SAMPLE_CATALOG: BuilderCatalog = {
  vendorId: 77,
  store: {
    id: 77,
    business_name: 'Kano Solar Hub',
    business_description: 'Certified inverters, lithium batteries, and solar installation across Northern Nigeria.',
    is_verified: true,
  },
  products: [
    { id: 501, name: '5kVA Hybrid Inverter', slug: '5kva-hybrid-inverter', price: 685000, currency: 'NGN', stock: 14 },
    { id: 502, name: '450W Mono Solar Panel', slug: '450w-mono-solar-panel', price: 112000, currency: 'NGN', stock: 42 },
  ],
  services: [
    { id: 601, name: 'Rooftop Solar Installation', slug: 'rooftop-solar-installation', price: 95000, currency: 'NGN', stock: 10, product_type: 'SERVICE' },
  ],
  categories: [
    { id: 10, name: 'Inverters & Power', slug: 'inverters-power' },
  ],
  collections: [
    { id: 20, name: 'Home Backup Bundles', slug: 'home-backup-bundles', description: 'Complete solar backup kits', is_featured: true },
  ],
  menus: [],
};

describe('Store Builder AST & DnD positioning helpers', () => {
  const makeRoot = (): BuilderTree['root'] => ({
    id: 'root',
    type: 'container',
    props: { direction: 'column' },
    children: [
      { id: 'sec-a', type: 'section', props: {}, children: [{ id: 'a1', type: 'heading', props: { text: 'First', level: 2 } }] },
      { id: 'sec-b', type: 'section', props: {}, children: [{ id: 'b1', type: 'text', props: { text: 'Second' } }] },
      { id: 'sec-c', type: 'section', props: {}, children: [] },
    ],
  });

  it('inserts dropped components at exact target positions instead of only container end', () => {
    const root = makeRoot();
    const fresh = { id: 'mid', type: 'button', props: { label: 'Shop Deals', href: '/products' } };
    const updated = insertNode(root, 'root', fresh, 1);
    expect(updated.children?.map((c) => c.id)).toEqual(['sec-a', 'mid', 'sec-b', 'sec-c']);
  });

  it('reorders siblings forward and backward accurately without off-by-one drift', () => {
    const root = makeRoot();
    const movedForward = moveNode(root, 'sec-a', 'root', 2);
    expect(movedForward.children?.map((c) => c.id)).toEqual(['sec-b', 'sec-a', 'sec-c']);

    const nudgedDown = moveSibling(movedForward, 'sec-a', 1);
    expect(nudgedDown.children?.map((c) => c.id)).toEqual(['sec-b', 'sec-c', 'sec-a']);

    const nudgedUp = moveSibling(nudgedDown, 'sec-a', -1);
    expect(nudgedUp.children?.map((c) => c.id)).toEqual(['sec-b', 'sec-a', 'sec-c']);
  });

  it('moves elements across sections and protects root from deletion or self-nesting', () => {
    const root = makeRoot();
    const crossMoved = moveNode(root, 'a1', 'sec-c', 0);
    expect(crossMoved.children?.[0].children).toHaveLength(0);
    expect(crossMoved.children?.[2].children?.map((c) => c.id)).toEqual(['a1']);

    expect(removeNode(root, 'root')).toEqual(root);
    expect(moveNode(root, 'root', 'sec-a', 0)).toEqual(root);
    expect(moveNode(root, 'sec-a', 'a1', 0)).toEqual(root);
  });

  it('deep-duplicates nested subtrees with unique IDs at every level', () => {
    const root = makeRoot();
    const copy = duplicateNode(root.children![0]);
    expect(copy.id).not.toBe('sec-a');
    expect(copy.children?.[0].id).not.toBe('a1');
    expect(copy.children?.[0].props?.text).toBe('First');
    expect(findNodeLocation(root, 'a1')?.parent.id).toBe('sec-a');
  });

  it('generates responsive CSS for both public @media viewports and editor [data-wb-viewport] previews', () => {
    const tree: BuilderTree = {
      version: 1,
      root: {
        id: 'root',
        type: 'container',
        children: [
          {
            id: 'hero-1',
            type: 'hero',
            styles: {
              desktop: { padding: '48px 24px' },
              tablet: { padding: '32px 20px' },
              mobile: { padding: '20px 14px' },
            },
          },
        ],
      },
    };
    const css = buildStylesheet(tree.root, 'wb-test', null);
    expect(css).toContain('.wb-auto-grid');
    expect(css).toContain('[data-wb-viewport="tablet"]');
    expect(css).toContain('[data-wb-viewport="mobile"]');
    expect(css).toContain('@media (max-width:640px)');
  });

  it('ships starter templates and section presets with valid non-empty trees', () => {
    expect(STARTER_PAGE_TEMPLATES.length).toBeGreaterThanOrEqual(3);
    for (const tpl of STARTER_PAGE_TEMPLATES) {
      const built = tpl.buildTree();
      expect(built.version).toBe(1);
      expect(built.root.children && built.root.children.length).toBeGreaterThan(0);
    }
    for (const preset of SECTION_PRESETS) {
      const section = preset.build();
      expect(section.type.length).toBeGreaterThan(0);
    }
  });
});

describe('BuilderEditor 3-panel interaction & undo/redo recovery', () => {
  it('does not trigger false dirty state on initial mount and supports add, edit, undo, redo, responsive viewports, and live preview', () => {
    const onChange = vi.fn();
    let latestTree: BuilderTree = {
      version: 1,
      root: { id: 'root', type: 'container', props: { direction: 'column', gap: '16px' }, children: [] },
    };
    onChange.mockImplementation((next: BuilderTree) => {
      latestTree = next;
    });

    render(
      <Provider store={store}>
        <BuilderEditor
          initialTree={latestTree}
          widgets={SAMPLE_WIDGETS}
          catalog={SAMPLE_CATALOG}
          dirty={false}
          onChange={onChange}
        />
      </Provider>
    );

    // Must NOT mark document dirty on initial render
    expect(onChange).not.toHaveBeenCalled();

    // Helpful onboarding empty state is displayed when canvas is empty
    expect(screen.getByText(/Start designing your WMPC storefront page/i)).toBeTruthy();

    // Add a blank section via the onboarding CTA
    fireEvent.click(screen.getByRole('button', { name: /\+ Add Blank Section/i }));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(latestTree.root.children).toHaveLength(1);
    expect(latestTree.root.children?.[0].type).toBe('section');

    // Undo and Redo buttons work accurately
    const undoBtn = screen.getByRole('button', { name: /Undo/i });
    const redoBtn = screen.getByRole('button', { name: /Redo/i });
    fireEvent.click(undoBtn);
    expect(latestTree.root.children).toHaveLength(0);
    fireEvent.click(redoBtn);
    expect(latestTree.root.children).toHaveLength(1);

    // Switch responsive viewports (Tablet / Mobile / Desktop)
    fireEvent.click(screen.getByRole('button', { name: /Tablet/i }));
    expect(document.querySelector('[data-wb-viewport="tablet"]')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Mobile/i }));
    expect(document.querySelector('[data-wb-viewport="mobile"]')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Desktop/i }));

    // Toggle Live Canvas Preview mode inside canvas
    fireEvent.click(screen.getByRole('button', { name: /Live Canvas Preview/i }));
    expect(document.getElementById('wb-editor-live-preview')).toBeTruthy();
  });
});

describe('BuilderRenderer public storefront rendering & isolation', () => {
  it('renders real vendor store, product, service, and collection data with zero editor controls', () => {
    const doc: RenderedDocument = {
      id: 42,
      vendorId: 77,
      status: 'PUBLISHED',
      kind: 'PAGE',
      slug: 'home',
      title: 'Kano Solar Storefront',
      seo: {},
      settings: {},
      theme: null,
      tree: {
        version: 1,
        root: {
          id: 'root',
          type: 'container',
          children: [
            { id: 'sh1', type: 'store_header', props: { showLogo: true, showDescription: true, showVerified: true, showStats: true } },
            { id: 'pg1', type: 'product_grid', props: { columns: 3, showPrice: true } },
            { id: 'sv1', type: 'service_list', props: { title: 'Installation Services', columns: 2, showPrice: true } },
            { id: 'fc1', type: 'featured_collections', props: { title: 'Shop Bundles', columns: 2 } },
            { id: 'nw1', type: 'newsletter', props: { heading: 'Solar Alerts', buttonLabel: 'Join List' } },
          ],
        },
      },
      data: {
        sh1: {
          id: 77,
          business_name: 'Kano Solar Hub',
          business_description: 'Certified inverters and solar kits.',
          is_verified: true,
          product_count: 2,
          review_count: 5,
          average_rating: 4.8,
        },
        pg1: SAMPLE_CATALOG.products,
        sv1: SAMPLE_CATALOG.services,
        fc1: SAMPLE_CATALOG.collections,
      },
    };

    const { container } = render(
      <Provider store={store}>
        <BuilderRenderer document={doc} scopeId="wb-public-store" />
      </Provider>
    );
    expect(screen.getByText('Kano Solar Hub')).toBeTruthy();
    expect(screen.getByText('5kVA Hybrid Inverter')).toBeTruthy();
    expect(screen.getByText('Rooftop Solar Installation')).toBeTruthy();
    expect(screen.getByText('Home Backup Bundles')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Join List' })).toBeTruthy();

    // Public storefront must NEVER render editor handles, toolbars, or inspector attributes
    expect(container.querySelector('[data-wb-editor-node]')).toBeNull();
    expect(container.querySelector('[data-wb-drag-handle]')).toBeNull();
  });
});
