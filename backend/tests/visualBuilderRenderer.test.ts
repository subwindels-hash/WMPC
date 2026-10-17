import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { WIDGET_REGISTRY, WIDGET_TYPES, isContainerWidget } from '../src/services/builder/schema.js';

// ============================================================
// Cross-boundary invariants between the Node API and the Next.js renderer.
//
// The editor advertises widgets from the BACKEND registry, but they are drawn
// by the FRONTEND renderer map. If the two drift, a merchant can drop an
// element that silently renders as nothing — which is exactly the class of
// bug that makes a page builder feel broken. These tests read the frontend
// source and fail the build on drift.
// ============================================================

const frontendRoot = path.resolve(__dirname, '..', '..', 'frontend', 'src');

function readFrontend(relative: string): string {
  return fs.readFileSync(path.join(frontendRoot, relative), 'utf8');
}

/** Extract the top-level keys of the WIDGET_RENDERERS object literal. */
function rendererTypes(): Set<string> {
  const source = readFrontend('components/builder/widgets.tsx');
  const start = source.indexOf('export const WIDGET_RENDERERS');
  expect(start).toBeGreaterThan(-1);
  const body = source.slice(start);
  const types = new Set<string>();
  // Keys are written at a single indentation level inside the object literal.
  for (const match of body.matchAll(/^ {2}([a-z_][a-z0-9_]*):\s*(\(|\w)/gm)) {
    types.add(match[1]);
  }
  return types;
}

describe('visual builder: editor/renderer registry parity', () => {
  const renderers = rendererTypes();

  it('renders every widget the API offers — no dead elements in the library', () => {
    const missing = WIDGET_TYPES.filter((type) => !renderers.has(type));
    expect(missing, `widgets with no renderer: ${missing.join(', ')}`).toEqual([]);
  });

  it('offers every widget the renderer implements — no unreachable renderers', () => {
    const orphans = [...renderers].filter((type) => !WIDGET_REGISTRY[type]);
    expect(orphans, `renderers with no registry entry: ${orphans.join(', ')}`).toEqual([]);
  });

  it('keeps the frontend type mirror in step with the backend document kinds', () => {
    const types = readFrontend('lib/builder/types.ts');
    for (const source of ['products', 'categories', 'collections', 'stores', 'reviews', 'blog']) {
      expect(types).toContain(`'${source}'`);
    }
  });
});

describe('visual builder: renderer safety posture', () => {
  const widgets = readFrontend('components/builder/widgets.tsx');
  const renderer = readFrontend('components/builder/BuilderRenderer.tsx');
  const storefront = readFrontend('app/s/[store]/[[...slug]]/page.tsx');

  it('injects raw HTML in exactly the two sanitized places', () => {
    // richtext (sanitized on write) is the only widget allowed to do this.
    const occurrences = widgets.match(/dangerouslySetInnerHTML/g) ?? [];
    expect(occurrences).toHaveLength(1);
    expect(widgets).toMatch(/richtext:[\s\S]{0,400}dangerouslySetInnerHTML/);
  });

  it('sandboxes third-party embeds', () => {
    expect(widgets).toMatch(/<iframe[\s\S]{0,300}sandbox=/);
  });

  it('routes commerce actions into the existing checkout instead of reimplementing it', () => {
    // 2026-10-16: Buy now deep-links into the existing product page, which
    // turns ?buy=1 into the same cart action the catalogue buttons use. The
    // builder still owns no cart, checkout or payment code — the assertion
    // follows the product-page seam rather than the older query-string one.
    expect(widgets).toContain('/products/${product.id}?buy=1');
    expect(widgets).toContain('/cart');
    expect(widgets).not.toMatch(/payment|card number|cvv/i);
  });

  it('ships the storefront as a server component with ISR and no editor import', () => {
    expect(storefront).toContain('export const revalidate');
    expect(storefront).not.toContain("'use client'");
    expect(storefront).not.toContain('BuilderEditor');
    expect(renderer).not.toContain('BuilderEditor');
  });

  it('emits SEO metadata from the document', () => {
    expect(storefront).toContain('generateMetadata');
    expect(renderer).toContain('builderMetadata');
  });
});

describe('visual builder: container semantics', () => {
  it('marks the layout widgets as containers and the leaves as not', () => {
    for (const type of ['container', 'row', 'column', 'grid', 'section', 'loop', 'mega_menu']) {
      expect(isContainerWidget(type), `${type} should be a container`).toBe(true);
    }
    for (const type of ['heading', 'text', 'image', 'button', 'product_grid', 'add_to_cart']) {
      expect(isContainerWidget(type), `${type} should be a leaf`).toBe(false);
    }
  });
});

// ---- Editor tree operations -------------------------------------------
// The editor's undo/redo, drag-reorder, duplicate and delete are all pure
// transforms in the frontend lib. They are imported directly here (the module
// is framework-free) so the editing model is covered by the same suite.

import {
  duplicateNode, findNode, findParent, insertNode, moveNode, removeNode, replaceNode,
  type BuilderNode as FeNode,
} from '../../frontend/src/lib/builder/types';

function sample(): FeNode {
  return {
    id: 'root', type: 'container',
    children: [
      { id: 'a', type: 'section', children: [{ id: 'a1', type: 'text', props: { text: 'one' } }] },
      { id: 'b', type: 'section', children: [] },
    ],
  };
}

describe('visual builder: editor tree operations', () => {
  it('finds nodes and their parents', () => {
    expect(findNode(sample(), 'a1')?.type).toBe('text');
    expect(findParent(sample(), 'a1')?.id).toBe('a');
    expect(findNode(sample(), 'missing')).toBeNull();
  });

  it('inserts, moves and removes immutably', () => {
    const root = sample();
    const inserted = insertNode(root, 'b', { id: 'b1', type: 'text' }, 0);
    expect(inserted.children?.[1].children?.[0].id).toBe('b1');
    expect(root.children?.[1].children).toEqual([]); // original untouched

    const moved = moveNode(inserted, 'a1', 'b', 0);
    expect(findParent(moved, 'a1')?.id).toBe('b');
    expect(findNode(moved, 'a')?.children ?? []).toEqual([]);

    const removed = removeNode(moved, 'a1');
    expect(findNode(removed, 'a1')).toBeNull();
  });

  it('refuses to move a container into its own subtree', () => {
    const root = sample();
    // Dragging 'a' into its own child would orphan the tree — the operation
    // must be a no-op rather than corrupting the document.
    expect(moveNode(root, 'a', 'a1', 0)).toBe(root);
  });

  it('duplicates a subtree with fresh ids', () => {
    const copy = duplicateNode(findNode(sample(), 'a')!);
    expect(copy.id).not.toBe('a');
    expect(copy.children?.[0].id).not.toBe('a1');
    expect(copy.children?.[0].props).toEqual({ text: 'one' });
  });

  it('replaces a node without touching its siblings', () => {
    const updated = replaceNode(sample(), 'a1', (node) => ({ ...node, props: { text: 'two' } }));
    expect(findNode(updated, 'a1')?.props).toEqual({ text: 'two' });
    expect(findNode(updated, 'b')).toBeTruthy();
  });
});
